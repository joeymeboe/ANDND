"""Historical public pins must fail closed after the rule upgrade."""
from pathlib import Path
import json
import sys
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campaign.exceptions71.adapters.review import revalidate
from campaign.exceptions71.resolution import REVISION

fixture = ROOT / "tests/interpretation68"
result = revalidate((fixture / "shore.txt").read_text(),
                    json.loads((fixture / "sheet.json").read_text()),
                    {"revision": REVISION, "approve": True})
assert result["revision"] != REVISION and result["stale"]
assert not result["emitted"] and not result["accepted"] and result["packRevision"] is None
print("Historical review held, fresh interpreter revision", result["revision"])
