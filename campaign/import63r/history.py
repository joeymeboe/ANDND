"""Repeat a source approval and coverage check under #71. No publication."""
import hashlib
import json
from pathlib import Path
import sys
from campaign.exceptions71 import run, Review68, Coverage
from campaign.import63r.decisions.bridge import run_review


def audit(snapshot, directory):
    result = {"open": run_review(snapshot["decisions"], directory)}
    cases = []
    if "approved" in snapshot:
        row = snapshot["approved"]
        cases.append(Review68.approved(row["source"], row["sheet"],
                                      dict(revision=row["revision"], approve=True), row["pack"]))
    if "coverage" in snapshot:
        # #70 emits UTF-8, two-space JSON, final newline. The original bytes are
        # retained rather than encoded a second time in Python.
        raw = snapshot["coverage"].encode()
        coverage = json.loads(raw)
        cases.append(Coverage.measured(snapshot["pack"].encode(), budget=coverage["budget"],
                                       seeds=[r["seed"] for r in coverage["runs"]],
                                       expected=hashlib.sha256(raw).hexdigest(),
                                       traces=[s.encode() for s in snapshot["traces"]]))
    if cases:
        result["checks"] = run(cases, directory)
    return result


if __name__ == "__main__":
    print(json.dumps(audit(json.load(sys.stdin), Path(sys.argv[1]))))
