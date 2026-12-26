"""Checks for #74.1.1 using only invented identities and inert records."""
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path

from assembly_inputs import assess
from retired import Retirements, pinned


class InputReview(unittest.TestCase):
    def test_exact_bytes_and_retired_path_are_separate_exclusions(self):
        marker = "a" * 64
        clean = "b" * 64
        guard = Retirements(1, 1, frozenset({"out/deleted.js"}), frozenset({marker}))
        sources = {"out/current.js": clean, "out/renamed.js": marker, "out/deleted.js": clean}
        self.assertEqual(guard.review(sources), {
            "out/deleted.js": "retired path", "out/renamed.js": "excluded bytes"})
        for invalid in ({}, {"a/../b": marker}, {"a//b": clean}, {"a": "unverified"}):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                guard.review(invalid)

    def test_input_pin_does_not_certify_packaged_output(self):
        current, emitted = "c" * 64, "d" * 64
        recipes = {"one": dict(source=current, sha256=emitted, edits=[None])}
        before = {"one": current, "two": current, "lost": current}
        observed = assess(before, {"one": emitted, "two": emitted, "extra": emitted}, recipes, {})
        self.assertEqual(observed["generated"], ["extra"])
        self.assertEqual(observed["otherTransforms"], {"two": emitted, "lost": None})
        self.assertTrue(observed["excludedRecipes"]["one"]["witnessed"])
        dormant = assess(before, before, recipes, {"one": current})
        self.assertFalse(dormant["excludedRecipes"]["one"]["witnessed"])
        self.assertFalse(any(assess(before, before, {}, {}).values()))

    def test_changed_evidence_and_aliases_are_held(self):
        with TemporaryDirectory() as d:
            path = Path(d).resolve() / "witness"
            path.write_bytes(b"")
            digest = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
            self.assertEqual(pinned(path, digest), b"")
            alias = path.with_name("alias")
            alias.symlink_to(path)
            with self.assertRaises(ValueError):
                pinned(alias, digest)
            path.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                pinned(path, digest)


if __name__ == "__main__":
    unittest.main()
