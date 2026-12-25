"""Small disposable public trees. No ledger, private inputs, provider or game."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.handoffs.catalog import scan

HEADER = """| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
"""
DICE = "- [ ] **26 · Build 3D dice.** Unplanned."
MAP = "- [ ] **35 · Integrate effects.** Work pending."
BACKLOG = f"## Backlog\n### Priority 3\n{DICE}\n{MAP}\n"
MOBILE = HEADER + """| 1.1 | 1 | 2 | Route matrix | — | W1 | 1–3 | complete | [Proof](../../evidence/check.md) |
| 1.2 | 1 | 2 | Keyboard | 1.1 | W2 | 1–3 | in_progress | [Partial](../../evidence/check.md) |
| 1 | root | 1 | Input | 1.1 1.2 | W3 | 1–2 | planned | — |
| root | — | 0 | Mobile interface | 1 | W4 | 1–2 | planned | — |

### 1.2 · Keyboard
- **Measurable** — Test two layouts.
"""


def by_key(result):
    return {row["key"]: row for row in result["units"]}


class CatalogTest(unittest.TestCase):
    def put(self, rel, text):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.put("ROADMAP.md", BACKLOG + "## Completed backlog items\n- [x] **8 · Minimap.**\n")
        self.put("design/production/README.md", """| [26 · Mobile](26.md) | World chat | 07 | Phone |
| [07 · Input](07.md) | Game chat | — | Gestures |
""")
        self.put("design/production/26.md", MOBILE)
        self.put("design/production/07.md", HEADER +
                 "| root | — | 0 | Input | — | W1 | 1–2 | blocked | Waiting on evidence. |\n")
        self.put("design/production/map-handoff.md", "Next phone check")
        self.put("evidence/check.md", "Only one layout verified")

    def test_identity_order_aliases_and_explicit_migrations(self):
        initial = by_key(scan(self.root))
        self.put("ROADMAP.md", BACKLOG.replace(DICE + "\n" + MAP, MAP + "\n" + DICE)
                 .replace("Build 3D dice", "Rename dice"))
        self.put("design/production/handoff-map.json", json.dumps({
            "aliases": {"dice/root": "roadmap/26"},
            "successors": {"mobile/old": ["production/26/1.1", "production/26/1.2"],
                           "first/old": ["roadmap/35"], "second/old": ["roadmap/35"]},
            "links": {"production/26/1": ["roadmap/35"]},
        }))
        changed = scan(self.root)
        now = by_key(changed)
        self.assertTrue({"roadmap/26", "production/26/root"} <= now.keys())
        self.assertNotEqual(initial["roadmap/26"]["order"], now["roadmap/26"]["order"])
        self.assertEqual(now["roadmap/26"]["title"], "Rename dice")
        self.assertEqual(now["production/26/1"]["priority"], 3)
        self.assertEqual(changed["aliases"]["dice/root"], "roadmap/26")
        self.assertNotIn("dice/root", now)
        self.assertEqual(len(changed["successors"]["mobile/old"]), 2)
        self.assertEqual(changed["successors"]["first/old"], changed["successors"]["second/old"])
        for collision in ({"aliases": {"roadmap/26": "production/26/root"}},
                          {"successors": {"removed": ["removed"]}}):
            with self.assertRaises(ValueError):
                scan(self.root, collision)
        self.put("ROADMAP.md", BACKLOG + DICE)
        with self.assertRaisesRegex(ValueError, "Duplicate work"):
            scan(self.root)

    def test_roadmap_subtasks_and_unranked_verification(self):
        self.put("ROADMAP.md", """## Backlog
### Priority 1
- [ ] **1 · Spells.**
  - [ ] Check targeting.
  - [ ] **2 · Previews.**
  - [ ] **3 · Concentration.**
- [ ] **38 · Visual continuity.**
### Priority 5
- [ ] **29 · Imports.**
## Awaiting verification
- [ ] **30 · Ask the DM.**
## Completed backlog items
- [x] **31 · Error reporting.**
""")
        result = scan(self.root)
        self.assertEqual(result["issues"], [])
        items = by_key(result)
        for key in ("roadmap/2", "roadmap/3"):
            self.assertEqual(items[key]["parent"], "roadmap/1")
            self.assertEqual(items[key]["priority"], 1)
        self.assertIsNone(items["roadmap/38"]["parent"])
        check = items["roadmap/30"]
        self.assertEqual((check["status"], check["priority"]), ("awaiting_verification", 99))
        self.assertIn("deliberate", check["blocked"])
        self.assertEqual(items["roadmap/31"]["status"], "complete")

    def test_progress_and_receipts_preserved_missing_proof_held(self):
        self.put("design/production/26.md", MOBILE.replace("[Proof](../../evidence/check.md)",
                                                         "[Proof](../../evidence/missing.md)"))
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        first = scan(self.root)
        self.assertEqual(first, scan(self.root))
        self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()})
        units = by_key(first)
        self.assertEqual(len(units), 8)
        self.assertIn("scope", units["roadmap/26"]["note"])
        self.assertEqual(units["roadmap/8"]["status"], "complete")
        task = units["production/26/1.2"]
        self.assertEqual((task["status"], task["reviewer"]), ("in_progress", "world"))
        self.assertIn("design/production/map-handoff.md", task["refs"])
        self.assertIn("evidence/check.md", task["refs"])
        self.assertEqual(units["production/26/1.1"]["status"], "complete")
        self.assertIn("missing reference", units["production/26/1.1"]["blocked"])
        self.assertEqual(first["issues"], ["production/26/1.1: missing reference evidence/missing.md"])
        self.assertEqual(task["needs"], ["production/26/1.1"])
        self.assertEqual(units["production/26/root"]["needs"], ["production/26/1", "production/07/root"])
        self.put("design/production/26.md", MOBILE.replace("two layouts", "three layouts"))
        revised = by_key(scan(self.root))
        self.assertNotEqual(task["version"], revised["production/26/1.2"]["version"])
        self.assertEqual(units["production/26/root"]["version"], revised["production/26/root"]["version"])

    def test_specialist_reviews_and_past_transfers_are_not_new_work(self):
        self.put("design/production/spells.md", """| 2 | World | 6.4 6 |
