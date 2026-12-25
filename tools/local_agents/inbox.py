"""Durable V2 inbox for a trusted controller. No polling, sender or scheduler.

Record only committed, redacted results. A frozen batch has one revision per
job. Replay those same receipts after a crash, even if their order changed.
Transport and review are independent. An attempt with no outcome needs a
matching receipt, never another send.
"""
from contextlib import closing, contextmanager
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sqlite3


KINDS = {"offer": "verified", "report": "report", "decision": "referral", "critical": "integrity"}
REASONS = {"exhausted": "finished", "drain": "drained", "capacity": "at review capacity",
           "blocked": "needs a decision", "critical": "stopped"}
ID = re.compile(r"(?!(?i:sk-|hidden_cases\b|holdouts\b|player_speech\b))[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}")
PIN = r"[0-9a-f]{64}"
THREAD = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"

SCHEMA = """
CREATE TABLE IF NOT EXISTS events(
    seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, batch TEXT NOT NULL,
    job TEXT NOT NULL, revision TEXT NOT NULL, kind TEXT NOT NULL, reason TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS result ON events(batch, job)
    WHERE kind IN ('offer','report','decision','critical');
CREATE UNIQUE INDEX IF NOT EXISTS review ON events(batch, job)
    WHERE kind IN ('accept','return');
CREATE UNIQUE INDEX IF NOT EXISTS delivery ON events(revision, kind) WHERE job='';
CREATE TABLE IF NOT EXISTS members(
    result TEXT PRIMARY KEY REFERENCES events(id), digest TEXT NOT NULL REFERENCES events(id)
);
CREATE INDEX IF NOT EXISTS by_digest ON members(digest);
CREATE VIEW IF NOT EXISTS pending AS
    SELECT * FROM events AS e WHERE e.kind IN ('offer','report','decision','critical')
    AND NOT EXISTS (SELECT 1 FROM events AS d WHERE d.batch=e.batch AND d.job=e.job
                    AND d.kind IN ('accept','return'));
"""


def _hash(data):
    return sha256(json.dumps(data, separators=(",", ":"), sort_keys=True).encode()).hexdigest()


def _check(value, pattern=ID):
    if type(value) is not str or not re.fullmatch(pattern, value):
        raise ValueError("invalid reference")


def _job(batch, job, revision):
    _check(batch)
    _check(job)
    _check(revision, PIN)


def _event(db, batch, job, revision, kind, reason):
    fields = (batch, job, revision, kind, reason)
    event = _hash(fields)
    db.execute("INSERT INTO events(id,batch,job,revision,kind,reason) VALUES (?,?,?,?,?,?)",
               (event, *fields))
    return event


def _summary(batch, reason, rows):
    revision = _hash([batch, reason, sorted(row["id"] for row in rows)])
    counts = {kind: sum(r["kind"] == kind for r in rows) for kind in KINDS}
    return dict(batch=batch, revision=revision, reason=reason, counts=counts,
                reference=revision[:16])


def queue_args(thread, digest):
    """Fixed argv for an explicitly approved UUID. Never execute a shell."""
    _check(thread, THREAD)
    if type(digest) is not dict or set(digest) != {"batch", "revision", "reason", "counts", "reference"}:
        raise ValueError("invalid digest")
    _check(digest["batch"])
    _check(digest["revision"], PIN)
    _check(digest["reason"])
    c = digest["counts"]
    if (digest["reason"] not in REASONS or digest["reference"] != digest["revision"][:16]
            or type(c) is not dict or set(c) != set(KINDS)
            or any(type(n) is not int or not 0 <= n <= 999999 for n in c.values())
            or not sum(c.values())):
        raise ValueError("invalid summary")
    text = (f"Batch {digest['batch']} {REASONS[digest['reason']]}. "
            f"Offers {c['offer']}, reports {c['report']}, decisions {c['decision']}, "
            f"critical {c['critical']}. Open local inbox {digest['reference']}.")
    if len(text) > 256:
        raise ValueError("summary too long")
    return ["codex", "queue", "--thread", thread, "--message", text, "--resume"]


