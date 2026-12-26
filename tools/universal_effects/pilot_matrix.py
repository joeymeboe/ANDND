"""Build prewritten comparisons for the #74 pilot, without running a game.

Only reads 1.2 and 1.6 in the signed-off inventory. These rows are obligations
for future observations, not commands, grants, approvals or captured results.
"""
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import sys

BASE = Path(__file__).resolve().parents[2] / "evidence/production/universal-effects/r1"
JOIN = "c3cf09b43cdfc16042f994f606c315917e94635793615e08de6dd56f1a01120a"
OUTPUT = BASE / "solo/preparation/pilot.json"
INPUTS = ["1.2/exaltation.json", "1.2/inventory.json", "1.2/sources.json", "1.6/examples.json"]


def expect(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(name, identity):
    path = BASE / name
    expect(path.resolve(strict=True) == path and path.stat().st_nlink == 1, name)
    raw = path.read_bytes()
    expect(sha256(raw).hexdigest() == identity, "Changed reference " + name)
    return json.loads(raw)


def cases():
    pins = read("1/joined.json", JOIN)["pins"]
    prior, roster, source, examples = (read(k, pins[k]) for k in INPUTS)
    expected = prior["expected"]
    key = expected["parent"] + "/" + expected["mode"]
    quoted = {r["cost"]: i for i, r in enumerate(source["prices"])
              if r["power"] == expected["parent"] and r["mode"] == expected["mode"]}
    expect(quoted == {1: 407, 2: 408, 3: 409, 4: 410, 5: 411}, "Reconcile source price entries")
    paid = next(c for c in examples["cases"] if c["id"] == "case.paid")
    proof = dict(paid["expected"])
    expect(proof["Transaction"]["payments"][0]["amount"]["atoms"] == 1 and
           proof["Effect"]["amount"]["value"]["atoms"] == 6, "Changed fee or benefit")
    expect([x["cost"] for x in expected["visits"]] == [1, 2] and
           [x["left"] for x in expected["visits"]] == [3, 1] and
           [x["temporaryHP"] for x in expected["visits"]] == [6, 12], "Changed historical witness")
    expect({(row["audit"], row["width"]) for row in prior["traces"]} ==
           {("5.3", 320), ("5.3", 390), ("5.4", 390)}, "Earlier observation changed")
    # A prior sample is a witness of selection, never an entitlement in a new party.
    seeds = {}
    for seat, ids in prior["eligibleSamples"].items():
        profile = roster["profiles31"][ids["profile31"]]
        sample = roster["samples54"][ids["profile54"]]
        expect(sample["priorDefault"] == ids["profile31"] and profile["slot"] == sample["slot"] == seat,
               "Mismatched seat evidence")
        expect(profile["level"] == 1 and key in profile["earned"]["modes"] and
               expected["parent"] in profile["earned"]["disciplines"] and
               any(item["id"] == expected["parent"] and expected["mode"] in item["supported"]
                   for item in sample["psi"]), "Missing recorded grant")
        expect(profile["resources"]["psi"] == {"max": 4, "reset": "long-rest"}
               and profile["limits"] == 2, "Unexpected historical baseline")
        seeds[seat] = ids
    expect(set(seeds) == {"hero", "ally"}, "Both seats required")
    # These are matched, separate disposable states. Never force those states
    # into the continuous two-spend trip or infer HP after unobserved damage.
    contexts = ["house-interior", "village-exterior", "village-interior", "lawful-encounter", "house-return"]
    widths = [320, 390]
    rows, paths = [], []
    for seat, width in product(sorted(seeds), widths):
        for price, benefit in [(1, 6), (2, 12)]:
            case = f"{seat}.{width}.spend-{price}"
            rows.append({"comparison": case, "actor": seat, "recipient": seat, "width": width,
                         "sourcePrice": quoted[price], "locations": contexts, "sameInitialPool": 4,
                         "choice": price, "offer": [1, 2], "quotedBenefit": benefit,
                         "afterCancel": 4, "afterCommit": 3 if price == 1 else 2,
                         "afterExactRetry": 3 if price == 1 else 2, "commits": 1})
        paths.append({"actor": seat, "recipient": seat, "width": width,
                      "otherSeat": "ally" if seat == "hero" else "hero",
                      "checkpoints": [["created-through-earned-grant", 4], ["house-preview", 4],
                                      ["offline-pending", 4], ["resume-and-cancel", 4],
                                      ["house-confirm-one", 3], ["identical-retry", 3],
                                      ["blocked-crossing-refused", 3], ["exit-unfinished", 3],
                                      ["village", 3], ["interior", 3], ["in-place-combat", 3],
                                      ["combat-confirm-two", 1], ["other-seat-action", 1],
                                      ["return", 1], ["cold-resume", 1], ["reconnect", 1]],
                      "quotes": [6, 12], "acceptedPayments": [1, 2],
                      "observeSeparately": ["benefit identities, depletion, replacement decision and expiry",
                                            "other seat grants, paid actions, balances, position and witnesses",
                                            "camera, terrain, controls, frame continuity and gameplay owner identities"]})
    return {"scope": "Prewritten expectations only. No results, grant, permission or runtime inputs.",
            "join": JOIN, "pins": {k: pins[k] for k in INPUTS}, "selection": key, "historicalSeeds": seeds,
            "matched": rows, "sequential": paths,
            "binding": ["same approved source, rules, definition, authority and engine identity",
                        "legal fresh party per sample with actor, recipient, phase and location witnessed",
                        "first prior observation was in the Village inn, not a previous House proof",
                        "specific action and benefit must be ready and cost-eligible in each comparison",
                        "do not assume a post-damage balance, an unseen grant or a crossing route"],
            "unchangedOnRefusal": ["game revision", "balances", "position", "benefits", "draws", "queue"],
            "refuse": ["wrong issuer", "no earned grant", "different target on confirm", "ineligible subject",
                       "changed state head", "tier cap exceeded despite larger pool", "insufficient current pool",
                       "altered payload with committed command ID", "locked crossing"],
            "humanReview": ["source wording and eligibility, including non-self distance",
                            "choice of existing or new temporary protection before a weaker replacement",
                            "both phone widths in the actual game, existing campaign and independent owner checks"]}


def main():
    expect(sys.argv[1:] in ([], ["--write"]), "Optional --write only")
    packet = cases()
    data = (json.dumps(packet, sort_keys=True, indent=2) + "\n").encode()
    expect(OUTPUT.resolve() == OUTPUT and (not OUTPUT.exists() or OUTPUT.stat().st_nlink == 1), "Unsafe output")
    if sys.argv[1:]:
        OUTPUT.write_bytes(data)
    expect(OUTPUT.read_bytes() == data, "Pilot expectations differ")
    print(sum(len(x["locations"]) for x in packet["matched"]), len(packet["sequential"]),
          len(packet["refuse"]), sha256(data).hexdigest())


if __name__ == "__main__":
    main()
