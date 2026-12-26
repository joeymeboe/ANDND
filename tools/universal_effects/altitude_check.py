"""Small independent addendum to 4.1. Never alter the approved first attempt."""
from pathlib import Path
from hashlib import sha256
import json
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT / "evidence/production/universal-effects/r1"
OUT = BASE / "altitude"
TOOL = HERE / "operations_check.py"


def check(ok):
    if not ok:
        raise ValueError("Changed input or missing authorization for altitude comparison")


def digest(data):
    return sha256(data).hexdigest()


def main():
    check(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and
          sys.argv[1:] in (["--propose"], ["--check"]))
    data = TOOL.read_bytes()
    check(digest(data) == "3bcb1247fddc423cc655823b90eb803933345196a91909613e2c894f17fe53bb")
    ns = {"__file__": str(TOOL), "__name__": "checked_operations"}
    exec(compile(data, str(TOOL), "exec"), ns)
    read = ns["read"]
    proposal = read(BASE / "solo/proposal.json", "4c0b079fafee5dc10a6d88cb101509974d3abdd91122cb6f58d82699743f19be")
    first = read(BASE / "solo/checked.json", "4f0c8740905cee783979920504f875c10e4d475c325af13612eff6592a0f755c")
    check(read(HERE/"operations.pin").strip().decode() == "5e3942ebe2cee120a02fa369c15fb33c231872b37372dcc1f55868565dcf8727")
    read(BASE/"solo/review.json", json.loads(first)["review"])
    files = [Path(__file__), OUT/"vectors.json", OUT/"receipt.md"]
    plan = dict(author="chat1", task="4.1", scope="only two synthetic altitude comparisons",
                parent=digest(proposal), first=digest(first),
                pins={str(p.relative_to(ROOT)):digest(read(p)) for p in files})
    text = (json.dumps(plan, indent=2, sort_keys=True)+"\n").encode()
    if sys.argv[1] == "--propose":
        with (OUT/"proposal.json").open("xb") as f:
            f.write(text)
        print(digest(text))
        return
    check(read(OUT/"proposal.json") == text)
    pin = read(HERE/"altitude.pin").strip().decode()
    review = json.loads(read(OUT/"review.json", pin))
    check(review["reviewer"] == "chat4" and review["author"] == "chat1" and
          review["accepted"] is True and review["proposal"] == digest(text) and
          review["task"] == "4.1" and review["scope"] == plan["scope"] and review["gaps"] == [])
    _, parent, earlier, code, payload = ns["collect"]()
    check((json.dumps(parent,indent=2,sort_keys=True)+"\n").encode() == proposal)
    vectors = json.loads(read(OUT/"vectors.json",plan["pins"][str((OUT/"vectors.json").relative_to(ROOT))]))
    check(len(vectors)==2)
    payload["tests"] = {"measure": vectors}
    result = ns["execute"](earlier, code, payload, {"measure"})
    print(json.dumps(dict(proposal=digest(text), review=pin, cases=result, gameplay=False),indent=2))
    check(all(row["ok"] is True for row in result))


if __name__ == "__main__":
    main()
