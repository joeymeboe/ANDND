import argparse
import json
import sys
from pathlib import Path
from . import Review68, Coverage, Corridor, controls, run

state = Path(__file__).resolve().parents[2]/"private/priority-pipeline/71/exceptions71/ledger"
parser = argparse.ArgumentParser(description="Offline exception ledger. No promotion or release.")
parser.add_argument("batch",choices=["upstream","controls","strip","mixed","coverage","coverage-control","review68"])
parser.add_argument("--decide",nargs=2,metavar=("PIN","DISPOSITION"))
parser.add_argument("--view",choices=["counts","queue","issues","all"],default="counts")
args = parser.parse_args()
rows = []
if args.batch in ("mixed","upstream"):
    from .adapters import rows as upstream
    rows.extend(upstream())
if args.batch in ("mixed","controls"):
    rows.extend(controls())
if args.batch == "review68":
    rows.append(Review68())
if args.batch in ("coverage","coverage-control"):
    rows.append(Coverage(args.batch=="coverage-control"))
if args.batch == "strip":
    try:
        payload = sys.stdin.buffer.read(8193)
        if len(payload)>8192:
            raise ValueError()
        raw = json.loads(payload)
        if type(raw) is not dict or set(raw) != {"number","width","door","solids","cached"}:
            raise ValueError()
        if type(raw["solids"]) is not list or type(raw["cached"]) is not list:
            raise ValueError()
        rows.append(Corridor(raw["number"],raw["width"],raw["door"],tuple(raw["solids"]),tuple(raw["cached"])))
    except (ValueError,TypeError,RecursionError):
        parser.error("invalid strip input")
try:
    result = run(rows,state,args.decide)
except ValueError as exc:
    parser.error(str(exc))
print(json.dumps(result if args.view=="all" else result[args.view],indent=2))
