"""Reconcile independent #74 opening decisions as inert evidence.

This command checks the receipt of the separate fixed-input stage check.
It cannot generate or run a candidate or grant review.
"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"


def require(ok, why):
    if not ok:
        raise ValueError(why)


def inspect():
    pins = {}

    def data(name, pin=None):
        path = BASE / name
        require(path.resolve(strict=True) == path and path.is_relative_to(ROOT)
                and path.is_file() and path.stat().st_nlink == 1, "Unexpected input " + name)
        raw = path.read_bytes()
        identity = sha256(raw).hexdigest()
        require(pin is None or identity == pin, "Stale evidence " + name)
        pins[name] = identity
        return json.loads(raw)

    stage = data("1.7/checked.json")
    require(stage["inherited"] == stage["executableInputs"] == stage["executedCandidates"] == 0
            and stage["changedReviewRefused"] is True and stage["runtimeApproval"] is False,
            "Unexpected admission")
    require(stage["caller"] == sha256((ROOT / "tools/universal_effects/stage.py").read_bytes()).hexdigest(),
            "Stage caller changed")
    receipt = data("1.7/review.json", stage["review"])
    safety = data("1.5/review.json", stage["inspector"])
    proposal = data("1.7/proposal.json", receipt["proposal"])
    terms = data("1.6/review.json", receipt["data"])
    decision = data("1.4/review.json", proposal["boundary"])
    for r, reviewer in [(receipt, "chat4"), (terms, "chat4"), (decision, "chat1"), (safety, "chat1")]:
        require(r["accepted"] is True and r["reviewer"] == reviewer and r.get("author") != reviewer,
                "Missing independent review " + r["task"])
    require(receipt["manifest"] == proposal and not safety["gaps"]
            and stage["data"] == terms["pins"] and len(stage["data"]) == 2, "Different inputs")
    contract = data("1.6/contract.json", terms["pins"]["contract.json"])
    examples = data("1.6/examples.json", terms["pins"]["examples.json"])
    require(contract["enums"]["Writer"] == ["session"]
            and {c["id"] for c in examples["cases"]} == {"case.paid", "case.prevent", "case.transfer"},
            "Writer or input traces changed")
    for name, pin in contract["dependencies"].items():
        data(name, pin)
    owner = data("1.4/owners.json", decision["sha256"])
    graph = data("1.1/routes.json", owner["graph"]["routes"])
    behavior = data("coordination/inventories.json")
    for name, identity in behavior["pins"].items():
        data(name, identity)
    for key in ("1.2", "1.3"):
        for name, identity in data(key + "/pins.json")["outputs"].items():
            data(key + "/" + name, identity)
    require(behavior["snapshot"] == graph["snapshot"] and not behavior["activation"]
            and set(behavior["recoveryOnly"]) == set(graph["roots"]["recoveryOnly"]), "Recovery scope")
    budgets = data("1/budgets.json")
    timings = data("coordination/routes.json")
    profile = timings["profile"]
    caps = budgets["ceilings"]
    require(timings["routes"] == {k + ".json": owner["graph"][k] for k in ("edges", "inputs", "routes")}
            and profile["htmlSizeOnDisk"] == caps["matchedHtmlBytes"]
            and [a["gap"] for a in profile["browserMovement"]] == caps["maxMovementFrameGapMsByBrowserProfile"]
            and [a["fromRelease"] for a in profile["browserMovement"]] == caps["movementTapReleaseMsByBrowserProfile"]
            and budgets["holds"], "Measurement or budget drift")
    dispositions = Counter(v["action"] for v in owner["source"].values())
    require(dispositions == owner["actions"] and not owner["inheritedImports"] and not owner["implicitImports"]
            and len(graph["journeys"]) == 20 and owner["default"] == "isolate", "Ownership and route coverage")
    register = data("1.7/breakage.json")
    expected = {name: entry["responsibility"].split()[0] for name, entry in owner["source"].items()
                if entry["action"] == "replace"}
    require({name: entry["task"] for name, entry in register["replace"].items()} == expected
            and set(register["journeys"]) == set(graph["journeys"])
            and all(pins[name + "/review.json"] == register["reviews"][name]
                    for name in ("1.4", "1.5", "1.6")), "Incomplete or stale breakage register")
    require(all(all(entry[k] for k in ("loss", "restore", "owner", "task"))
                and register["holds"][entry["hold"]]
                for section in ("journeys", "replace") for entry in register[section].values()),
            "Unassigned or unguarded restoration")
    return {"task": "1", "scope": "opening decisions only", "pins": dict(sorted(pins.items())),
            "snapshot": graph["snapshot"], "sources": dict(dispositions),
            "effectiveIsolated": len(owner["effective"]), "routeCount": len(graph["journeys"]),
            "archiveExamplesOnly": behavior["historicalSamples"], "formats": behavior["formats"],
            "holds": behavior["unresolvedLineageOrAuthority"], "data": stage["data"],
            "writers": contract["enums"]["Writer"], "performanceHeld": budgets["holds"],
            "build": False, "recovery": False, "gameplay": False}


if __name__ == "__main__":
    print(json.dumps(inspect(), indent=2))
