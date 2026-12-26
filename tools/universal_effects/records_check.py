"""Run the independently reviewed, isolated 2.1 codec and fixed probes only."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"
TOOLS = ROOT / "tools/universal_effects"
OPENING = "10e68961a1226254438a928e805ee0fbab21bb8e67801393844ef9082a930442"


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(raw):
    return sha256(raw).hexdigest()


def fixed(path, pin):
    require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
            "Unexpected input location")
    raw = path.read_bytes()
    require(digest(raw) == pin, "Changed input " + path.name)
    return raw


def inspect():
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode
            and len(sys.argv) == 1, "Use python3 -I -S -B tools/universal_effects/records_check.py")
    opening = json.loads(fixed(BASE / "1/review.json", OPENING))
    require(opening["reviewer"] == "chat1" and opening["accepted"] is True, "Opening review")
    verified = {name: fixed(ROOT / name, pin) for name, pin in opening["pins"].items()}
    joined = json.loads(verified[str((BASE / "1/joined.json").relative_to(ROOT))])
    for name, pin in joined["pins"].items():
        fixed(BASE / name, pin)

    # This approval anchor is maintained by the independent reviewer outside
    # the proposed source, test inputs, inspected data and command line.
    anchor = TOOLS / "records.pin"
    require(anchor.resolve(strict=True) == anchor and anchor.stat().st_nlink == 1, "Approval alias")
    pin = anchor.read_text(encoding="ascii").strip()
    proof = BASE / "2.1/review.json"
    review = json.loads(fixed(proof, pin))
    require(review["task"] == "2.1" and review["author"] == "chat4" and review["reviewer"] == "chat1"
            and review["accepted"] is True and review["opening"] == OPENING, "Wrong review")
    names = ("tools/universal_effects/records_check.py", "tools/universal_effects/records-check.cjs",
             "evidence/production/universal-effects/r1/2.1/proposal.json",
             "evidence/production/universal-effects/r1/2.1/vocabularies.json",
             "evidence/production/universal-effects/r1/2.1/refusals.json")
    _, test, proposal, positive, negative = [fixed(ROOT / name, review["pins"][name]) for name in names]
    require(review["manifest"] == json.loads(proposal)
            and review["manifest"]["entries"] == ["records.cjs"]
            and list(review["manifest"]["files"]) == ["records.cjs"]
            and review["manifest"]["files"]["records.cjs"]["imports"] == [], "Unexpected program")

    caller = "tools/universal_effects/stage.py"
    scope = {"__file__": str(ROOT / caller), "__name__": "opening"}
    exec(compile(verified[caller], scope["__file__"], "exec"), scope)
    data = scope["admit"]()
    gate = sys.modules["gate"]
    program = gate.reviewed(ROOT / "campaign/universal-effects/core", proof, pin)["records.cjs"]
    require(digest(data["contract.json"]) == joined["data"]["contract.json"], "Schema mismatch")
    vectors = dict(contract=gate.decode(data["contract.json"]),
                   positive=gate.decode(positive), negative=gate.decode(negative))
    # Only the verified in-memory source and independent harness are text
    # input to the JS interpreter. Cases never contribute to executable text.
    run = subprocess.run(["/usr/bin/node", "--input-type=commonjs", "--disallow-code-generation-from-strings",
                          "-e", (program + b"\n" + test).decode()],
                         input=json.dumps(vectors).encode(), cwd="/", capture_output=True,
                         env={}, timeout=15)
    require(run.returncode == 0, "Record check failed " + run.stderr.decode()[:900])
    results = gate.decode(run.stdout)
    require(results["roundTrips"] == 26 and results["observedFacts"] == 3
            and len(results["refused"]) == 15 and len(results["challenges"]) == 6,
            "Missing independent test result")
    return dict(task="2.1", review=pin, opening=OPENING, source=digest(program),
                harness=digest(test), gameplay=False, **results)


if __name__ == "__main__":
    print(json.dumps(inspect(), indent=2))
