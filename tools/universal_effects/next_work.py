"""Read the full #74 schedule, including work outside the handoff queue.

This is a progress aid only. No authority to assign work, approve a source,
execute candidates, or infer account usage from budgets or elapsed time.
"""
import json
from graphlib import TopologicalSorter
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / "design/production/universal-effects.md"
EVIDENCE = ROOT / "evidence/production/universal-effects/r1"


def classify(tasks, order):
    complete = {k for k, row in tasks.items() if row["Status"] == "complete"}
    ready, decisions, holds, waiting = [], [], [], {}
    needs, first, early = {}, {}, {}
    # Full acceptance and early dependencies must form one acyclic graph.
    guard = TopologicalSorter()
    for key, row in tasks.items():
        required = set(row.get("Prepare", "").split())
        if "Prepare" in row and (not required or not required <= tasks.keys() or row.get("Depth") != "2"):
            raise ValueError("Invalid preparation prerequisites " + key)
        guard.add(key, *(required | (set(row["Needs"].split()) - {"—", "–", "-"})))
    guard.prepare()
    for key in order:
        row = tasks[key]
        unmet = set(row["Needs"].split()) - complete - {"—", "–", "-"}
        if "Prepare" in row:
            required = set(row["Prepare"].split())
            if unmet and required <= complete:
                early[key] = sorted(unmet)
        needs[key] = unmet
        if key in complete:
            if unmet:
                raise ValueError("Completion without dependencies " + key)
            continue
        if unmet and key not in early:
            if any(n not in first for n in unmet):
                raise ValueError("Unresolved dependency order " + key)
            first[key] = set().union(*(first[n] for n in unmet))
            waiting[key] = {"needs": sorted(unmet), "first": sorted(first[key])}
            continue
        first[key] = {key}
        if row["Status"] == "awaiting_verification":
            decisions.append(key)
        elif row["Status"] == "blocked":
            holds.append(key)
        else:
            ready.append(key)
    if len(tasks) != sum(map(len, (complete, ready, decisions, holds, waiting))):
        raise ValueError("Unclassified task")
    earliest = set(ready + decisions + holds)
    unlocks = {k: sorted(t for t in waiting if needs[t] == {k}) for k in sorted(earliest)}
    pairs = {t: sorted(needs[t]) for t in waiting if len(needs[t]) > 1 and needs[t] <= earliest}
    return {"nodes": len(tasks), "accepted": len(complete), "ready": ready,
            "review": decisions, "holds": holds, "waiting": waiting,
            "wouldUnlockAlone": unlocks, "jointPrerequisites": pairs,
            "developmentOnly": early}


def inspect():
    validator = runpy.run_path(str(ROOT / "tools/automation_checks/tree.py"))
    text = PLAN.read_text(encoding="utf-8")
    result = validator["validate"]({"U": (7, 2, text)})
    tasks = validator["records"](text)
    report = classify(tasks, [key.removeprefix("U.") for key in result["order"]])
    paths = {task: EVIDENCE / task / "receipt.md" for task in report["review"]}
    report["missingReviewNotes"] = [k for k, path in paths.items() if not path.is_file()]
    report["boundary"] = "Schedule only. Check actual receipts, holds, staffing and reserve before resuming."
    return report


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--brief"]):
        raise SystemExit("Optional --brief only")
    report = inspect()
    if sys.argv[1:]:
        report["waiting"] = len(report["waiting"])
    print(json.dumps(report, indent=None if sys.argv[1:] else 2))
