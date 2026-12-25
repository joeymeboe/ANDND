"""Revalidate the historical #68 review on the original and changed map."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campaign.exceptions71.adapters import DATA, read
from campaign.exceptions71.adapters.review import revalidate

base = DATA / "68/import68/v3"
source = (ROOT / "tests/interpretation68/shore.txt").read_text()
sheet = read(ROOT / "tests/interpretation68/sheet.json")
review = read(base / "review.json")
legacy = revalidate(source, sheet, review)
assert legacy["stale"] and not legacy["accepted"] and not legacy["emitted"]
review = dict(revision="b0ac42b58d13a19b3269adf09596325f3e476918a8bb3fb66303826ea13de6c8", approve=True)
first = revalidate(source, sheet, review)
assert first["accepted"] and first["emitted"] and not first["stale"]
assert first["packRevision"] == read(base / "accepted/pack.json")["revision"]
assert revalidate(source, sheet, review) == first
changed = {**sheet, "points": {**sheet["points"], "6": [1, 0]}}
held = revalidate(source, changed, review)
assert held["revision"] != first["revision"] and held["stale"]
assert not held["accepted"] and not held["emitted"] and held["packRevision"] is None
print("Historical review refused, new synthetic review verified twice, changed map refused.")