class Inbox:
    def __init__(self, path: Path, limit=10):
        if type(limit) is not int or limit < 1:
            raise ValueError("invalid review capacity")
        self.path, self.limit = Path(path), limit
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.close(os.open(self.path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600))
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript(SCHEMA)

    @contextmanager
    def _transaction(self, write=False):
        with closing(sqlite3.connect(self.path)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db
            db.commit()

    def record(self, batch, job, revision, kind, reason=None):
        _job(batch, job, revision)
        if type(kind) is not str or kind not in KINDS:
            raise ValueError("invalid result")
        reason = KINDS[kind] if reason is None else reason
        if type(reason) is not str or reason not in (*KINDS.values(), "blocked", "failed", "unknown"):
            raise ValueError("invalid reason")
        with self._transaction(True) as db:
            old = db.execute("SELECT * FROM events WHERE batch=? AND job=? ORDER BY seq LIMIT 1",
                             (batch, job)).fetchone()
            if old:
                if old["id"] != _hash([batch, job, revision, kind, reason]):
                    raise ValueError("conflicting result in frozen batch")
                return old["id"]
            if db.execute("SELECT count(*) FROM pending").fetchone()[0] >= self.limit:
                raise OverflowError("review capacity reached")
            return _event(db, batch, job, revision, kind, reason)

    def replay(self, receipts):
        """Reconcile by ID. Commit each outcome independently of later gaps."""
        for row in receipts:
            self.record(**row)
        return self.cursor()

    def cursor(self):
        """Order-independent fingerprint of committed results, including reviewed ones."""
        with self._transaction() as db:
            rows = db.execute("""SELECT id FROM events WHERE kind IN
                              ('offer','report','decision','critical') ORDER BY id""")
            return _hash([row[0] for row in rows])

    def pending(self):
        with self._transaction() as db:
            return [dict(r) for r in db.execute(
                "SELECT batch,job,revision,kind FROM pending ORDER BY batch,job")]

    def full(self):
        with self._transaction() as db:
            return db.execute("SELECT count(*) FROM pending").fetchone()[0] >= self.limit

    def review(self, batch, job, revision, decision, reviewer):
        _job(batch, job, revision)
        if type(reviewer) is not str or reviewer != "lead":
            raise PermissionError("lead review required")
        if type(decision) is not str or decision not in ("accept", "return"):
            raise ValueError("invalid disposition")
        with self._transaction(True) as db:
            row = db.execute("""SELECT * FROM events WHERE batch=? AND job=? AND revision=?
                              ORDER BY seq DESC LIMIT 1""", (batch, job, revision)).fetchone()
            if not row or (row["kind"] not in KINDS and row["kind"] != decision):
                raise ValueError("missing, stale or already decided")
            if row["kind"] == decision:
                return row["id"]
            return _event(db, batch, job, revision, decision, reviewer)

    def flush(self, batch, reason="exhausted"):
        _check(batch)
        if type(reason) is not str or reason not in REASONS:
            raise ValueError("invalid flush reason")
        with self._transaction(True) as db:
            rows = db.execute("""SELECT * FROM pending WHERE batch=? AND
                                id NOT IN (SELECT result FROM members)""", (batch,)).fetchall()
            if not rows:
                return None
            if any(r["kind"] == "critical" for r in rows):
                reason = "critical"
            elif reason == "critical" or (reason == "blocked" and not any(
                    r["kind"] == "decision" for r in rows)):
                return None
            digest = _summary(batch, reason, rows)
            key = _event(db, batch, "", digest["revision"], "prepared", reason)
            db.executemany("INSERT INTO members VALUES (?,?)", [(r["id"], key) for r in rows])
            return digest

    def timeline(self):
        with self._transaction() as db:
            return [dict(r) for r in db.execute("SELECT * FROM events ORDER BY seq")]

    @staticmethod
    def _read(db, prepared):
        rows = db.execute("""SELECT e.id,e.kind FROM events e JOIN members m ON m.result=e.id
                            WHERE m.digest=?""", (prepared["id"],)).fetchall()
        digest = _summary(prepared["batch"], prepared["reason"], rows)
        if not rows or digest["revision"] != prepared["revision"]:
            raise ValueError("inconsistent digest")
        return digest

    def digests(self):
        with self._transaction() as db:
            return [self._read(db, r) for r in db.execute(
                "SELECT * FROM events WHERE kind='prepared' ORDER BY seq")]

    def _state(self, db, digest):
        _check(digest["revision"], PIN)
        rows = {r["kind"]: r for r in db.execute(
            "SELECT * FROM events WHERE job='' AND revision=?", (digest["revision"],))}
        if "prepared" not in rows or self._read(db, rows["prepared"]) != digest:
            raise ValueError("unknown or altered digest")
        outstanding = db.execute("""SELECT count(*) FROM pending p JOIN members m ON m.result=p.id
                                  WHERE m.digest=?""", (rows["prepared"]["id"],)).fetchone()[0]
        queue = next(k for k in ("queued", "unknown", "attempted", "prepared") if k in rows)
        return dict(queue=queue, resume="confirmed" if "resumed" in rows else "unknown",
                    reviewed=outstanding == 0, outstanding=outstanding)

    def delivery(self, digest):
        with self._transaction() as db:
            return self._state(db, digest)

    def deliver(self, digest, *, approved_thread=None, sender=None):
        """The caller supplies an approved target and trusted sender(argv).

        Exit zero only establishes queueing. Ignore all output, including
        resume claims. Never retry after an interrupted or ambiguous send.
        """
        if sender is None:
            return self.delivery(digest)
        if not callable(sender):
            raise ValueError("invalid transport")
        args = queue_args(approved_thread, digest)
        revision, batch = digest["revision"], digest["batch"]
        with self._transaction(True) as db:
            state = self._state(db, digest)
            if state["queue"] != "prepared" or state["outstanding"] != sum(digest["counts"].values()):
                return state
            _event(db, batch, "", revision, "attempted", _hash(approved_thread))
        try:
            code = sender(args).returncode
        except Exception:
            code = None
        queued = type(code) is int and code == 0
        with self._transaction(True) as db:
            if self._state(db, digest)["queue"] == "attempted":
                _event(db, batch, "", revision, "queued" if queued else "unknown",
                       "exit-zero" if queued else "unconfirmed")
            return self._state(db, digest)

    def reconcile(self, digest, receipt):
        """Import an independently observed receipt from the trusted operator."""
        if type(receipt) is not dict or set(receipt) != {"thread", "revision", "id", "state"}:
            raise ValueError("missing receipt fields")
        _check(receipt["thread"], THREAD)
        _check(receipt["id"], PIN)
        revision, batch = digest["revision"], digest["batch"]
        if receipt["revision"] != revision or receipt["state"] not in ("queued", "resumed"):
            raise ValueError("receipt mismatch")
        with self._transaction(True) as db:
            state = self._state(db, digest)
            attempt = db.execute("""SELECT reason FROM events WHERE revision=? AND job=''
                                 AND kind='attempted'""", (revision,)).fetchone()
            if not attempt or attempt[0] != _hash(receipt["thread"]):
                raise ValueError("no matching attempt")
            reused = db.execute("""SELECT 1 FROM events WHERE kind IN ('queued','resumed')
                                AND reason=? AND revision!=?""", (receipt["id"], revision))
            if reused.fetchone():
                raise ValueError("receipt belongs to a different digest")
            if state["queue"] != "queued":
                _event(db, batch, "", revision, "queued", receipt["id"])
            if receipt["state"] == "resumed" and state["resume"] != "confirmed":
                _event(db, batch, "", revision, "resumed", receipt["id"])
            return self._state(db, digest)
