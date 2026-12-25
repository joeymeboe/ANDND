"""Local disaster recovery under exclusive(storage), with no live DB handles.

The latest backup can replace only an absent or byte-identical ledger. Save a
divergent ledger separately and reconcile it offline. Published project files
and uncheckpointed attempts are never restored. After a loss, compare those
files, holds and external outcomes before explicitly releasing the global hold.
"""
from contextlib import closing, contextmanager
from hashlib import sha256
import json
import re
import sqlite3

from .files import Files, _digest, _directory, _entry, _guard, _read, _write
from .store import Store, local, location, require


def _ledger(folder):
    for suffix in ("-wal", "-shm", "-journal"):
        require(_entry(folder, "ledger.db" + suffix) is None,
                "Recover the SQLite journal before backup or restore")
    return _read(folder, "ledger.db")


@contextmanager
def _checked(data, root, actor, source):
    """Validate the exact bytes being archived, never open a live writer."""
    try:
        with closing(sqlite3.connect(":memory:", isolation_level=None)) as db:
            db.deserialize(data)
            db.execute("PRAGMA trusted_schema=OFF")
            store = Store(db, root, actor)
            require(actor == store.meta["lead"], "Coordinator required")
            store.integrity()
            require(not any(t["state"] == "publishing" or "intent" in t
                            for t in store.tasks.values())
                    and not db.execute("SELECT 1 FROM requests WHERE result IS NULL").fetchone(),
                    "Resolve pending publication or operation before backup")
            files = Files(root, source)
            tokens = set()
            for key, seq in db.execute("SELECT key, seq FROM snapshots"):
                doc = store.read(store.tasks[key], seq)
                for name in ("files", "base"):
                    files.verify(doc[name])
                    tokens.update(doc[name].values())
            for t in store.tasks.values():
                store.read(t)
            yield store, tokens
    except (sqlite3.Error, KeyError, TypeError, json.JSONDecodeError) as error:
        raise ValueError("Cannot validate the private ledger or backup") from error


def _replicate(source, dest, tokens):
    if not tokens:
        return
    with _directory(source, "blobs") as src, _directory(dest, "blobs", create=True) as dst:
        for name in tokens:
            contents = _read(src, name)
            require(contents and sha256(contents[1]).hexdigest() == name, "Invalid snapshot blob")
            found = _read(dst, name)
            if found is None:
                _write(dst, name, 0o400, contents[1])
            else:
                require(found[1] == contents[1], "Conflicting snapshot blob. Preserve it for review")


@_guard
def backup(root, actor):
    storage = location(root)
    files = Files(root, storage)
    with files._root() as base, _directory(base, files.private) as folder:
        current = _ledger(folder)
        require(current, "No local ledger to back up")
        data = current[1]
        fingerprint = sha256(data).hexdigest()
        with _checked(data, root, actor, storage) as (_, tokens), \
                _directory(folder, "backups", create=True) as archive:
            _replicate(folder, archive, tokens)
            name = fingerprint + ".db"
            prior = _read(archive, name)
            if prior is None:
                _write(archive, name, 0o400, data)
            require(_read(archive, name) == (0o400, data), "Conflicting or damaged backup")
            latest = _read(archive, "latest")
            if latest != (0o400, fingerprint.encode()):
                _write(archive, "latest", 0o400, fingerprint.encode(), expected=_digest(latest))
            return dict(digest=fingerprint, blobs=len(tokens))


def _revoke(store, fingerprint, reason):
    revoked = []
    for t in store.tasks.values():
        lease = t.pop("lease", None)
        if lease or t["state"] == "claimed":
            if lease:
                t["abandoned"] = lease["attempt"]
            t.update(generation=t["generation"] + 1, state="quarantine",
                     reason="Restored ledger. Compare the prior attempt with the saved checkpoint")
            store.event("restore-revoke", t, backup=fingerprint)
            revoked.append(t["key"])
    # Retain deduplication keys. A retried pre-restore claim must never return
    # an old capability or its attempt path. The archive preserves old receipts.
    for op, result in store.db.execute("SELECT id,result FROM requests").fetchall():
        receipt = json.loads(result)
        if isinstance(receipt, dict) and ("claim" in receipt or "stage" in receipt):
            store.finish_request(op, dict(revoked=True, reason="Ledger restored"))
    holds = store.meta["holds"]
    holds.setdefault("*", dict(by=store.actor, at=local(),
                     reason="Backup restored. Reconcile edits, prior holds and external outcomes"))
    store.set("holds", holds)
    pending = store.db.execute("SELECT count(*) FROM effects WHERE outcome='unknown'").fetchone()[0]
    store.event("restore", backup=fingerprint, reason=reason, pending=pending, revoked=revoked)
    store.integrity()
    return dict(digest=fingerprint, revoked=revoked, held=True, pending=pending)


@_guard
def restore(root, actor, fingerprint, reason):
    require(isinstance(reason, str) and reason.strip(), "Give the recovery reason")
    require(isinstance(fingerprint, str) and re.fullmatch("[a-f0-9]{64}", fingerprint),
            "Specify the recorded backup digest")
    storage = location(root)
    files = Files(root, storage)
    with files._root() as base, _directory(base, files.private) as folder, \
            _directory(folder, "backups") as archive:
        require(_read(archive, "latest") == (0o400, fingerprint.encode()),
                "Only the latest verified backup can be restored")
        saved = _read(archive, fingerprint + ".db")
        require(saved and saved[0] == 0o400 and sha256(saved[1]).hexdigest() == fingerprint,
                "Backup missing or damaged")
        current = _ledger(folder)
        require(current is None or current[1] == saved[1],
                "Live ledger differs. Preserve it and reconcile newer operations offline")
        with _checked(saved[1], root, actor, storage / "backups") as (store, tokens):
            result = _revoke(store, fingerprint, reason)
            _replicate(archive, folder, tokens)
            _write(folder, "ledger.db", 0o600, store.db.serialize(), expected=_digest(current))
            return result
