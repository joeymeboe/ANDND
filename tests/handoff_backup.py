"""Private local backup and recovery exercise in a disposable workspace."""
from hashlib import sha256
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from handoff import parser, run


class BackupTest(unittest.TestCase):
    def test_local_recovery(self):
        cli = parser()
        with TemporaryDirectory() as folder:
            root = Path(folder)
            storage = root / "private/work-handoffs"
            ledger = storage / "ledger.db"
            archive = storage / "backups"

            def ask(*args, actor="coordinator"):
                return run(cli.parse_args(["--root", folder, "--agent", actor, *args]))

            def restore(fingerprint, **kwargs):
                return ask("restore", "--digest", fingerprint, "--reason", "fixture loss", **kwargs)

            (root / "input").write_bytes(b"unchanged")
            ask("init")
            ask("add", "unit", "--title", "Test", "--write", "input", "--next", "Draft")
            self.assertRaises(ValueError, ask, "backup", actor="writer")
            old = ask("backup")["digest"]
            claim = ask("--op", "pickup", "claim-next", actor="writer")
            auth = ["--claim", claim["claim"], "--head", str(claim["head"])]
            ask("intent", "--name", "pending", "--fingerprint", "fake", *auth, actor="writer")
            ask("hold", "unit", "--reason", "keep this hold")
            before = ledger.read_bytes()
            self.assertRaises(ValueError, restore, old)
            saved = ask("backup")
            fingerprint = sha256(before).hexdigest()
            self.assertEqual(saved, {"digest": fingerprint, "blobs": 1})
            self.assertEqual(ask("backup"), saved)
            self.assertRaises(ValueError, restore, fingerprint, actor="writer")
            self.assertEqual(ledger.read_bytes(), before)

            # Simulate loss of one blob and the database, preserving both.
            ledger.rename(storage / "preserved.db")
            (storage / "blobs").rename(storage / "preserved-blobs")
            self.assertRaisesRegex(ValueError, "Previous ledger", ask, "init")
            self.assertRaises(ValueError, restore, old)
            self.assertFalse(ledger.exists())
            receipt = restore(fingerprint)
            self.assertEqual(receipt["revoked"], ["unit"])
            self.assertEqual(receipt["pending"], 1)
            self.assertEqual(ask("integrity")["integrity"], "ok")
            self.assertEqual((archive / (fingerprint + ".db")).read_bytes(), before)
            self.assertEqual((storage / "preserved.db").read_bytes(), before)
            self.assertEqual(set(ask("report")["holds"]), {"*", "unit"})
            status = ask("status", "unit")
            self.assertEqual(status["pending"], ["pending"])
            self.assertEqual(status["state"], "quarantine")
            self.assertGreater(status["generation"], claim["generation"])
            self.assertRaises(ValueError, ask, "renew", *auth, actor="writer")
            self.assertTrue(ask("--op", "pickup", "claim-next", actor="writer")["revoked"])
            self.assertRaises(ValueError, restore, fingerprint)
            self.assertEqual((root / "input").read_bytes(), b"unchanged")


if __name__ == "__main__":
    unittest.main()
