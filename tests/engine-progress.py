"""Run with python3 -I -B tests/engine-progress.py. All records are synthetic."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from engine_registry.progress import progress


PLAN = "design/example.md"
ROW = {"plans": [PLAN], "coverage": "dedicated"}
TODO = """- [x] **Other** (#14)
  **100%** · 13/13 accepted
- [ ] **Example** (#4)
  **48.8%** signed off · 21/43 · Dedicated Brain Tree
  Passed 110/110 in the old test.
  - [x] **Child** (#5)
    Complete for the trial · Shared Brain Tree
"""


def task(text=TODO, number=4, **options):
    return progress({**ROW, "todo": number, **options}, {"TODO.md": text, PLAN: FINISHED})


def plan(text, **options):
    return progress({**ROW, **options}, {PLAN: text, "design/other.md": FINISHED})


def unknown(result, status=None):
    assert all(result[k] is None for k in ("done", "total", "percent")), result
    assert result["status"] and (not status or result["status"] == status), result


# The indexed format allows Window before ID and a linked status.
INDEX = """N = 2 and M = 1
| Window | ID | Parent | Depth | Needs | Status |
|---|---|---|---|---|---|
| W1 | 1 | root | 1 | — | [checked](proof.md) |
| W2 | 2 | root | 1 | 1 | ready |
| W3 | root | — | 0 | 1 2 | planned |
"""
FINISHED = INDEX.replace("ready", "complete").replace("planned", "complete")

assert task() == dict(status="in progress", source="TODO.md", done=21, total=43, percent=48.8)
assert task(TODO.replace("48.8%", "51.2%").replace("21/43", "22/43"))["done"] == 22
assert task(number=14)["done"] == 13
unknown(task(number=5), "complete")
unknown(task(number=1), "missing TODO item")
unknown(task(TODO + TODO), "duplicate TODO item")
unknown(task(TODO.replace("21/43", "19/43")), "conflicting TODO counts")
unknown(task(TODO.replace("21/43", "3/0")), "invalid TODO counts")
unknown(task(TODO.replace("[ ]", "[x]")), "conflicting TODO status")
unknown(task(TODO.replace("Dedicated", "Shared")))
unknown(task(TODO.replace("**48.8%** signed off", "Measurements")))
unknown(task(TODO.replace("**48.8%** signed off", "95% target")))
unknown(task(TODO.replace("**48.8%** signed off", "21/43 original checks")))
unknown(task(state="Trial superseded"), "Trial superseded")
for label in ("Paused", "Reopened", "Superseded", "Partial"):
    unknown(task(TODO.replace("**48.8%** signed off", f"**{label} for review**")), label.lower())
unknown(progress({**ROW, "todo": 4}, {"TODO.md": TODO, PLAN: "**Superseded**\n" + FINISHED}),
        "superseded")
for coverage in ("shared", "related", "none"):
    unknown(task(coverage=coverage))
    unknown(plan(FINISHED, coverage=coverage))

assert plan(INDEX) == dict(status="in progress", source=PLAN, done=1, total=3, percent=33.3)
assert plan(FINISHED)["percent"] == 100
assert plan(INDEX.replace("Status", "State").replace("planned", "blocked"))["status"] == "blocked"
unknown(plan(FINISHED, state="Reopened after review"), "Reopened after review")
unknown(plan(INDEX, plans=["design/missing.md", "design/other.md"]), "missing plan")
unknown(progress({"plans": []}, {}), "unknown")
for bad in (
        "All nodes complete · 3/3",
        INDEX.replace("N = 2 and M = 1", ""),
        INDEX.replace("N = 2", "N = 2000000000"),
        INDEX.replace("M = 1", "M = 2000000000"),
        INDEX.replace("N = 2", "N = 3"),
        INDEX.replace("W2 | 2", "W2 | 1"),
        INDEX.replace("W2 | 2", "W2 | 3"),
        INDEX.replace("W2 | 2", "W2 | 02"),
        INDEX.replace("W2 | 2 | root", "W2 | 2 | 1"),
        INDEX.replace("1 | 1 | ready", "2 | 1 | ready"),
        INDEX.replace("ready", "unrecognized"),
        INDEX.replace("ready", "ready | more"),
        INDEX.replace("planned", "complete"),
        INDEX.replace("planned", "reopened"),
        FINISHED.replace("— | [checked]", "3 | [checked]"),
        FINISHED.replace("— | [checked]", "2 | [checked]"),
        FINISHED.replace("[checked](proof.md)", "planned"),
        INDEX.rsplit("| W3", 1)[0],
        INDEX + INDEX):
    unknown(plan(bad))

# Character Builder V2 uses named Node joins. Save V3 splits N and M
# across sentences and has an explicit Status alongside an Execution column.
SPLIT = """2 branches × 2 levels
| ID | Execution and evidence |
|---|---|
| 1.1 | complete · wired |
| 1.2 | complete · inspected |
| 2.1 | complete · exercised |
| 2.2 | complete · rechecked |

| Node | Status |
|---|---|
| 1 · First | complete |
| 2 · Second | complete |
| root · Finished | complete |
"""
assert plan(SPLIT)["done"] == 7
assert plan(SPLIT.replace("2 branches × 2 levels", "Brain Tree 2×2"))["done"] == 7
assert plan(SPLIT.replace("Execution and evidence", "Execution and status")
            .replace("complete · wired", "wired · complete"))["done"] == 7
save = SPLIT.replace("2 branches × 2 levels", "N = 2 groups. M = 2 levels.") \
            .replace("Execution and evidence", "Execution | Status") \
            .replace("|---|---|", "|---|---|---|", 1).replace("| complete ·", "| prepare | complete ·")
assert plan(save)["done"] == 7
unknown(plan(SPLIT.replace("complete · wired", "request review")))

# The single document also contains a retired predecessor and a sibling plan.
editions = "## Old\n**Historical**\n" + FINISHED + "\n## Current\n### Schedule\n" + INDEX
assert plan(editions, section="Current") == plan(INDEX)
assert plan(editions + "\n## Newer\n" + FINISHED, section="Current") == plan(INDEX)
assert plan(editions + "\n# Next\n" + FINISHED, section="Current") == plan(INDEX)
unknown(plan(editions, section="Old"), "historical")
unknown(plan(editions, section="Curr"), "missing or ambiguous section")
unknown(plan(editions + "\n### Current\n", section="Current"), "missing or ambiguous section")
print("PASS engine registry progress · TODO summaries, dedicated schedules, conflicts and holds")
