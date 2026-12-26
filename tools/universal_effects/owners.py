"""#74.1.4. Classify the frozen inputs. No inferred execution authority.

The development boundary is *inside* the shared session, around the pure
resolver. Callers and surrounding services do not become dependencies of that
resolver. Output artifacts are distinct from source files with the same name.
"""
from collections import Counter, defaultdict
from hashlib import sha256
import json

from assembly_inputs import MANIFEST
from retired import ROOT, inventory, pinned


EVIDENCE = ROOT / "evidence/production/universal-effects/r1"
GRAPH = {
    "routes": "4d888710c70c0766421a0f36bb9e220d19cb7bc10e745a11276203cc2f4249fc",
    "review": "511113f296ed01b576688a4574c76e24310a3a15787b3f46341ac470656b7d69",
    "inputs": "bb79e9e0d51a0b05275d60b327da28becda4ec698e481e4e21e2dd6d4499f589",
    "edges": "7e9a0ac4ffd2d5db348b2fc5f1667c20adcf07144468092fa8495b8543ddfbe8",
}
ASSEMBLY = "b7cd2b5e3fa61385c0c6f6d8cc12cea13ad4ec1bd70716de355d267b3ddca660"

# Replacement scope is just the indicated responsibility. Never supersede a
# spatial, inventory or persistence owner by copying it into the new engine.
REPLACE = {
    "6.1 session dispatch": ("campaign/dm-house43.cjs", "campaign/session-powers43.cjs",
                             "campaign/dm-house-rooms43.cjs", "campaign/shared-world/components.cjs"),
    "6.5 encounter dispatch": ("campaign/dm-house-board43.cjs", "campaign/dm-house-incidents43.cjs",
                               "campaign/dm-house-battle43.cjs", "campaign/encounter-turns.cjs",
                               "campaign/unified-combat.cjs"),
    "7.1 version and replay selection": ("campaign/dm-house-crossings43.cjs",
                                         "campaign/offline/sync/engine.cjs"),
    "7.5 gameplay generation": ("campaign/offline/runtime/reader41.json",
                                "campaign/offline/runtime/reader53.json",
                                "campaign/offline/runtime/bundle.cjs",
                                "campaign/offline/release/candidate.cjs",
                                "campaign/offline/release/stage.cjs"),
    "7.6 historical diagnostic selection": ("tools/release/desktop.cjs", "tools/release/collect.cjs"),
}


def decisions():
    documents = {k: json.loads(pinned(EVIDENCE / "1.1" / (k + ".json"), v))
                 for k, v in GRAPH.items()}
    source = documents["inputs"]
    routes, review, edges = (documents[k] for k in ("routes", "review", "edges"))
    assembly = json.loads(pinned(EVIDENCE / "coordination/assembly.json", ASSEMBLY))
    desktop = json.loads(pinned(ROOT / "private/release174/desktop/candidate.json", MANIFEST))
    if set(source) != set(edges["graph"]) or routes["snapshot"] != assembly["snapshot"]["baseline"]:
        raise ValueError("Different baseline or graph membership")
    deny = inventory()
    if deny.review(source) or deny.review(desktop["inventory"]):
        raise ValueError("Review retired input")
    replacements = {p: owner for owner, paths in REPLACE.items() for p in paths}
    replacements.update(dict.fromkeys(assembly["excludedRecipes"], "6.4 spell resolution"))
    if not replacements.keys() <= source.keys():
        raise ValueError("Missing subject of replacement")
    hazards = defaultdict(set)
    for key in ("selectors", "dynamic"):
        for item in review[key]:
            hazards[item["file"]].add(key)
    for item in routes["issues"] + routes["external"]:
        hazards[item.get("file", item.get("name"))].add(item["kind"])
    for item in routes["worker"]["unregisteredBeforeRewrites"]:
        hazards[item["from"]].add("unregistered before transformation")
    for key, names in routes["roots"].items():
        for name in names:
            hazards[name].add("entry " + key)
    locations = defaultdict(set)
    for role, case in routes["journeys"].items():
        for step in case["steps"]:
            locations[step["file"]].add(role)
    disposition = {}
    for name, digest in source.items():
        pinned(ROOT / name, digest)
        owners = edges["graph"][name]["owners"]
        if len(owners) != 1:
            hazards[name].add("overlapping owners" if owners else "no registry owner")
        tags = sorted(locations[name])
        action = "replace" if name in replacements else "isolate"
        owner = replacements.get(name) or (owners[0] if len(owners) == 1 else "1.4 boundary review")
        disposition[name] = dict(action=action, responsibility=owner, sha256=digest,
                                 surfaces=tags, review=sorted(hazards[name]))

    products = {}
    for name, digest in sorted(desktop["inventory"].items()):
        if name in assembly["excludedRecipes"]:
            kind = "excluded edit recipe"
        elif name in assembly["generated"]:
            kind = "generated binding or pack"
        elif name in assembly["otherTransforms"]:
            kind = "desktop path transform"
        elif source.get(name) == digest:
            kind = "unchanged desktop input"
        else:
            raise ValueError("Unknown provenance of " + name)
        products[name] = dict(action="isolate", producer=kind, sha256=digest)
    if not hazards.keys() <= disposition.keys():
        raise ValueError("Unassigned producer risk")
    return dict(task="1.4", version=1, graph=GRAPH, assembly=ASSEMBLY, manifest=MANIFEST,
                boundary="pure effects resolver", source=disposition, effective=products,
                inheritedImports=[], implicitImports=False, default="isolate",
                origins=Counter(row["producer"] for row in products.values()),
                actions=Counter(row["action"] for row in disposition.values()))


def encoded():
    return (json.dumps(decisions(), sort_keys=True, separators=(",", ":")) + "\n").encode()


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true")
    args = parser.parse_args()
    report = EVIDENCE / "1.4/owners.json"
    body = encoded()
    digest = sha256(body).hexdigest()
    if args.record:
        report.parent.mkdir(exist_ok=True)
        with report.open("xb") as file:
            file.write(body)
    else:
        pinned(report, digest)
    result = json.loads(body)
    print(digest, result["actions"], result["origins"])
