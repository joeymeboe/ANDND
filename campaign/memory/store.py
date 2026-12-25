"""Append-only, campaign-bound storage for one play.

The hash chain and committed head detect damage, including lost tail rows. Keep
backups separately. Anyone able to replace the entire file with a valid older
copy or recompute every digest can defeat local integrity checks.
"""

from contextlib import closing, contextmanager
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat
from tempfile import TemporaryDirectory
from threading import Lock
from weakref import finalize


class JournalError(ValueError):
    """The operation could not be safely completed."""


_VERSION = 1
_SCHEMA = {
    "head": """CREATE TABLE head (
        id INTEGER PRIMARY KEY CHECK (id = 1), binding TEXT NOT NULL,
        seq INTEGER NOT NULL, digest TEXT NOT NULL)""",
    "events": """CREATE TABLE events (
        seq INTEGER PRIMARY KEY, request TEXT UNIQUE NOT NULL,
        payload TEXT NOT NULL, digest TEXT NOT NULL)""",
}


def _require(condition, message):
    if not condition:
        raise JournalError(message)


@contextmanager
def _errors():
    try:
        yield
    except JournalError:
        raise
    except (sqlite3.Error, OSError, TypeError, ValueError, OverflowError, RecursionError) as exc:
        raise JournalError("Cannot read or commit a valid play journal") from exc


def _check_json(value):
    # json.dumps silently converts tuples to lists and integer keys to strings.
    # Either conversion could turn a changed request into an apparent retry.
    if isinstance(value, dict):
        for key, child in value.items():
            _require(type(key) is str, "JSON keys must be strings")
            _check_json(child)
    elif type(value) is list:
        for child in value:
            _check_json(child)
    else:
        _require(type(value) in (str, int, float, bool, type(None)), "Expected JSON data")


def _encode(value):
    _check_json(value)
    return json.dumps(value, sort_keys=True, allow_nan=False, ensure_ascii=False,
                      separators=(",", ":"))


def _digest(previous, seq, payload):
    return hashlib.sha256(f"{previous}|{seq}|{payload}".encode("utf-8")).hexdigest()


def _number(value):
    return type(value) is int and value >= 0


def _check_entry(entry):
    _require(isinstance(entry, dict) and "seq" not in entry, "Expected an entry without seq")
    request = entry.get("request")
    _require(type(request) is str and request.strip(), "Missing request ID")
    _require(_number(entry.get("tick")), "Invalid tick")


def _reserve(path):
    # Set permissions before writing any GM content, independent of umask.
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.close(os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR, 0o600))


def _connect(path):
    return sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, isolation_level=None,
                           check_same_thread=False)


