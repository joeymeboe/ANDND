"""#74 5.2. Join the sealed, non-executable discovery tables. No app inputs."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path

BASE = Path(__file__).resolve().parents[2] / "evidence/production/universal-effects/r1"
JOIN = "c3cf09b43cdfc16042f994f606c315917e94635793615e08de6dd56f1a01120a"
INPUTS = ["1.1/routes", "1.4/owners", "1.2/inventory", "1.2/creator", "1.2/samples",
          "1.2/sources", "1.2/summary", "1.2/exaltation"]
# Smallest missing inputs for the original open forms. More than one can apply.
GAPS = {
    "watcher": ("world", "4.1 4.2 4.3", "Authorize the volume, exclusions and an actual qualifying crossing."),
    "beast": ("world", "4.4", "Provide an eligible animal and its permitted responses."),
    "social": ("world", "4.4", "Attest subject, communication, witnesses and legal response."),
    "entities": ("mechanism", "4.5 4.6", "Demonstrate owned creation, orders, limits and cleanup."),
    "obscurement": ("mechanism", "4.1 4.3", "Provide an area with senses, wind and expiry evidence."),
    "objects": ("world", "4.5", "Attest custody, material and a real break or contamination."),
    "terrain": ("world", "4.2 4.3", "Supply tagged travel with time, route and qualifying terrain."),
    "sleep": ("mechanism", "3.3 3.4 4.1", "Resolve the eligible pool in order, immunity and waking."),
    "laughter": ("mechanism", "3.3 3.4", "Resolve condition, repeated saves and the damage response."),
    "surge": ("decision", "3.4 3.5", "Approve trigger discretion and every possible outcome."),
    "projection": ("mechanism", "6.1 6.2", "Bind the earned selection in both seats and the shared offer surface."),
    "witness": ("mechanism", "6.3 6.4", "Confirm the owner and effect on the same candidate, then exercise the listed contexts."),
    "definition": ("decision", "5.1 5.4", "Review the referenced rule, grant route, parameters and exact cost."),
    "price": ("decision", "3.2 5.4", "Resolve the exact row's source holds before enabling its price."),
    "cap": ("decision", "3.2", "Keep above-cap modes excluded until level and source support are approved."),
}


def expect(ok, message):
    if not ok:
        raise ValueError(message)


def read(name, digest):
    path = BASE / (name + ".json")
    expect(path.resolve(strict=True) == path and path.stat().st_nlink == 1, name)
    raw = path.read_bytes()
    expect(sha256(raw).hexdigest() == digest, "changed reference " + name)
    return json.loads(raw)


def match_modes(inv, source):
    """Match the whole source and mode pair. 'focus' is not a global identity."""
    modes, prices = {}, set()
    for table in ("prices", "aboveCap"):
        for n, row in enumerate(source[table]):
            key = row["power"] + "/" + row["mode"]
            expect(row["power"] in inv["identities"], "No originating power " + key)
            mode = modes.setdefault(key, {"table": table, "rows": [], "earned": [],
                                          "supported54": [], "held54": [], "holds": []})
            expect(mode["table"] == table, "Incompatible source prices " + key)
            identity = (key, row.get("cost"))
            expect(identity not in prices, "Ambiguous source price " + key)
            prices.add(identity)
            mode["rows"].append(n)
            if row.get("holds"):
                mode["holds"].append(n)
    for i, profile in enumerate(inv["profiles31"]):
        earned = profile["earned"]
        for key in earned.get("modes", []):
            mode = modes[key]
            expect(mode["table"] == "prices", "Above-cap grant " + key)
            expect(key.split("/")[0] in earned["talents"] + earned["disciplines"], "Detached mode " + key)
            scoped = [n for n in mode["rows"] if source["prices"][n]["min"] <= profile["level"]
                      and source["prices"][n]["cost"] <= profile["limits"]]
            mode["earned"].append([i, scoped])
    for i, sample in enumerate(inv["samples54"]):
        for item in sample["psi"]:
            expect(set(item["held"]).isdisjoint(item["supported"]), "Conflicting sample")
            for status in ("held", "supported"):
                for name in item[status]:
                    modes[item["id"] + "/" + name][status + "54"].append(i)
    return modes


def build():
    pins = read("1/joined", JOIN)["pins"]
    sources = {name: pins[name + ".json"] for name in INPUTS}
    routes, owners, inv, cr, samples, src, summary, _ = (read(k, v) for k, v in sources.items())
    expect(routes["staticOnly"] and not owners["inheritedImports"], "lost isolation")
    effects, catalog = cr["effects"], inv["identities"]
    history = summary["omissions"]["openEffectForms"]
    expect(len(history) == 22 and history.keys() <= effects.keys(), "missing open forms")
    grants, spells = src["grants"], src["spells"]
    expect(len(grants) == len({g["id"] for g in grants}) == 649, "grant groups")
    for n, group in enumerate(grants):
        expect(n == group["row"] == catalog[group["id"]]["sourceGroup"], "grant identity")
    seen = Counter()
    for spell, data in spells.items():
        pairs = list(map(tuple, data["grantRoutes"]))
        expect(len(set(pairs)) == len(pairs), "duplicate route within " + spell)
        for g, r in pairs:
            expect(0 <= g < len(grants) and 0 <= r < grants[g]["routes"], spell)
            seen[g, r] += 1
    expect(len(seen) == sum(g["routes"] for g in grants) == 1678, "unmapped grant route")
    expect(set(samples["grants"]) <= catalog.keys(), "lost sample")
    rituals = {k: v["spell"] for k, v in catalog.items() if v.get("cast") == "ritual"}
    expect(len(rituals) == 15 and all(k in spells for k in rituals.values()), "ritual link")
    choices = []
    by_form = defaultdict(list)
    spell_fields = {"class-cantrips", "class-nature-cantrip", "class-prepared", "class-known", "class-book"}
    features = {"class-terrain": "natural-explorer", "class-enemy": "favored-enemy",
                "class-humanoids": "favored-enemy", "class-dragon": "dragon-ancestor",
                "class-expertise": "expertise", "class-knowledge": "blessings-of-knowledge",
                "class-nature-skill": "acolyte-of-nature"}
    expect(set(cr["packages"]) <= {k for k, _ in cr["selections"]}, "package without choice")
    for n, (key, status) in enumerate(cr["selections"]):
        cls, field, option = key.split("/")
        ids = list(cr["packages"].get(key, []))
        if field == "class-style" and option in effects and field in catalog[option].get("choiceFields", []):
            ids.append(option)
        if field in spell_fields:
            expect(option in spells, key)
            ids.append(option)
        if field in features:
            ids.append(features[field])
        # A ritual candidate needs its own grant and preparation check even when
        # the class can select the ordinary spell. Never infer that permission.
        related = [r for r, spell in rituals.items() if spell in ids and r in effects
                   and cls in effects[r]["originalOwners"]]
        gaps = set()
        for form in ids + related:
            expect(form in effects, key + " " + form)
            by_form[form].append(n)
            if form in history:
                gaps.add(history[form])
        if status.endswith("-hold"):
            expect(gaps, "unexplained omission " + key)
        class_matches = {form: [[g, r] for g, r in spells[form]["grantRoutes"]
                                if grants[g]["id"] == "class-" + cls] for form in ids if form in spells}
        choices.append({"baseClassReferences": class_matches, "row": n, "key": key, "status": status, "grant": ids or [field + "/" + option],
                        "possibleRituals": related, "needs": sorted(gaps or {"projection"}),
                        "binding": "effect" if ids else "selection field"})
    counts = Counter(x["status"] for x in choices)
    expect(counts == summary["creator5"]["candidateSelections"] and
           len({x["key"] for x in choices}) == 521 and counts["spell-hold"] + counts["terrain-hold"] == 55,
           "selection mismatch")
    expect([x["key"] for x in choices if x["status"] == "proposal-only"] ==
           summary["omissions"]["candidateOnlySelections"], "candidate delta")
    forms = {}
    for key, row in effects.items():
        expect(key == row["id"] and catalog[key]["creator"] == key, key)
        expect(row.get("gap") == history.get(key), "missing capability " + key)
        expect(key not in history or by_form[key], "open form without a grant path " + key)
        forms[key] = {"sourceKind": "choice" if by_form[key] else "class inventory",
                       "selectionRows": by_form[key], "ownerClasses": row["originalOwners"],
                      "required": row["clause"], "inactiveAutomatic": key in cr["automaticInactive"],
                      "needs": history.get(key, "witness"), "archive": row["archive"],
                      "observed": len(row["observations"]), "unwitnessed": row.get("unwitnessedClasses", [])}
    expect(seen.total() == 9081, "missing spell association")
    # Normalize variants as ordered evidence, never as a cross product of unrelated options.
    variants = {}
    for key, spell in spells.items():
        modes = spell["modes"] or {}
        expect(set(modes) <= {"parameters", "review", "structure", "facets"}, key)
        variants[key] = {"rules": [spell["source"], spell.get("page")],
                         "routes": spell["grantRoutes"], "menu": spell["menu"],
                         "ritualSelector": spell["ritual"], "modes": modes,
                         "required": sorted({t for _, tags in spell["clauses"] for t in tags}),
                         "needs": history.get(key, "definition" if "review" in modes else "witness")}
    prices = []
    modes = match_modes(inv, src)
    for section in ("prices", "aboveCap"):
        for n, row in enumerate(src[section]):
            gap = "cap" if section == "aboveCap" else "price" if row.get("holds") else "witness"
            prices.append([section, n, row["power"], row["mode"], row.get("cost"), gap])
    records = {}
    for key, row in catalog.items():
        binding = {k: row[k] for k in ("creator", "spell", "cast", "sourceGroup", "priceRows",
                                        "profiles31", "profiles54", "lineage", "choiceFields") if k in row}
        for field, target in (("profiles31", inv["profiles31"]), ("profiles54", inv["samples54"]),
                              ("priceRows", src["prices"])):
            expect(all(0 <= i < len(target) for i in binding.get(field, [])), key)
        records[key] = {"group": row["group"], "links": binding, "baseline": row["baseline"],
                        "evidence54": samples["grants"].get(key, {}).get("audit54"),
                        "needs": history.get(key, "projection" if row["group"] == "presentation" else "witness")}
    expect(len(forms) == 147 and len(records) == 2053 and len(variants) == 479 and
           len(prices) == 657, "incomplete identity table")
    return {"task": "5.2", "version": 1, "join": JOIN, "sources": sources,
            "scope": "Static obligations only. No playable credit, grants or execution permission.",
            "contexts": inv["contexts"], "seats": cr["seatScope"], "routes": sorted(routes["journeys"]),
            "unblock": GAPS, "counts": {"selection": dict(counts), "openForms": len(history),
            "historicalEffects": len(forms), "grants": len(grants), "grantRoutes": len(seen),
            "routeLinks": sum(seen.values()), "spells": len(variants), "ritualForms": len(rituals), "inventory": len(records),
            "prices": len(src["prices"]), "aboveCap": len(src["aboveCap"]), "activeProven": 0,
            "pricedModes": sum(m["table"] == "prices" for m in modes.values()),
            "earnedModes": sum(bool(m["earned"]) for m in modes.values()),
            "heldPrices": sum(len(m["holds"]) for m in modes.values())},
            "selections": choices, "forms": forms, "spells": variants, "rituals": rituals,
            "grants": grants, "priceIndex": prices, "powerModes": modes, "identities": records,
            "reservations": inv["reservations"], "unverified": inv["unsupportedInputs"],
            "drift": samples["summaryOnlyAfterActivationDrift"],
            "historicalRefusals": summary["legitimateRefusals"], "historicalLoss": summary["omissions"]["historicalConfirmed"]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    data = build()
    target = BASE / "5.2/coverage.json"
    expect(target.resolve() == target and (not target.exists() or target.stat().st_nlink == 1), "unsafe target")
    out = (json.dumps(data, sort_keys=True, separators=(",", ":")) + "\n").encode()
    if args.write:
        target.write_bytes(out)
    expect(target.read_bytes() == out, "coverage differs")
    print(json.dumps(data["counts"]), sha256(out).hexdigest())


if __name__ == "__main__":
    main()
