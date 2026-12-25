"""Exercise the journal against disposable, on-disk SQLite files."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest

from campaign.memory.store import Journal, JournalError


def entry(request, tick=0):
    return {"request": request, "tick": tick, "inputs": ["é", {"count": 1}],
            "draws": [4, 2], "result": {"ok": True, "other": None}}


class JournalTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "private" / "journal #1.db"
        self.binding = {"campaign": "test", "revision": "a", "play": "demo",
                        "startSeq": 1, "startTick": 0, "baseline": {"x": [1, 2]}}

    def journal(self, path=None, create=False):
        journal = Journal(path or self.path, self.binding, create=create)
        self.addCleanup(journal.close)
        return journal

    def edit(self, statement):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute(statement)

    def test_create_reopen_and_pin_every_binding_field(self):
        with self.assertRaises(JournalError):
            self.journal()
        self.assertFalse(self.path.exists())
        journal = self.journal(create=True)
        self.assertEqual(journal.events(), [])
        first = journal.append(entry("first"), 1)
        self.assertEqual(self.journal(create=True).events(), [first])
        for field in self.binding:
            other = dict(self.binding, **{field: 9})
            with self.subTest(field=field), self.assertRaises(JournalError):
                Journal(self.path, other, create=True)
        self.assertEqual(journal.events(), [first])

    def test_creation_never_overwrites_an_unrelated_file(self):
        self.path.parent.mkdir()
        self.path.write_bytes(b"unrelated")
        self.path.chmod(0o600)
        with self.assertRaises(JournalError):
            self.journal(create=True)
        self.assertEqual(self.path.read_bytes(), b"unrelated")

    @unittest.skipUnless(os.name == "posix", "POSIX file permissions")
    def test_private_files_and_replaced_path(self):
        journal = self.journal(create=True)
        self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.path.parent.stat().st_mode & 0o777, 0o700)
        backup = self.path.with_name("backup")
        journal.backup(backup)
        self.assertEqual(backup.stat().st_mode & 0o777, 0o600)
        self.path.chmod(0o644)
        with self.assertRaises(JournalError):
            journal.events()
        with self.assertRaises(JournalError):
            self.journal()
        self.path.chmod(0o600)
        backup.replace(self.path)
        with self.assertRaises(JournalError):
            journal.append(entry("a"), 1)
        self.assertEqual(self.journal().events(), [])

    def test_no_aliases_or_lost_fields(self):
        journal = self.journal(create=True)
        original = entry("a")
        supplied = deepcopy(original)
        returned = journal.append(supplied, expected_head=1)
        self.assertEqual(supplied, original)
        self.assertEqual(returned, dict(original, seq=2))
        supplied["inputs"].clear()
        returned["draws"].clear()
        journal.events()[0]["result"].clear()
        self.assertEqual(self.journal().events(), [dict(original, seq=2)])

    def test_retry_before_stale_head_and_clock_checks(self):
        a = self.journal(create=True)
        b = self.journal()
        first = a.append(entry("a", 2), 1)
        second = b.append(entry("b", 5), 2)
        retry = dict(reversed(list(entry("a", 2).items())))
        self.assertEqual(b.append(retry, expected_head=1), first)
        for change in ({"tick": 3}, {"draws": [2, 4]}, {"extra": 0}, {"result": None},
                       {"inputs": ["é", {"count": True}]}, {"inputs": ["é", {"count": 1.0}]}):
            with self.subTest(change=change), self.assertRaisesRegex(JournalError, "reused"):
                a.append(dict(retry, **change), expected_head=1)
        with self.assertRaisesRegex(JournalError, "Stale"):
            a.append(entry("c", 6), expected_head=2)
        self.assertEqual(a.events(), [first, second])

    def test_invalid_payload_clock_and_head(self):
        for bad in ({"startSeq": -1}, {"startSeq": True}, {"startTick": 1.5}):
            with self.assertRaises(JournalError):
                Journal(self.path, dict(self.binding, **bad), create=True)
        self.binding.update(startSeq=5, startTick=10)
        journal = self.journal(create=True)
        valid = entry("a", 10)
        for change in ({"seq": 6}, {"request": ""}, {"request": " "}, {"request": 7},
                       {"tick": True}, {"tick": 0.5}, {"tick": -1}, {"tick": 9},
                       {"x": float("nan")}, {"x": float("inf")}, {"x": (1,)},
                       {"x": {1: 2}}, {"x": object()}):
            with self.subTest(change=change), self.assertRaises(JournalError):
                journal.append(dict(valid, **change), 5)
        for head in (5.0, 6, 4, False):
            with self.assertRaises(JournalError):
                journal.append(valid, head)
        self.assertEqual(journal.events(), [])
        self.assertEqual(journal.append(valid, 5)["seq"], 6)
        journal.append(entry("b", 14), 6)
        with self.assertRaisesRegex(JournalError, "backwards"):
            journal.append(entry("c", 13), 7)
        self.assertEqual(journal.append(entry("c", 14), 7)["seq"], 8)

    def test_simultaneous_writers_and_retries(self):
        a = self.journal(create=True)
        b = self.journal()
        start = Barrier(2, timeout=5)

        def commit(writer, request, head):
            start.wait()
            try:
                return writer.append(entry(request), head)
            except JournalError as exc:
                return str(exc)

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(commit, (a, b), ("one", "two"), (1, 1)))
            self.assertEqual(outcomes.count("Stale journal head"), 1)
            outcomes = list(pool.map(commit, (a, b), ("same", "same"), (2, 2)))
        self.assertEqual(outcomes, [dict(entry("same"), seq=3)] * 2)
        self.assertEqual([row["seq"] for row in self.journal().events()], [2, 3])

    def test_interrupted_head_write_rolls_back_insert(self):
        journal = self.journal(create=True)

        def fail_head_update(action, table, *_):
            if action == sqlite3.SQLITE_UPDATE and table == "head":
                return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK

        journal._db.set_authorizer(fail_head_update)
        with self.assertRaises(JournalError):
            journal.append(entry("a"), 1)
        journal._db.set_authorizer(None)
        self.assertEqual(self.journal().events(), [])
        self.assertEqual(journal.append(entry("a"), 1)["seq"], 2)

    def test_detect_corruption_on_live_connection_and_restart(self):
        base = self.path
        bad_writes = (
            "DELETE FROM events WHERE seq = 2",
            "DELETE FROM events WHERE seq = 3",
            "UPDATE events SET seq = 4 WHERE seq = 3",
            "UPDATE events SET digest = 'broken' WHERE seq = 2",
            "UPDATE events SET request = 'other' WHERE seq = 2",
            "UPDATE events SET payload = 'bad JSON' WHERE seq = 2",
            """UPDATE events SET payload = replace(payload, '"tick":4', '"tick":1') WHERE seq = 3""",
            """UPDATE events SET payload = replace(payload, '"count":1', '"count":7') WHERE seq = 2""",
            "DELETE FROM head",
            "UPDATE head SET binding = '{}'",
            "UPDATE head SET digest = 'broken'",
            "UPDATE head SET seq = 2",
            "PRAGMA user_version = 999",
            "DROP TABLE events",
        )
        for index, sql in enumerate(bad_writes):
            with self.subTest(sql=sql):
                self.path = base.with_name(f"damage-{index}")
                journal = self.journal(create=True)
                journal.append(entry("a", 3), 1)
                journal.append(entry("b", 4), 2)
                self.edit(sql)
                with self.assertRaises(JournalError):
                    journal.append(entry("c", 5), 3)
                with self.assertRaises(JournalError):
                    journal.append(entry("b", 4), 2)
                with self.assertRaises(JournalError):
                    journal.events()
                with self.assertRaises(JournalError):
                    self.journal(create=True)
                with self.assertRaises(JournalError):
                    journal.backup(base)
                self.assertFalse(base.exists())

    def test_recover_to_new_path_and_continue_independently(self):
        source = self.journal(create=True)
        first = source.append(entry("a"), 1)
        snapshot = self.path.with_name("snapshot")
        source.backup(snapshot)
        source.append(entry("b"), 2)
        with self.assertRaises(JournalError):
            source.backup(snapshot)
        self.edit("DELETE FROM events WHERE seq = 3")
        with self.assertRaises(JournalError):
            source.events()
        backup = self.journal(snapshot)
        restored = self.path.with_name("recovered")
        backup.backup(restored)
        recovered = self.journal(restored)
        self.assertEqual(recovered.events(), [first])
        self.assertEqual(recovered.append(entry("a"), 1), first)
        self.assertEqual(recovered.append(entry("c"), 2)["seq"], 3)
        self.assertEqual(backup.events(), [first])
        with self.assertRaises(JournalError):
            self.journal()

    def test_snapshot_during_a_concurrent_commit(self):
        source = self.journal(create=True)
        first = source.append(entry("a"), 1)
        source.close()
        self.edit("PRAGMA journal_mode = WAL")
        reader, writer = self.journal(), self.journal()
        committed = []

        def while_reading(statement):
            # SQLite's WAL allows the second connection to commit after the
            # reader has acquired its snapshot but before it copies the pages.
            if "FROM head" in statement and not committed:
                committed.append(writer.append(entry("b"), 2))

        reader._db.set_trace_callback(while_reading)
        snapshot = self.path.with_name("snapshot")
        reader.backup(snapshot)
        reader._db.set_trace_callback(None)
        self.assertEqual(committed, [dict(entry("b"), seq=3)])
        self.assertEqual(self.journal(snapshot).events(), [first])
        self.assertEqual(reader.events(), [first, *committed])

    def test_raw_page_damage_invalidates_cached_prefix(self):
        journal = self.journal(create=True)
        journal.append(dict(entry("a"), note="original"), 1)
        journal.append(entry("b"), 2)
        before = self.path.read_bytes()
        self.assertIn(b"original", before)
        self.path.write_bytes(before.replace(b"original", b"modified"))
        with self.assertRaises(JournalError):
            journal.append(entry("c"), 3)
        with self.assertRaises(JournalError):
            journal.events()

    def test_long_session_replays_without_rescanning_every_append(self):
        journal = self.journal(create=True)
        scans = []
        journal._db.set_trace_callback(
            lambda sql: scans.append(sql) if "ORDER BY seq" in sql else None)
        for head in range(1, 2049):
            journal.append(entry(str(head), head // 2), head)
        self.assertLess(len(scans), 2)
        self.assertEqual(self.journal().events(), [
            dict(entry(str(head), head // 2), seq=head + 1) for head in range(1, 2049)])
