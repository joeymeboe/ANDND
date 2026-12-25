"""Validate the common package envelope, or rehearse The Last Ferry with no arguments.

Uses local data only. The general check does not adjudicate source text or custom data.
"""
import argparse
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
EXAMPLE = HERE / "example"
ID = re.compile(r"[a-z][a-z0-9_.-]*")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"Duplicate JSON key {key}")
        result[key] = value
    return result


def invalid_number(value):
    raise ValueError(f"Non-JSON number {value}")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys,
                      parse_constant=invalid_number)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def words(obj, fields):
    for key in fields.split():
        require(text(obj.get(key)), f"{obj.get('id', 'package')} needs {key}")


def links(obj, key, index, required=False):
    values = obj.get(key)
    name = obj["id"]
    require(isinstance(values, list) and (values or not required), f"{name} needs {key}")
    for ref in values:
        require(text(ref) and ref in index, f"{name} broken {key} link {ref}")
    require(len(set(values)) == len(values), f"{name} repeated {key} link")
    return values


def validate(p):
    require(isinstance(p, dict) and type(p.get("format")) is int and p["format"] == 1,
            "Expected format 1")
    words(p, "campaign revision")
    require(ID.fullmatch(p["campaign"]), "Invalid campaign ID")
    scope = p.get("scope")
    require(isinstance(scope, list) and scope and all(map(text, scope)), "Specify scope")
    ids = set()
    indices = {}
    for group in ("sources", "units", "records", "issues"):
        seq = p.get(group)
        require(isinstance(seq, list) and (seq or group == "issues"), f"Missing or empty {group}")
        indices[group] = {}
        for entry in seq:
            require(isinstance(entry, dict), f"Invalid object in {group}")
            key = entry.get("id")
            require(text(key) and ID.fullmatch(key), f"Invalid ID in {group}")
            require(key not in ids, f"Duplicate ID {key}")
            ids.add(key)
            indices[group][key] = entry

    sources, units, records, issues = indices.values()
    for key, source in sources.items():
        words(source, "locator fingerprint")
        require(re.fullmatch("[a-f0-9]{64}", source["fingerprint"]), f"{key} invalid digest")
        require(source.get("layer") in ("base", "supplement", "notes", "save"), f"{key} invalid layer")
        require(type(source.get("enabled")) is bool, f"{key} invalid enabled flag")
        require(source["layer"] != "save" or not source["enabled"], f"{key} save is active evidence")
    require(any(s["enabled"] and s["layer"] == "base" for s in sources.values()), "No active base")
    for key, unit in units.items():
        words(unit, "source locator reason")
        require(unit["source"] in sources, f"{key} broken source link")
        require(unit.get("status") in ("reviewed", "excluded"), f"{key} unfinished unit")
        require(unit["status"] == "excluded" or sources[unit["source"]]["enabled"],
                f"{key} disabled evidence")
    require({u["source"] for u in units.values()} == set(sources), "Source without units")
    require(any(u["status"] == "reviewed" and sources[u["source"]]["layer"] == "base"
                for u in units.values()), "No reviewed base unit")
    for key, record in records.items():
        words(record, "kind basis access")
        require(record["access"] == "gm", f"{key} raw access must be gm")
        require(record["basis"] in ("explicit", "inferred", "generated"), f"{key} invalid basis")
        if record["basis"] != "explicit":
            words(record, "rationale")
        evidence = links(record, "evidence", units, record["basis"] != "generated")
        require(all(units[x]["status"] == "reviewed" for x in evidence), f"{key} excluded evidence")
        require(isinstance(record.get("data"), dict) and record["data"], f"{key} needs data")
        refs = links(record, "refs", records)
        require(key not in refs, f"{key} self reference")
    for key, issue in issues.items():
        words(issue, "reason")
        require(issue.get("severity") in ("review", "blocker"), f"{key} invalid severity")
        require(issue.get("disposition") in ("limited", "excluded", "resolved"), f"{key} open issue")
        require(issue["severity"] != "blocker" or issue["disposition"] == "resolved",
                f"{key} unresolved blocker")
        links(issue, "targets", ids - set(issues), True)
    return indices


