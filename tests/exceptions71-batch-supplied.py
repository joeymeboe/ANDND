"""A caller can combine selected decoded evidence without using the study roster."""
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.exceptions71 import run
from campaign.exceptions71.adapters import DATA, read, supplied

base = DATA / "68/import68/v3"
accepted = read(base / "accepted/result.json")
held = read(base / "unresolved/result.json")
issue = read(DATA / "69/geometry69/issues.json")[0]
unknown = dict(issue, reason="Excluded source wording", key="a"*64)
play = DATA / "70/play70"
pack = read(play / "lock.json")
coverage = read(play / "lock/coverage.json")
case = read(next((play / "lock").glob("288*.json")))
observations = supplied(imports68=[held, accepted], geometry69=[issue, unknown],
                        replays70=[(pack, coverage, case)])
with tempfile.TemporaryDirectory() as state:
    report = run(observations, state)
assert report["counts"]["held"] == 4 and "Excluded source wording" not in str(report)
assert report["counts"]["attempts"] == 0
assert "geometry-held" in {i["reason"] for i in report["issues"]}
try:
    supplied(replays70=[(pack, coverage, dict(case, revision="0"*64))])
except ValueError:
    pass
else:
    raise AssertionError("mismatched replay accepted")
print("Caller-selected batch held 4, excluded accepted import and refused stale replay.")
