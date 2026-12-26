"""Inspect only the fixed #74 opening workspace. Never load candidate code.

Use python3 -I -S -B tools/universal_effects/stage.py from the project root.
The caller, independent decisions and accepted inspector are all outside
the two-file stage. No path, proof, module name or import policy arguments.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import ModuleType

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"
STAGE = ROOT / "private/universal-effects-r1/stage"
INSPECTOR = "8371938979ff82b5f1648837bbaa70e7b86e9fc402781ecbb39ca431ba6e43d3"
DATA = "944a92c0c5df607b9db30c9bd654d297cbe7b970034ae8bb69ec47cedddc84c2"
DECISION = "01b353a6419c1ad294714cfb90bfd62c13a6d6bd3f70a743e8302ed08f4f3fb0"


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def check_bytes(data, identity):
    require(sha256(data).hexdigest() == identity, "Changed review or inspector input")
    return data


def read(path, identity):
    require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
            "Aliased inspection input")
    return check_bytes(path.read_bytes(), identity)


def inspector():
    # Verify the static inspection tools themselves before importing any
    # project Python. Execute only these four pinned tool sources from RAM.
    # Neither sys.path, a user's preloads nor a bytecode cache supplies them.
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode,
            "Run with python3 -I -S -B")
    review = json.loads(read(BASE / "1.5/review.json", INSPECTOR))
    require(review["reviewer"] == "chat1" and review["accepted"] is True and not review["gaps"],
            "Static inspector has no approval")
    inputs = {name: read(ROOT / name, pin) for name, pin in review["pins"].items()}
    for name in ("retired", "assembly_inputs", "owners", "gate"):
        require(name not in sys.modules, "Preloaded helper " + name)
        relative = "tools/universal_effects/" + name + ".py"
        module = ModuleType(name)
        module.__file__ = str(ROOT / relative)
        sys.modules[name] = module
        exec(compile(inputs[relative], module.__file__, "exec"), module.__dict__)
    return sys.modules["gate"]


def admit():
    gate = inspector()
    contract = gate.decode(read(BASE / "1.6/review.json", DATA))
    proof = BASE / "1.7/review.json"
    raw = read(proof, DECISION)
    # Negative control without substituting a real receipt on disk.
    try:
        check_bytes(raw + b" ", DECISION)
    except ValueError:
        pass
    else:
        raise ValueError("Changed review admitted")
    decision = gate.decode(raw)
    proposal = gate.decode(read(BASE / "1.7/proposal.json", decision["proposal"]))
    require(decision["manifest"] == proposal and decision["reviewer"] == "chat4"
            and decision["author"] == "chat3" and decision["task"] == "1.7"
            and decision["inspector"] == INSPECTOR and decision["data"] == DATA,
            "Unapproved staging proposal")
    roles = {"contract.json": "terms", "examples.json": "cases"}
    require(contract["accepted"] is True and contract["pins"].keys() == roles.keys()
            and proposal["entries"] == list(roles)
            and proposal["files"] == {
                name: {"role": role, "imports": [], "sha256": contract["pins"][name]}
                for name, role in roles.items()}, "Only the two reviewed data inputs are permitted")
    for name, pin in contract["pins"].items():
        read(BASE / "1.6" / name, pin)
    return gate.reviewed(STAGE, proof, DECISION)


if __name__ == "__main__":
    require(len(sys.argv) == 1, "No external authorization or path accepted")
    records = admit()
    print(json.dumps({"task": "1.7", "review": DECISION, "inspector": INSPECTOR,
                      "caller": sha256(Path(__file__).read_bytes()).hexdigest(),
                      "data": {k:sha256(v).hexdigest() for k, v in records.items()},
                      "changedReviewRefused": True, "inherited": 0, "executableInputs": 0,
                      "executedCandidates": 0, "runtimeApproval": False}, indent=2))