""" + HEADER + """| 6.4 | 6 | 2 | Third | — | W1 | 1–3 | in_progress | — |
| 6 | root | 1 | Levels | 6.4 | W2 | 1–2 | planned | — |
| root | — | 0 | All | 6 | W3 | 1–2 | planned | — |
""")
        self.put("design/production/spells-rolling.csv",
                 "packet,current_writer_and_level_review,proposed_effect_writer,level,r5_batch,spell_id\n"
                 "A1,2,1,3,6.4/individual/1,public-example\n")
        self.put("design/production/death-house/README.md", "| H.root | M.root | Geometry |\n")
        for plan in ("house", "minimap"):
            self.put("design/production/death-house/" + plan + ".md", HEADER +
                     "| root | — | 0 | Gate | — | W1 | 1–2 | ready | — |\n")
        report = scan(self.root)
        self.assertFalse(report["issues"])
        units = by_key(report)
        self.assertEqual(units["death-house/minimap/root"]["needs"], ["death-house/house/root"])
        self.assertEqual(units["death-house/minimap/root"]["links"], ["roadmap/8"])
        self.assertEqual(sum(k.startswith("spells/") for k in units), 3)
        self.assertEqual(units["spells/6.4"]["reviewer"], "world")
        self.assertEqual(units["spells/6.4"]["legacy_transfers"][0]["proposed"], "lead")

    def test_refuse_indirect_or_restricted_sources_and_report_bad_rows(self):
        (self.root / "alias").symlink_to(self.root / "evidence")
        self.put("design/production/26.md", MOBILE.replace(
            "[Proof](../../evidence/check.md)",
            "[Proof](../../alias/check.md) [X](../../private/avoid.txt) [X](../../draft/avoid.txt)")
            .replace("| 1 | root", "| invalid |\n| 1 | root"))
        report = scan(self.root)
        self.assertTrue(any("unsupported schedule row" in x for x in report["issues"]))
        self.assertNotIn("avoid.txt", json.dumps(report))
        self.assertIn("unsafe", by_key(report)["production/26/1.1"]["blocked"])
        (self.root / "design/production/27.md").symlink_to(self.root / "design/production/26.md")
        with self.assertRaises(ValueError):
            scan(self.root)

    def test_earlier_evidence_filename_and_project_path(self):
        self.put("design/autoplay-brain-tree.md", HEADER +
                 "| root | — | 0 | Run | — | W1 | 1–2 | complete | checks.log and tests/example.cjs |\n")
        self.put("evidence/autoplay/checks.log", "pass")
        self.put("tests/example.cjs", "")
        report = scan(self.root)
        self.assertFalse(report["issues"])
        self.assertEqual(by_key(report)["earlier/autoplay/root"]["refs"],
                         ["evidence/autoplay/checks.log", "tests/example.cjs"])

    def test_window_first_and_compact_schedules(self):
        self.put("design/production/room-builder.md", """| Window | ID | Parent | Depth | Chat | Outcome | Blocking IDs | Class | Minutes | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| W1 | 1.1 | 1 | 2 | 2 | Inventory | — | B | 1–2 | ready |
| W2 | 1.2 | 1 | 2 | 4 | View | 1.1 | U | 2–3 | planned |
| W3 | 1 | root | 1 | 3 | Verify | 1.1, 1.2 | B | 1–2 | planned |
| W4 | root | — | 0 | 1 | Join | 1 | B | 1–2 | planned |
""")
        leaves = [f"|1.{i} Case {i}|Test|Verify|Chat 3 · local inputs"
                  + (" after 1.1" if i > 1 else "") + "|Proof|1–2 min|complete|" for i in range(1, 6)]
        self.put("design/production/classes44.md", """|ID and output|Specific|Measurable|Achievable · owner and prerequisites|Relevant|Time-bound|Execution|
|---|---|---|---|---|---|---|
""" + "\n".join(leaves) + """

|ID|Output and acceptance|Status|
|---|---|---|
|1|Shared rules|complete|
|root|Join|in_progress|
""")
        self.put("design/production/dm-work-ledger.md",
                 "| [26 W2](26.md) | 1.2 · Keyboard | in_progress | 1.1 | check |\n")
        result = scan(self.root)
        units = by_key(result)
        self.assertEqual(units["room-builder/1"]["needs"], ["room-builder/1.1", "room-builder/1.2"])
        self.assertEqual(units["room-builder/1.2"]["reviewer"], "engine")
        self.assertEqual(units["room-builder/root"]["order"], 4)
        self.assertEqual(units["classes44/1.2"]["needs"], ["classes44/1.1"])
        self.assertEqual(units["classes44/1.2"]["reviewer"], "dm")
        self.assertEqual(units["classes44/1"]["status"], "complete")
        self.assertEqual(len(units["classes44/1"]["needs"]), 5)
        self.assertIn("missing prerequisite", units["classes44/root"]["blocked"])
        self.assertIn("design/production/dm-work-ledger.md", units["production/26/1.2"]["refs"])


if __name__ == "__main__":
    unittest.main()
