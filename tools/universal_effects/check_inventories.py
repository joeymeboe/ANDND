"""Cross-check the three opening inventories without executing referenced code."""
from collections import Counter
from hashlib import sha256
import json

from owners import EVIDENCE, GRAPH
from retired import ROOT, pinned
from verify_routes import require


def inspect():
    live = json.loads(pinned(EVIDENCE / "1.1/inputs.json", GRAPH["inputs"]))
    route = json.loads(pinned(EVIDENCE / "1.1/routes.json", GRAPH["routes"]))
    result = {"snapshot": route["snapshot"], "pins": {}}

    def load(name):
        data = (EVIDENCE / name).read_bytes()
        result["pins"][name] = sha256(data).hexdigest()
        return json.loads(data)

    def verify(paths):
        for name, digest in paths.items():
            require(name.startswith(("tools/universal_effects/", "evidence/production/",
                                     "game/", "android/", "campaign/"))
                    and not set(name.split("/")) & {"private", "..", "saves", "players", "secrets"},
                    "Unknown input " + name)
            if name.startswith(("game/", "campaign/", "android/")):
                require(live.get(name) == digest, "Unknown source " + name)
            pinned(ROOT / name, digest)

    expectations = load("1.2/pins.json")
    durable = load("1.3/pins.json")
    require(durable["snapshot"] == route["snapshot"], "Different snapshots")
    for group in (expectations, durable):
        verify({str(EVIDENCE.relative_to(ROOT) / group["task"] / name): digest
                for name, digest in group["outputs"].items()})
    verify(expectations["inputs"])
    verify(load("1.2/inputs.json")["public"])
    verify({item["path"]: item["sha256"] for item in [*durable["sources"].values(), durable["tool"]]})
    seats = load("1.2/summary.json")
    samples = load("1.2/samples.json")["grants"]
    require(Counter(row["audit54"] for row in samples.values()) == seats["audit54"]
            and len(samples) == 112, "Sample denominator")
    selections = load("1.2/creator.json")["selections"]
    require(len(selections) == 521 and Counter(status for _, status in selections)
            == seats["creator5"]["candidateSelections"], "Unaccounted selection")
    trip = load("1.2/exaltation.json")
    require({t["width"] for t in trip["traces"]} == {320, 390}, "Missing reference width")
    for trace in trip["traces"]:
        require([(step["before"], step["spend"], step["left"], step["quotedTemporaryHP"])
                 for step in trace["measured"]] == [(4, 1, 3, 6), (3, 2, 1, 12)]
                and trace["restored"] == 1, "Trip cost or preservation mismatch")
    records = load("1.3/formats.json")
    ids = {item["id"] for item in records["formats"]}
    require(len(ids) == len(records["formats"]), "Duplicate format")
    witnesses = load("1.3/witnesses.json")
    require(witnesses["inventory"] == result["pins"]["1.3/formats.json"]
            and witnesses["snapshot"] == result["snapshot"] and witnesses["staticOnly"] is True
            and witnesses["approved"] is False, "Wrong witness scope")
    require(set(witnesses["sources"]) == {"5.3", "5.3/inventory", "5.4", "5.4/inventory"},
            "Unexpected history")
    verify({"tools/universal_effects/formats_cases.py": witnesses["tool"]})
    verify({"evidence/production/architecture-audit/" + name + "/receipt.md": identity
            for name, identity in witnesses["sources"].items()})
    cases = witnesses["examples"]
    require(len({case["id"] for case in cases}) == len(cases) == 11
            and all(case["formats"] and set(case["formats"]) <= ids for case in cases),
            "Incomplete linkage to reviewed examples")
    for item in records["formats"]:
        require(item["witness"] and item["refuse"] and set(item["joins"]) <= ids,
                "Unresolved format " + item["id"])
    for item in records["ambiguities"]:
        require(item["requires"] and item["reason"] and set(item["formats"]) <= ids,
                "Unqualified ambiguity " + item["id"])
    isolated = {item["path"] for item in durable["sources"].values() if item["kind"] == "recovery-only"}
    require(isolated == set(route["roots"]["recoveryOnly"]), "Backup scope differs")
    return dict(**result, historicalSamples=seats["audit54"], historicalSelections=len(selections),
                formats=len(ids), historicalExamples=len(cases),
                unresolvedLineageOrAuthority=len(records["ambiguities"]),
                recoveryOnly=sorted(isolated), activation=False)


if __name__ == "__main__":
    print(json.dumps(inspect(), sort_keys=True, indent=2))
