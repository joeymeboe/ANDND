"""Capture a private, consistent recovery set. Never modify a source or reuse an output."""
from contextlib import closing, ExitStack
from pathlib import Path
import hashlib
import json
import os
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "private" / "phone-campaigns"
DBS = ("sessions.sqlite3", "rule-preferences.sqlite3", "offline-v2.sqlite3", "snapshots.sqlite3")


def require(ok):
    if not ok:
        raise RuntimeError("Recovery set incomplete or changed")


def reader(path):
    require(path.is_file() and not path.is_symlink())
    return sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=4)


def verify(folder):
    manifest = json.loads((folder / "manifest.json").read_text())
    require(all(name in manifest for name in DBS[:3]))
    for name, seal in manifest.items():
        require(name in DBS + ("rule-preferences.expected",))
        path = folder / name
        require(hashlib.sha256(path.read_bytes()).hexdigest() == seal)
        if name in DBS:
            with closing(reader(path)) as db:
                require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)])
                require(not db.execute("PRAGMA foreign_key_check").fetchall())
    print("Verified independent desktop backup", len(manifest), "files")


def capture(folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    manifest = {}
    with ExitStack() as stack:
        connections = {}
        for name in DBS:
            if name == DBS[-1] and not (SOURCE / name).exists():
                continue
            db = stack.enter_context(closing(reader(SOURCE / name)))
            # Shared read locks held across all backups prevent a split generation.
            require(db.execute("PRAGMA journal_mode").fetchone()[0] == "delete")
            db.execute("BEGIN")
            db.execute("SELECT count(*) FROM sqlite_schema").fetchone()
            connections[name] = db
        for name, source in connections.items():
            with closing(sqlite3.connect(folder / name)) as dest:
                source.backup(dest)
        marker = "rule-preferences.expected"
        (folder / marker).write_bytes((SOURCE / marker).read_bytes())
        for name in [*connections, marker]:
            manifest[name] = hashlib.sha256((folder / name).read_bytes()).hexdigest()
    (folder / "manifest.json").write_text(json.dumps(manifest))
    verify(folder)


if __name__ == "__main__":
    os.umask(0o077)
    name, mode = sys.argv[1:]
    require(name.isalnum() and mode in ("capture", "verify"))
    folder = ROOT / "private" / "recovery-146" / name
    (capture if mode == "capture" else verify)(folder)
