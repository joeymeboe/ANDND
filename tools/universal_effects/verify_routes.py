"""Independent #74 input reconciliation. Reads inert proof data only."""
from hashlib import sha256
import json
from pathlib import Path

from assembly_inputs import SIGNED, compare
from retired import ROOT, pinned


EVIDENCE = ROOT / "evidence/production/universal-effects/r1"


def require(test, reason):
    if not test:
        raise ValueError(reason)


def measured():
    base = ROOT / "private/release174"
    signed = json.loads(pinned(base / "review/signed.json", SIGNED))
    build = json.loads(pinned(base / "review/build.json", signed["build"]))
    proof = build["proofs"]["private/release174/integration.json"]
    journey = json.loads(pinned(base / "integration.json", proof))
    for key in ("html", "worker"):
        require(journey[key] == signed[key], "Different artifact " + key)
    for key in ("verified", "movement", "zeroDelay", "restored"):
        require(journey[key] is True, "Missing journey evidence " + key)
    report = journey["proofs"]["private/release174/auto/report.json"]
    movement = json.loads(pinned(base / "auto/report.json", report))
    test = "tools/release/proofs/check.cjs"
    pinned(ROOT / test, movement["tools"][test])
    samples = movement["results"]
    require(movement["n"] == 174 and movement["movement"] is True, "Wrong profile")
    require({row["kind"] for row in samples} == {"10x1x320-free-150", "100x3x390-sticky-150"},
            "Expected both phone widths")
    for item in samples:
        require(item["firstFrame"] is True and 0 < item["gap"] < 50 and item["queue"]
                and all(0 <= delay < 50 for delay in item["queue"]), "Movement regression")
    client = base / "auto" / movement["run"] / "client.html"
    require(client.parent.parent == base / "auto", "Unexpected location")
    # Use just the size from the reviewed synthetic fixture. Never load the page.
    require(client.resolve(strict=True) == client
            and journey["proofs"][str(client.relative_to(ROOT))] == signed["html"], "Unknown client")
    return dict(source=report, integration=proof, browserMovement=samples,
                htmlSizeOnDisk=client.stat().st_size,
                held=["physical device", "peak memory", "timed cold resume", "effect-specific latency"])


def reconcile():
    folder = EVIDENCE / "1.1"
    results = {}

    def read(name):
        path = folder / name
        body = path.read_bytes()
        results[name] = sha256(body).hexdigest()
        return json.loads(body)

    graph = read("routes.json")
    edges = read("edges.json")
    inputs = read("inputs.json")
    summary = compare()
    require(summary == json.loads((EVIDENCE / "coordination/assembly.json").read_bytes()), "Stale output")
    require(graph["snapshot"] == summary["snapshot"]["baseline"], "Mismatched baseline")
    require(set(inputs) == set(edges["graph"]), "Unmatched route inputs")
    for name, digest in inputs.items():
        if not name or Path(name).is_absolute() or set(name.split("/")) & {
                "private", "players", "saves", "accounts", "secrets", "", ".", ".."}:
            raise ValueError("Unexpected route location")
        pinned(ROOT / name, digest)
    for index, edge in enumerate(edges["edges"]):
        require(index in edges["graph"][edge["from"]]["inputs"]
                and index in edges["graph"][edge["to"]]["consumers"], "Broken route edge")
    registered = json.loads(pinned(ROOT / "private/release174/desktop/candidate.json",
                                   summary["manifest"]))["inputs"]
    require(registered.items() <= inputs.items(), "Missing signed input pin")
    changes = {key for key, spec in graph["transforms"].items() if spec["kind"] == "patch-required"}
    require(changes == set(summary["excludedRecipes"]), "Mismatched producer findings")
    require(all(v["witnessed"] for v in summary["excludedRecipes"].values()), "Unconfirmed rewrite")
    require(changes <= set(graph["worker"]["reachableBeforeRewrites"]), "Missing worker edge")
    return dict(routes=results, signedInputs=len(registered), roles=sorted(graph["roots"]),
                rewrites=sorted(changes), sourceCount=len(inputs), edges=len(edges["edges"]),
                profile=measured(), authority="static reconciliation only, no admission")


if __name__ == "__main__":
    print(json.dumps(reconcile(), indent=2, sort_keys=True))
