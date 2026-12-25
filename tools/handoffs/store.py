"""One project-local serialized writer. All structured data stays outside builds."""
from contextlib import contextmanager
from datetime import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat
from time import time
from zoneinfo import ZoneInfo

ZONE = ZoneInfo("America/Denver")
VERSION = 1
SCHEMA = """
CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE units (key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE snapshots (key TEXT, seq INTEGER, body TEXT NOT NULL, digest TEXT NOT NULL,
                        PRIMARY KEY(key,seq));
CREATE TABLE events (number INTEGER PRIMARY KEY, at TEXT, actor TEXT, action TEXT,
                     key TEXT, generation INTEGER, head INTEGER, details TEXT);
CREATE TABLE requests (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT);
CREATE TABLE effects (key TEXT, id TEXT, request TEXT, outcome TEXT, reason TEXT,
                      PRIMARY KEY(key,id));
"""


def require(ok, message):
    if not ok:
        raise ValueError(message)


def encode(value):
    return json.dumps(value, sort_keys=True, allow_nan=False, separators=(',', ':'))


def digest(value):
    return hashlib.sha256(encode(value).encode()).hexdigest()


def local(ts=None):
    return datetime.fromtimestamp(time() if ts is None else ts, ZONE).isoformat(timespec="seconds")


def directory(path, create=True):
    if create:
        path.mkdir(exist_ok=True, mode=0o700)
    require(not path.is_symlink() and path.is_dir(), "Missing or unsafe local handoff directory")
    return path


def regular(path):
    if path.is_symlink():
        raise ValueError("Refusing linked store")
    if path.exists():
        info = path.stat()
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, "Unsafe ledger file")


def location(root, create=False):
    return directory(directory(root / 'private', create) / 'work-handoffs', create)


@contextmanager
def exclusive(storage):
    # Hold across the two durable publication transactions. An OS process exit
    # releases the lock but never removes the pending SQLite intent.
    path = storage / "coordination.lock"
    regular(path)
    with os.fdopen(os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), "r+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def open_database(path, create=False):
    regular(path)
    for suffix in ("-journal", "-wal", "-shm"):
        regular(Path(str(path) + suffix))
    require(create or path.is_file(), "No ledger here. Run init once as project coordinator")
    db = sqlite3.connect(path, isolation_level=None, timeout=10)
    db.execute("PRAGMA synchronous=FULL")
    return db


def initialize(db, root, lead):
    require(lead, "Specify the coordinating agent")
    # A second connection must not be able to enter the same write transaction.
    other = sqlite3.connect(location(root) / 'ledger.db', timeout=0)
    try:
        db.execute("BEGIN IMMEDIATE")
        try:
            other.execute("BEGIN IMMEDIATE")
        except sqlite3.OperationalError as exc:
            require(exc.sqlite_errorcode == sqlite3.SQLITE_BUSY, "Cannot verify local locking")
        else:
            raise ValueError("Concurrent writers detected. Ledger disabled")
        for sql in SCHEMA.strip().split(';'):
            if sql.strip():
                db.execute(sql)
        for key, value in {'root': str(root), 'lead': lead, 'roles': {}, 'holds': {},
                           'catalog': {}}.items():
            db.execute("INSERT INTO meta VALUES (?,?)", (key, encode(value)))
        db.execute(f"PRAGMA user_version={VERSION}")
        db.commit()
    finally:
        other.close()


class Store:
    def __init__(self, db, root, actor):
        self.db, self.actor, self.root = db, actor, root
        self.storage = location(root)
        require(db.execute("PRAGMA user_version").fetchone()[0] == VERSION,
                "Unsupported ledger schema. Stop and verify a backup")
        self.meta = {k: json.loads(v) for k, v in db.execute("SELECT name,value FROM meta")}
        require(self.meta.get("root") == str(root), "Ledger belongs to a different workspace")
        self.tasks = {k: json.loads(v) for k, v in db.execute("SELECT key,data FROM units")}

    def set(self, name, val):
        self.meta[name] = val
        self.db.execute("INSERT OR REPLACE INTO meta VALUES (?,?)", (name, encode(val)))

    def save(self, task):
        self.db.execute("INSERT OR REPLACE INTO units VALUES (?,?)",
                        (task["key"], encode(task)))
        self.tasks[task["key"]] = task

    def event(self, action, task=None, **details):
        task = task or {}
        details['operation'] = getattr(self,'operation',None)
        self.db.execute("INSERT INTO events(at,actor,action,key,generation,head,details) "
                        "VALUES (?,?,?,?,?,?,?)",
                        (local(), self.actor, action, task.get("key"), task.get("generation"),
                         task.get("head"), encode(details)))
        if task:
            self.save(task)

    def history(self, key):
        cols = ('number','at','actor','action','generation','head','details')
        return [dict(zip(cols, (*row[:-1],json.loads(row[-1])))) for row in self.db.execute(
            "SELECT number,at,actor,action,generation,head,details FROM events "
            "WHERE key=? ORDER BY number", (key,))]

    def snapshot(self, task, doc):
        task["head"] += 1
        body = {**doc, 'author': self.actor, 'at': local(), 'previous': task.get('snapshot'),
                'generation': task['generation'], 'next':task['next'],
                'restrictions':task.get('restrictions',[]),
                'writer':task.get('lease',{}).get('actor',doc.get('writer',self.actor))}
        self.db.execute("INSERT INTO snapshots VALUES (?,?,?,?)",
                        (task['key'], task['head'], encode(body), digest(body)))
        task["snapshot"] = task["head"]
        return body

    def read(self, t, seq=None):
        if seq is None:
            seq = t.get('snapshot')
        if not seq:
            return None
        row = self.db.execute("SELECT body,digest FROM snapshots WHERE key=? AND seq=?",
                              (t['key'], seq)).fetchone()
        require(row is not None, "Missing checkpoint. Recover a verified earlier snapshot")
        doc = json.loads(row[0])
        require(digest(doc) == row[1], "Damaged checkpoint. Recover a verified earlier snapshot")
        return doc

    def pending_effects(self, key):
        return [r[0] for r in self.db.execute(
            "SELECT id FROM effects WHERE key=? AND outcome='unknown'", (key,))]

    def begin_request(self, op, fingerprint):
        prior = self.db.execute("SELECT fingerprint,result FROM requests WHERE id=?", (op,)).fetchone()
        if prior:
            require(prior[0] == fingerprint, "Operation ID reused with different inputs")
            return json.loads(prior[1]) if prior[1] is not None else None
        self.db.execute("INSERT INTO requests VALUES (?,?,NULL)", (op,fingerprint))
        return None

    def finish_request(self, op, result):
        self.db.execute("UPDATE requests SET result=? WHERE id=?", (encode(result),op))

    def integrity(self):
        require(self.db.execute("PRAGMA integrity_check").fetchall() == [('ok',)], "Ledger integrity failed")

