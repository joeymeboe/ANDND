"""Focused local checks for handoff snapshots. All data is disposable."""
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.handoffs.files import Files


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "project"
        self.storage = self.root / "private" / "work-handoffs"
        self.stage = self.storage / "stages" / "one"
        self.files = Files(self.root, self.storage)
        (self.root / "src").mkdir(parents=True)
        (self.root / "src/file").write_bytes(b"\xff\x00\n")
        (self.root / "src/file").chmod(0o640)

    def test_scope(self):
        paths = ["src//./file", "./src/file", "new/dir/file"]
        self.assertEqual(self.files.scope(paths), ["new/dir/file", "src/file"])
        self.assertEqual(self.files.scope(paths + ["src//"]), ["new/dir/file", "src/"])
        for path in ("", ".", "../other", "/home", "src/../x", "src", "src/file/",
                     "private/x", ".git/config", ".env.local", "key.pem", "src/secret.key",
                     "src/draft/", "a\\b", "a\nb"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                self.files.scope([path])
        for collision in (["new", "new/x"], ["new", "new/"]):
            self.assertRaises(ValueError, self.files.scope, collision)

    def test_generation_and_publication(self):
        paths = ["src/", "remove", "new/place/add", "inputs/"]
        (self.root / "remove").write_bytes(b"")
        base = self.files.capture(paths)
        self.files.materialize(base, self.stage, paths)
        self.assertRaises(ValueError, self.files.materialize, base, self.stage)
        self.assertEqual(self.files.capture(paths, self.stage), base)
        (self.stage / "src/file").chmod(0o750)
        (self.stage / "remove").unlink()
        (self.stage / "new/place/add").write_bytes(b"new\0bytes")
        saved = self.files.capture(paths, self.stage)
        self.assertNotEqual(base["src/file"], saved["src/file"])
        self.assertEqual(base, self.files.capture(paths))

        successor = self.stage.with_name("two")
        self.files.materialize(saved, successor)
        (self.stage / "src/file").write_bytes(b"late")
        self.assertEqual(self.files.capture(paths, successor), saved)
        self.assertEqual((successor / "src/file").read_bytes(), b"\xff\x00\n")
        for name in sorted(set(base) | set(saved)):
            change = name, base.get(name), saved.get(name)
            self.assertTrue(self.files.apply(*change))
            self.assertFalse(self.files.apply(*change))
        self.assertEqual(self.files.capture(paths), saved)
        self.assertEqual((self.root / "src/file").stat().st_mode & 0o777, 0o750)
        self.assertEqual((self.root / "new/place/add").read_bytes(), b"new\0bytes")
        self.assertFalse((self.root / "remove").exists())

    def test_conflicting_writes(self):
        name = "src/file"
        token = self.files.capture([name])[name]
        (self.root / name).write_bytes(b"external")
        for old, new in ((None, token), (token, None)):
            self.assertRaises(ValueError, self.files.apply, name, old, new)
        self.assertEqual((self.root / name).read_bytes(), b"external")

    def test_undeclared_changes_and_aliases(self):
        paths = ["src/file"]
        manifest = self.files.capture(paths)
        self.files.materialize(manifest, self.stage)
        stray = self.stage / "src/extra"
        stray.mkdir()
        self.assertRaises(ValueError, self.files.capture, paths, self.stage)
        stray.rmdir()
        stray.touch()
        self.assertRaises(ValueError, self.files.capture, paths, self.stage)
        stray.unlink()
        candidate = self.stage / "src/file"
        candidate.unlink()
        for new in (lambda: candidate.symlink_to(self.root / "src/file"),
                    lambda: candidate.hardlink_to(self.root / "src/file"),
                    lambda: os.mkfifo(candidate)):
            new()
            self.assertRaises(ValueError, self.files.capture, paths, self.stage)
            candidate.unlink()

        (self.root / "linked").symlink_to(self.root / "src")
        self.assertRaises(ValueError, self.files.scope, ["linked/file"])
        self.assertRaises(ValueError, self.files.capture, ["linked/"])
        self.assertRaises(ValueError, self.files.apply, "linked/new", None, manifest["src/file"])
        self.assertFalse((self.root / "src/new").exists())
        self.assertRaises(ValueError, self.files.materialize, manifest, self.root / "outside")

    def test_untrusted_snapshot(self):
        manifest = self.files.capture(["src/"])
        token = manifest["src/file"]
        for invalid in ({"../out": token}, {"private/file": token}, {"src": token, "src/file": token},
                        {"file": "../key"}, {"file": ["bad"]}, {"file": "0" * 64}):
            self.assertRaises(ValueError, self.files.verify, invalid)
        self.assertRaises(ValueError, self.files.materialize, manifest, self.stage, ["other/"])
        blob = self.storage / "blobs" / token
        blob.chmod(0o600)
        blob.write_bytes(b"altered")
        self.assertRaises(ValueError, self.files.verify, manifest)
        self.assertRaises(ValueError, self.files.materialize, manifest, self.stage)
        self.assertFalse(self.stage.exists())
        self.assertRaises(ValueError, self.files.apply, "other", None, token)
        self.assertFalse((self.root / "other").exists())


if __name__ == "__main__":
    unittest.main()
