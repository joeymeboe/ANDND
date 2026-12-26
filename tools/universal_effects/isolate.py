"""Author the #74 data-only stage once, or check its handoff without accepting it."""
import json
import os
import sys
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / "evidence/production/universal-effects/r1"
OUT = BASE / "1.7"
STAGE = ROOT / "private/universal-effects-r1/stage"
REVIEWS = {
    "1.4": "74d3fa69fbe11407b6f1f207f36a78f9219ef4e34f408a214e2bb7ff5898112e",
    "1.5": "8371938979ff82b5f1648837bbaa70e7b86e9fc402781ecbb39ca431ba6e43d3",
    "1.6": "944a92c0c5df607b9db30c9bd654d297cbe7b970034ae8bb69ec47cedddc84c2",
}
ROLES = {"contract.json": "terms", "examples.json": "cases"}
# Restoring lanes from the 1.7 planning snapshot, independent of live schedule status.
LANES = {"A": {"5.7", "6.1", "7.2", "7.5"}, "B": {"5.2", "6.4", "7.6"},
         "C": {"4.2", "4.4", "6.2", "6.5", "7.1", "7.3", "7.4"}, "R": {"7.7"}}


def require(ok, why):
    if not ok:
        raise ValueError(why)


def digest(data):
    return sha256(data).hexdigest()


def read(path, pin=None):
    require(path.resolve(strict=True) == path and path.is_file() and path.stat().st_nlink == 1,
            "Expected one regular, unaliased file: " + path.name)
    data = path.read_bytes()
    require(pin is None or digest(data) == pin, "Unexpected bytes: " + path.name)
    return data


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "Duplicate handoff key")
    return result


def upstream():
    reviews = {k: json.loads(read(BASE / k / "review.json", v)) for k, v in REVIEWS.items()}
    require(all(r["task"] == k and r["accepted"] is True for k, r in reviews.items()),
            "Unaccepted input")
    pins = reviews["1.5"]["pins"]
    for name, pin in [("review.json", REVIEWS["1.4"]), ("owners.json", reviews["1.4"]["sha256"])]:
        require(pins[str((BASE / "1.4" / name).relative_to(ROOT))] == pin, "Boundary mismatch")
    owners = json.loads(read(BASE / "1.4/owners.json", reviews["1.4"]["sha256"]))
    routes = json.loads(read(BASE / "1.1/routes.json", owners["graph"]["routes"]))
    require(owners["default"] == "isolate" and not owners["implicitImports"]
            and not owners["inheritedImports"], "Open boundary")
    allowed = reviews["1.6"]["pins"]
    require(allowed.keys() == ROLES.keys() and len(set(allowed.values())) == 2, "Unexpected terms")
    for table in ("source", "effective"):
        require(not set(allowed.values()).intersection(x["sha256"] for x in owners[table].values()),
                "Excluded bytes")
    # Treat the two files as opaque bytes, including their whitespace and trailing newlines.
    data = {k: read(BASE / "1.6" / k, allowed[k]) for k in ROLES}
    files = {k: {"role": role, "sha256": allowed[k], "imports": []} for k, role in ROLES.items()}
    proposal = {"version": 1, "boundary": REVIEWS["1.4"], "entries": list(ROLES), "files": files}
    return data, proposal, owners, routes["journeys"]


def check_register(owners, journeys):
    raw = read(OUT / "breakage.json")
    register = json.loads(raw, object_pairs_hook=unique)
    replaced = {p: x["responsibility"].split()[0] for p, x in owners["source"].items()
                if x["action"] == "replace"}
    require(register["task"] == "1.7" and register["version"] == 1
            and register["reviews"] == REVIEWS, "Wrong handoff")
    require(len(journeys) == 20 and register["journeys"].keys() == journeys.keys()
            and len(replaced) == 26 and register["replace"].keys() == replaced.keys(),
            "Inexact journey or replacement list")
    require(register["default"] == "isolate" and
            {"unknown", "isolated", "replacement", "release"} <= set(register["globalHolds"])
            and all(register["holds"][h].strip() for h in register["globalHolds"]),
            "Missing default hold")
    for group in ("journeys", "replace"):
        for key, row in register[group].items():
            require(all(isinstance(row[k], str) and row[k].strip()
                        for k in ("owner", "task", "loss", "restore", "hold"))
                    and row["task"] in LANES.get(row["owner"], ())
                    and register["holds"][row["hold"]].strip(), "Incomplete entry: " + key)
            if group == "replace":
                require(row["task"] == replaced[key], "Different task: " + key)
    print("journeys", len(journeys), "replace", len(replaced), "breakage", digest(raw))


def main():
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode
            and sys.argv[1:] in (["--stage"], ["--check"]),
            "Use python3 -I -S -B tools/universal_effects/isolate.py --stage or --check")
    data, proposal, owners, journeys = upstream()
    raw = (json.dumps(proposal, indent=2) + "\n").encode()
    create = sys.argv[1] == "--stage"
    if create:
        os.umask(0o077)
        require(BASE.resolve(strict=True) == BASE and STAGE.parent.resolve(strict=True) == STAGE.parent,
                "Aliased output root")
        OUT.mkdir(exist_ok=True)
        require(OUT.resolve(strict=True) == OUT and not os.path.lexists(OUT / "proposal.json"),
                "Unexpected proposal destination")
        STAGE.mkdir(mode=0o700)  # Never adopt, clear or amend an existing tree.
        for name, payload in data.items():
            with (STAGE / name).open("xb") as stream:
                stream.write(payload)
    require(STAGE.resolve(strict=True) == STAGE and {p.name for p in STAGE.iterdir()} == ROLES.keys(),
            "Unexpected stage membership")
    for name, payload in data.items():
        require(read(STAGE / name) == payload, "Changed stage file: " + name)
    if create:
        with (OUT / "proposal.json").open("xb") as stream:
            stream.write(raw)
    require(read(OUT / "proposal.json") == raw, "Changed proposal")
    print("files", len(data), "bytes", sum(map(len, data.values())), "proposal", digest(raw))
    if not create:
        check_register(owners, journeys)


if __name__ == "__main__":
    main()
