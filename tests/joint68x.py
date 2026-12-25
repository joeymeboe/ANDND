"""Run the combined reader and pass its synthetic numbered-list holds through #71."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campaign.exceptions71 import run
from campaign.exceptions71.adapters import import_rows

result = json.loads(subprocess.check_output(["node", ROOT/"tests/joint68x.cjs", "--ledger"]))
rows = list(import_rows(result))
with TemporaryDirectory() as ledger:
    report = run(rows + rows, ledger)
    assert report["counts"]["held"] == 2 and report["counts"]["decisions"] == 0
    assert len({i["cause"] for i in report["issues"]}) == 2
    for issue in report["issues"]:
        assert issue["status"] == "held" and issue["source"] == result["revision"]
        assert issue["reason"] == "import-held" and issue["stage"] == "import"
    assert "Lose 3 hp" not in json.dumps(report)
print("Joint reader checks passed. #71 retained separate schema and effect holds after duplicate intake.", result["rules"])
