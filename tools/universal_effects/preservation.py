"""Index preservation tests for #74 from the sealed 1.3 descriptions only.

This is a producer of test specifications. It has no input for saved bytes or
an implementation of a reader, transform, journal, sync or recovery operation.
"""
from collections import Counter, defaultdict
from graphlib import TopologicalSorter
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"
OUTPUT = BASE / "solo/preparation/preservation.json"
JOIN = "c3cf09b43cdfc16042f994f606c315917e94635793615e08de6dd56f1a01120a"

# Obligations, never a routing table. A separate owner must supply the actual evidence.
ROLES = {
    "commit-evidence": "Match both chains, seals and intermediate outcomes. Keep game and rule revisions separate.",
    "embedded-in-state": "Keep pending input, actor, phase, costs, results, positions and remaining time.",
    "durable-local": "Preserve all generations, accepted commands, queue order, conflict branches and rescue bytes.",
    "transport-evidence": "Require a contiguous acknowledged prefix with row-level proof. Never authorize gameplay.",
    "independent-copy": "Verify both revision chains and lineage before comparing the restored copy.",
    "data-only": "Keep exact dependencies. A partial or missing package cannot authorize a scene.",
    "reference-only": "Keep references attached to the correct owner. No entitlement or command authority.",
    "acceleration-only": "Reject a mismatched accelerator without invalidating authoritative progress.",
    "preserve-only": "Preserve original bytes separately. A link never promotes a detached suffix.",
    "outside-play": "Must remain outside the game journal and grant inventory.",
}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def sealed(name, identity):
    path = BASE / name
    check(path.resolve(strict=True) == path and path.stat().st_nlink == 1, name)
    raw = path.read_bytes()
    check(sha256(raw).hexdigest() == identity, "Evidence changed " + name)
    return json.loads(raw)


def unique(rows):
    result = {r["id"]: r for r in rows}
    check(len(result) == len(rows), "Ambiguous source keys")
    return result


def build():
    pins = sealed("1/joined.json", JOIN)["pins"]
    sources = {k: pins[k] for k in ("1.3/formats.json", "1.3/witnesses.json")}
    spec, evidence = (sealed(k, v) for k, v in sources.items())
    check(spec["staticOnly"] and evidence["staticOnly"] and evidence["inventory"] == sources["1.3/formats.json"]
          and evidence["snapshot"] == spec["snapshot"], "Mixed generations")
    formats = unique(spec["formats"])
    ambiguities = unique(spec["ambiguities"])
    examples = unique(evidence["examples"])
    check((len(formats), len(ambiguities), len(examples)) == (89, 30, 11), "Source population")
    reverse = defaultdict(list)
    holds = defaultdict(list)
    observed = defaultdict(list)
    for key, row in formats.items():
        for link in row["joins"]:
            check(link in formats, "Unknown format " + link)
            reverse[link].append(key)
    for key, row in ambiguities.items():
        check(row["disposition"] == "preserve-and-hold" and row["requires"], key)
        for target in row["formats"]:
            check(target in formats, "Unbound exception " + key)
            holds[target].append(key)
    for key, row in examples.items():
        check(set(row["relatedHolds"]) <= ambiguities.keys(), "Unregistered hold " + key)
        for target in row["formats"]:
            check(target in formats, "Unbound example " + key)
            observed[target].append(key)

    # Losing one row can invalidate many proofs. Trace changes toward consumers.
    involved = {}
    graph = {k: sorted(reverse[k]) for k in formats}
    for key in TopologicalSorter(graph).static_order():
        involved[key] = set(graph[key]).union(*(involved[p] for p in graph[key]))
    matrix, counts = {}, Counter()
    for key, row in formats.items():
        check(row["role"] in ROLES and row["witness"] and row["refuse"], key)
        check(set(row["required"]).isdisjoint(row["conditional"]), key)
        fields = {}
        for kind, mutation in (("required", "omit"), ("identity", "change"),
                               ("conditional", "present-and-absent"), ("joins", "mismatch")):
            values = row[kind]
            check(len(values) == len(set(values)), key + "." + kind)
            fields[mutation] = values
            counts[mutation] += len(values)
        matrix[key] = {"family": row["family"], "role": row["role"], "probes": fields,
                       "relatedHolds": sorted(holds[key]), "priorObservations": sorted(observed[key]),
                       "inspectIfChanged": sorted(involved[key])}
    # Missing schemas stay explicit. Never let an inner join drop a detached case.
    unbound = sorted(k for k, row in ambiguities.items() if not row["formats"])
    check(len(unbound) == 6, "Review changed unbound schemas")
    check(set(ambiguities) == set(unbound).union(*holds.values()), "Dropped preservation obligation")
    check(set(examples) == set().union(*observed.values()), "Lost observation")
    check(set(ROLES) == {r["role"] for r in formats.values()}, "Storage role drift")
    return {"version": 1, "scope": "Inert preparation only. No old reader, new transform, execution or acceptance.",
            "join": JOIN, "evidence": sources, "roleObligations": ROLES, "probeCounts": dict(counts),
            "formats": matrix, "unbound": unbound,
            "preserveAndHold": {k: row["requires"] for k, row in ambiguities.items()}}


def main():
    check(sys.argv[1:] in ([], ["--write"]), "Optional --write only")
    result = build()
    data = (json.dumps(result, sort_keys=True, separators=(",", ":")) + "\n").encode()
    check(OUTPUT.resolve() == OUTPUT and (not OUTPUT.exists() or OUTPUT.stat().st_nlink == 1), "Unsafe destination")
    if sys.argv[1:]:
        OUTPUT.write_bytes(data)
    check(OUTPUT.read_bytes() == data, "Preservation index differs")
    print(len(result["formats"]), result["probeCounts"], len(result["unbound"]), sha256(data).hexdigest())


if __name__ == "__main__":
    main()