def inspect_ferry(p):
    # Independent source inventory and expected claims. These checks do not generalize.
    idx = validate(p)
    sources, units, records, _ = idx.values()
    raw = (EXAMPLE / "source.md").read_bytes()
    parts = raw.split(b"\n---\n")
    require(len(parts) == 3, "Expected title, book and variant")
    require(set(sources) == {"book", "long"}, "Source inventory mismatch")
    for source, blob in zip(("book", "long"), parts[1:]):
        require(hashlib.sha256(raw).hexdigest() == sources[source]["containerFingerprint"],
                f"{source} changed container")
        require(hashlib.sha256(blob).hexdigest() == sources[source]["fingerprint"],
                f"{source} changed source")
    require(sources["book"]["enabled"] and not sources["long"]["enabled"], "Unresolved variant")
    expected = {"u.open": "Page 1 · Opening", "u.plan": "Page 2 · Tower plan",
                "u.end": "Page 3 · Keeper’s instructions", "u.alt": "Optional supplement · Long tide"}
    require(set(units) == set(expected), "Source unit inventory mismatch")
    for key, label in expected.items():
        active = key != "u.alt"
        require(units[key]["locator"] == label and units[key]["source"] == ("book" if active else "long")
                and units[key]["status"] == ("reviewed" if active else "excluded")
                and ("## " + label).encode() in parts[1 if active else 2], f"{key} locator or scope")
    data = {key: row["data"] for key, row in records.items()}

    def strings(v):
        if isinstance(v, str):
            yield v
        elif isinstance(v, (list, dict)):
            for child in v.values() if isinstance(v, dict) else v:
                yield from strings(child)

    for key, row in records.items():
        require(row["kind"] == key.split(".")[0], f"{key} mismatched kind")
        used = {v for v in strings(row["data"]) if re.fullmatch(r"[a-z]+\.[a-z]+", v)}
        require(set(row["refs"]) == used, f"{key} inconsistent refs")
    require(len(records) == 14 and all(r["basis"] == "explicit" for r in records.values()),
            "Base record coverage")
    require(set(data["overview.crossing"]["outcomes"]) == set(data["quest.ferry"]["outcomes"])
            == {"arrived", "diverted"}, "Missing ending")
    require(data["npc.tess"]["aliases"] == ["Reed"] and data["npc.tess"]["goal"] == "quest.ferry"
            and "u.end" in records["npc.tess"]["evidence"], "Unresolved alias")
    require(data["relation.member"] == {"subject":"npc.tess", "predicate":"member_of",
                                       "target":"faction.guild"}, "Reversed membership")
    require(records["fact.signal"]["evidence"] == ["u.end"], "Wrong signal citation")
    plan, way = data["map.tower"], data["route.ladder"]
    require(plan["keys"] == {"A":"place.pier", "B":"place.loft"} and
            data["place.loft"]["above"] == "place.pier", "Map keys or floor order")
    require([way["from"], way["to"]] == [plan["keys"]["A"], plan["keys"]["B"]]
            and way["twoWay"] and not way["sight"], "Ladder or sight")
    require(plan["scale"] is None and plan["height"] is None and way["distance"] is None,
            "Unsupported dimensions")


def fault_tests(original):
    # Each isolated fault must fail for the expected reason.
    def missing_map(p):
        p["units"] = [u for u in p["units"] if u["id"] != "u.plan"]
        for row in p["records"]:
            if "u.plan" in row["evidence"]:
                row["evidence"] = [x for x in row["evidence"] if x != "u.plan"] or ["u.open"]

    def edit(key, **changes):
        return lambda p: next(r for r in p["records"] if r["id"] == key).update(changes)

    def alter(key, **changes):
        return lambda p: next(r for r in p["records"] if r["id"] == key)["data"].update(changes)

    faults = [
        ("Missing or empty sources", lambda p: p.pop("sources")),
        ("Duplicate ID", lambda p: p["records"].append(p["records"][0])),
        ("changed source", lambda p: p["sources"][0].update(fingerprint="0"*64)),
        ("Unresolved variant", lambda p: p["sources"][1].update(enabled=True)),
        ("unfinished unit", lambda p: p["units"][1].update(status="blocked")),
        ("Source unit inventory mismatch", missing_map),
        ("broken refs link", edit("route.ladder", refs=["place.missing"])),
        ("inconsistent refs", alter("route.ladder", to="place.missing")),
        ("needs evidence", edit("fact.signal", evidence=[])),
        ("excluded evidence", edit("fact.signal", evidence=["u.alt"])),
        ("needs rationale", edit("npc.tess", basis="generated")),
        ("raw access", edit("fact.signal", access="public")),
        ("Unresolved alias", alter("npc.tess", aliases=[])),
        ("Reversed membership", alter("relation.member", subject="faction.guild", target="npc.tess")),
        ("Missing ending", alter("quest.ferry", outcomes=["arrived"])),
        ("Ladder or sight", alter("route.ladder", twoWay=False)),
        ("Unsupported dimensions", alter("map.tower", height=20)),
        ("unresolved blocker", lambda p: p["issues"][0].update(severity="blocker")),
    ]
    for reason, mutate in faults:
        copy = deepcopy(original)
        mutate(copy)
        try:
            inspect_ferry(copy)
        except ValueError as exc:
            require(reason in str(exc), f"Wanted {reason}, got {exc}")
        else:
            raise AssertionError(f"Missed fault {reason}")
    return len(faults)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", nargs="?", type=Path, help="Check common envelope only")
    args = parser.parse_args()
    if args.package:
        idx = validate(load(args.package))
        print("PASS common structure only.", len(idx["records"]), "records. Manual review still required.")
        return
    sys.dont_write_bytecode = True
    from example.rehearse import run
    package = load(EXAMPLE / "package.json")
    inspect_ferry(package)
    print("PASS Last Ferry source inventory, digests, refs, alias, outcomes, map and membership")
    count = fault_tests(package)
    print(f"PASS {count} faulty copies rejected for the expected reasons")
    for result in run(package):
        print("PASS", result)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, AssertionError, KeyError, TypeError) as error:
        sys.exit(f"FAIL {error}")
