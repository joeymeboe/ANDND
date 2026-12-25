"""Scoped #68/#69 decisions and redacted unresolved #71 observations."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from campaign.import63r.decisions.bridge import run_review

fixture = json.loads(subprocess.check_output(["node", root/"tests/review63r.cjs"]))
with tempfile.TemporaryDirectory() as directory:
    first = run_review(fixture["open"], directory)
    assert first["counts"]["held"] == 3
    assert sorted(q["affected"] for q in first["queue"]) == [1, 1, 2]
    partial = run_review(fixture["partial"], directory)
    assert partial["counts"]["held"] == 2 and partial["counts"]["protected"] == 1
    assert partial == run_review(fixture["partial"], directory)
    assert "Landing" not in json.dumps(first)
    assert {q["pin"] for q in partial["queue"]} < {q["pin"] for q in first["queue"]}
print(json.dumps(fixture["counts"], indent=2))