class Journal:
    def __init__(self, path: Path, binding: dict, *, create=False):
        with _errors():
            _require(isinstance(binding, dict) and _number(binding.get("startSeq"))
                     and binding["startSeq"] < 2**63
                     and _number(binding.get("startTick")), "Invalid journal starting state")
            self._binding = _encode(binding)
            seq = binding["startSeq"]
            digest = _digest(f"play-v{_VERSION}", seq, self._binding)
            self._start = seq, digest, binding["startTick"]
            self.path = Path(path).absolute()
            self._lock = Lock()
            self._verified = None
            created = False
            if create:
                try:
                    _reserve(self.path)
                    created = True
                except FileExistsError:
                    pass  # Validate the existing file. Never reinitialize it.

            info = self._file()
            self._identity = info.st_dev, info.st_ino
            self._db = _connect(self.path)
            self._close = finalize(self, self._db.close)
            self._db.execute("PRAGMA trusted_schema = OFF")
            self._db.execute("PRAGMA synchronous = FULL")
            with self._transaction(write=created) as db:
                if created:
                    for statement in _SCHEMA.values():
                        db.execute(statement)
                    db.execute(f"PRAGMA user_version = {_VERSION}")
                    db.execute("INSERT INTO head VALUES (1, ?, ?, ?)", (self._binding, seq, digest))
                self._verify(db)

    def close(self):
        with self._lock:
            self._close()

    def _file(self):
        info = self.path.lstat()
        _require(stat.S_ISREG(info.st_mode), "Journal must be a regular file")
        if os.name == "posix":
            _require(not info.st_mode & 0o077, "Journal must be private to its owner")
        return info

    def _stamp(self):
        info = self._file()
        _require(self._identity == (info.st_dev, info.st_ino), "Journal file was replaced")
        return info.st_size, info.st_mtime_ns, info.st_ctime_ns

    @contextmanager
    def _transaction(self, *, write=False):
        with self._lock, _errors():
            db = self._db
            stamp = self._stamp()
            if not self._verified or stamp != self._verified[0]:
                db.execute("PRAGMA shrink_memory")
                self._verified = None
            with db:
                db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                yield db
            # Record the file stamp only after SQLite successfully commits.
            self._verified = self._stamp(), self._version, self._head

    def _verify(self, db, *, collect=False):
        _require(db.execute("PRAGMA user_version").fetchone() == (_VERSION,),
                 "Unsupported journal version")
        rows = db.execute("SELECT id, binding, seq, digest FROM head").fetchall()
        _require(len(rows) == 1 and rows[0][:2] == (1, self._binding),
                 "Wrong play or campaign binding")
        committed = rows[0][2:]
        # SQLite changes data_version on this connection for other writers'
        # commits. Reuse only our own verified prefix within the writer lock.
        self._version = db.execute("PRAGMA data_version").fetchone()[0]
        if not collect and self._verified:
            _, version, head = self._verified
            if version == self._version and head[:2] == committed:
                self._head = head
                return

        schema = dict(db.execute("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL"))
        _require(schema == _SCHEMA, "Unexpected journal schema")
        _require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)],
                 "Damaged journal database")
        seq, digest, tick = self._start
        results = []
        for number, request, payload, stored in db.execute(
                "SELECT seq, request, payload, digest FROM events ORDER BY seq"):
            seq += 1
            _require(number == seq, "Broken journal sequence")
            entry = json.loads(payload)
            _check_entry(entry)
            _require(request == entry["request"] and payload == _encode(entry),
                     "Invalid stored entry")
            _require(entry["tick"] >= tick, "Clock moved backwards")
            tick = entry["tick"]
            digest = _digest(digest, seq, payload)
            _require(digest == stored, "Broken journal digest")
            if collect:
                results.append(dict(entry, seq=seq))
        _require((seq, digest) == committed, "Missing or inconsistent journal tail")
        self._head = seq, digest, tick
        return results

    def events(self) -> list[dict]:
        with self._transaction() as db:
            return self._verify(db, collect=True)

    def append(self, entry: dict, expected_head: int) -> dict:
        with _errors():
            _check_entry(entry)
            payload = _encode(entry)
            event = json.loads(payload)
        with self._transaction(write=True) as db:
            self._verify(db)
            prior = db.execute("SELECT seq, payload FROM events WHERE request = ?",
                               (event["request"],)).fetchone()
            if prior:
                _require(prior[1] == payload, "Request ID reused with different data")
                return dict(event, seq=prior[0])
            seq, digest, tick = self._head
            _require(_number(expected_head) and expected_head == seq, "Stale journal head")
            _require(event["tick"] >= tick, "Clock moved backwards")
            seq += 1
            digest = _digest(digest, seq, payload)
            db.execute("INSERT INTO events VALUES (?, ?, ?, ?)",
                       (seq, event["request"], payload, digest))
            db.execute("UPDATE head SET seq = ?, digest = ? WHERE id = 1", (seq, digest))
            self._head = seq, digest, event["tick"]
            return dict(event, seq=seq)

    def backup(self, destination: Path):
        """Verify a single snapshot and publish it only at a fresh path."""
        with self._transaction() as db:
            self._verify(db)
            destination = Path(destination).absolute()
            destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with TemporaryDirectory(dir=destination.parent) as folder:
                staged = Path(folder) / "copy.sqlite"
                _reserve(staged)
                with closing(_connect(staged)) as target:
                    db.backup(target)
                with closing(Journal(staged, json.loads(self._binding))) as check:
                    _require(check._head == self._head, "Backup verification failed")
                try:
                    os.link(staged, destination)
                except FileExistsError as exc:
                    raise JournalError("Backup destination already exists") from exc
