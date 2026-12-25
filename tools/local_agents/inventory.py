"""Read-only V2 inventory. Run python3 -B -m tools.local_agents.inventory.

J01 reproduces the public v3 grouping. J02 looks for isolated *reader*
and journal replay evidence in that revision and its pinned r59 rollup.
Matching an old receipt authenticates its bytes, never the current runtime.
No ledger access, private inputs, output files or inference.
"""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re

from tools.handoffs import catalog, files

SPELLS = "evidence/production/spells/"
V3 = SPELLS + "engine-v3/"
CONTROL = "6.3/engine-control-r14/"
V1 = "evidence/production/local-agents/v1/receipt.md"
OWNER = "design/production/spells-integration.md"
PLAN = "design/production/spells.md"
# Refresh only after owner review. A changed manifest cannot certify itself.
FROZEN = {
    V3 + "SHA256SUMS": "e818b5300e5d27afacab894484bcd19d47f834ee1e49590efc0720f963d053e6",
    V1: "1398bf15db74f4069f952777489ecf5c79307b7fd51b3c476d20345feb0edbeb",
    OWNER: "d59920f234020da9c180b1c4168b279af6b7a7e5070fb9c8979c48d90cb33837",
    PLAN: "bc115167cc3c01897a3bd96fc29c31863c5c09fa795dfc7ae298e70598451906",
    "design/production/spells-handoff.md": "5a694c09ab93aca1381aebe6ca0dc87422006013bb500964612c0bd2a2c7c89d",
}
# The specialist's control-r14 entry came after r59. Keep it separate from
# the accepted rollup, even if its own two pins and all archived inputs match.
SUPPLEMENT = {
    CONTROL + "receipt.md": "d68bc72cf5ace51d781125d6c1bb779da94583d05f389aa0e3c7bf9e1bb17ded",
    CONTROL + "inputs.sha256": "c18cdaaa220651376841e03d0a0e92acae3697aba446c9e9cb0d63fe537107ea",
}
LEVELS = tuple(f"spells/6.{i}" for i in range(1, 9))
READER = ("reader and replay", "direct", False, ())


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def _read(root, name):
    """Use the handoff scanner's no-follow, regular-file-only read boundary."""
    path = Path(files._path(name))
    fd = os.open(root, files._DIR)
    try:
        with files._directory(fd, path.parent) as parent:
            result = files._read(parent, path.name)
            return result[1] if result else None
    finally:
        os.close(fd)


class Snapshot:
    def __init__(self, root):
        self.root = root
        self.sources = {}
        self.cache = {}
        self.errors = []

    def read(self, path, expected=None, *, required=True):
        if path not in self.cache:
            try:
                data = _read(self.root, path)
            except (ValueError, OSError):
                data = None
            self.cache[path] = data
            self.sources[path] = hashlib.sha256(data).hexdigest() if data is not None else None
        actual = self.sources[path]
        if actual and (expected is None or actual == expected):
            return self.cache[path]
        if required:
            self.errors.append(("stale " if actual else "missing or unsafe ") + path)
        return None

    def verify(self, pins):
        """Check references without following unverified manifests."""
        differences = []
        for path, expected in sorted(pins.items()):
            if self.read(path, expected, required=False) is None:
                differences.append(dict(path=path, expected=expected,
                                        status="stale" if self.sources[path] else "missing"))
        return differences


def _pins(data):
    pins = {}
    for line in data.decode().splitlines():
        checksum, path = line.split(None, 1)
        if (not re.fullmatch("[0-9a-f]{64}", checksum) or files._path(path) != path
                or path in pins):
            raise ValueError("unusable checksum list")
        pins[path] = checksum
    if not pins:
        raise ValueError("empty checksum list")
    return pins


def _schedule(snapshot):
    snapshot.read("ROADMAP.md")
    for path in (PLAN, OWNER, V1, "design/production/spells-handoff.md"):
        snapshot.read(path, FROZEN[path])
    try:
        index = catalog.scan(snapshot.root)
    except (OSError, ValueError):
        snapshot.errors.append("schedule scan failed")
        return {}
    rows = {row["key"]: row for row in index["units"]}
    keys = ["roadmap/1", "roadmap/39", "local-agents/2", "local-agents/root",
            "local-agents-v2/1.1", "spells/root", "spells/6", *LEVELS]
    keys.extend(need for key in LEVELS for need in rows.get(key, {}).get("needs", ()))
    result = {}
    for key in sorted(set(keys)):
        if key not in rows:
            snapshot.errors.append("missing schedule " + key)
            continue
        row = rows[key]
        # Completing this very check edits V2's status. Only its existence
        # and scope links matter here. The controller checks live authority.
        fields = ("version", "status", "reviewer", "priority", "links", "needs", "blocked")
        if key == "local-agents-v2/1.1":
            fields = ("links", "parent", "blocked")
        result[key] = {k: row[k] for k in fields if k in row}
        if row.get("blocked") or row["status"] == "blocked":
            snapshot.errors.append("blocked schedule " + key)
    return result


def _key(g):
    return g["next"], g["adapter"], g["decision"], tuple(g["blockers"])


def _index(rows, field, source, snapshot):
    result = {}
    for row in rows:
        item = row[field]
        if item in result:
            snapshot.errors.append(f"duplicate {source} ID {item}")
        result[item] = row
    return result


def _join(s, raw):
    """Regroup the catalog independently and reconcile against both exports."""
    handoff = json.loads(raw["handoff.json"])
    report = json.loads(raw["report.json"])
    access = json.loads(raw["access-v3.json"])
    if not (report["catalogSha256"] == handoff["catalogSha256"] == s.sources[V3 + "catalog.ndjson"]
            and report["evidence"]["sha256"] == access["pins"]["6/r59/coverage"]
            and report["evidence"]["revision"] == 59):
        raise ValueError("inconsistent engine revisions")
    for path, pin in report["sources"].items():
        s.read(path, pin)
    coverage = json.loads(s.read(SPELLS + "6/r59/coverage.json", report["evidence"]["sha256"]))
    roster = json.loads(s.cache["campaign/spell-build/integration/roster.json"] or b"{}")
    families = {item: name for name, members in roster.items() for item in members}
    rows = _index(map(json.loads, raw["catalog.ndjson"].splitlines()), "id", "catalog", s)
    grants = _index(access["rows"], "id", "access", s)
    prior = _index(coverage["rows"], "id", "r59", s)
    sheet = _index(csv.DictReader(io.StringIO(raw["review.csv"].decode()), strict=True), "ID", "CSV", s)
    if not (rows.keys() == prior.keys() == grants.keys() == sheet.keys()):
        s.errors.append("catalog, review, access or r59 IDs differ")
    if not (report["edition"] == coverage["edition"] == access["edition"]
            and coverage["revision"] == 59 and access["totals"] == handoff["totals"]):
        s.errors.append("edition or totals conflict")
    groups = {}
    for item, r in rows.items():
        a, old = grants[item], prior[item]
        blockers = r["world"]["unresolved"]
        decision = r["decision"]
        review = "scene rules" if blockers else ("private choices and lifecycle" if decision else "reader and replay")
        family = families.get(item, "")
        template = r.get("definition", {}).get("template", "")
        expected = [r["level"], r["book"]["name"], item, r["route"], r["adapter"], template,
                    family, str(decision).lower(), " ".join(blockers), " ".join(r["world"]["needs"]),
                    a["candidates"], a["conditional"], a["aliases"], a["held"], a["cases"], old["status"], review]
        if (list(sheet.get(item, {}).values()) != list(map(str, expected))
                or a["prior"] != old["status"] or a["cases"] != len(old["keys"])
                or not r["level"] == old["level"] == a["level"]
                or a["review"] != blockers or old["node"] != f"6.{r['level']+1}"):
            s.errors.append("conflicting row " + item)
        g = dict(next=review, adapter=r["adapter"], template=template, family=family,
                 decision=decision, blockers=blockers)
        group = groups.setdefault((*_key(g), template, family), dict(g, ids=[], cases=0))
        group["ids"].append(item)
        group["cases"] += a["cases"]
    result = sorted(groups.values(), key=lambda g: -len(g["ids"]))
    if result != handoff["groups"]:
        s.errors.append("handoff membership or categories conflict")
    if not (len(rows) == report["total"] == access["totals"]["registered"] and
            sum(bool(g["review"]) for g in grants.values()) == access["totals"]["unresolved"]):
        s.errors.append("registration or scene totals conflict")
    return result, grants, prior, coverage["pins"]


def _status(differences):
    if not differences:
        return "verified"
    return "missing" if any(d["status"] == "missing" for d in differences) else "stale"


def _reader(s, ids, prior, pins, reader_changes):
    """Report exact receipt hashes separately from input drift and proof scope."""
    evidence = {}
    results = []
    for item in ids:
        old = prior[item]
        late = item in {"barkskin", "blur", "darkvision", "see-invisibility"}
        refs = list(old["refs"])
        if late:
            refs.extend(SUPPLEMENT)
        for ref in refs:
            if ref in evidence:
                continue
            path = SPELLS + ref
            pin = SUPPLEMENT[ref] if ref in SUPPLEMENT else pins[ref]
            changes = s.verify({path: pin})
            status = _status(changes)
            if not changes and ref.endswith(".sha256"):
                manifest = _pins(s.cache[path])
                changes = s.verify(manifest)
                if ref == CONTROL + "inputs.sha256":
                    # These are snapshots of several historical readers. The
                    # archived files matching does not establish live parity.
                    prefix = SPELLS + CONTROL + "current/"
                    changes.extend(s.verify({p.removeprefix(prefix): h for p, h in manifest.items()
                                             if p.startswith(prefix)}))
            evidence[ref] = dict(sha256=pin, archive=status, inputs=_status(changes), changes=changes)
        archive = _status([dict(status=evidence[r]["archive"]) for r in refs
                           if evidence[r]["archive"] != "verified"]) if refs else "missing"
        # The only direct-group reader receipt in r59 is the isolated
        # Eternal Mountain Defense feature path. Effect-only re-execution,
        # payment and handler fixtures never substitute for journal replay.
        feature = ["8.2/r6-reader/receipt.md", "8.2/r6-reader/inputs.sha256"]
        proof = "missing"
        if item == "stoneskin" and set(feature) <= set(refs):
            proof = _status(reader_changes + [x for k in feature for x in evidence[k]["changes"]])
        exclusions = ["reader and replay " + proof] if proof != "verified" else []
        if late:
            exclusions.append("control-r14 outside r59, awaits owner reconciliation")
        results.append(dict(id=item, prior=old["status"], cases=len(old["keys"]), refs=refs,
                            archive=archive, inputs=_status([x for k in refs for x in evidence[k]["changes"]])
                            if refs else "missing", reader=proof, replay=proof,
                            scope="isolated feature" if item == "stoneskin" else "no pinned reader",
                            disputed=late, consumer="spells/" + old["node"], exclusions=exclusions))
    return results, evidence


def build(root: Path) -> dict:
    """Return a deterministic local report. No result is an assignment."""
    s = Snapshot(root)
    schedule = _schedule(s)
    data = dict(schedule=schedule, sources=s.sources, groups=[], reader=[], counts={},
                exceptions=s.errors, eligible=False, holds="Public schedule only. Check live holds and dual consent separately.")
    try:
        manifest = V3 + "SHA256SUMS"
        raw = {path: s.read(V3 + path, pin) for path, pin in
               _pins(s.read(manifest, FROZEN[manifest]) or b"").items()}
        if all(raw.values()):
            data["reader_changes"] = s.verify(_pins(raw["reader.sha256"]))
            groups, grants, prior, pins = _join(s, raw)
            by_operation = defaultdict(list)
            for group in groups:
                by_operation[_key(group)].append(group)
            family = by_operation[READER]
            if len(family) != 1 or not {"barkskin", "blur"} <= set(family[0]["ids"]):
                raise ValueError("reader group conflict")
            reader, data["evidence"] = _reader(s, family[0]["ids"], prior, pins, data["reader_changes"])
            seen = Counter(item for g in groups for item in g["ids"])
            data.update(groups=groups, reader=reader, counts=dict(
                ids=len(seen), groups=len(groups), operations=len(by_operation),
                unresolved=sum(bool(a["review"]) for a in grants.values()),
                held=sum(a["held"] for a in grants.values()),
                held_ids=sum(bool(a["held"]) for a in grants.values()),
                scene_and_held=sum(bool(a["review"] and a["held"]) for a in grants.values()),
                cases=sum(g["cases"] for g in groups), overlaps=sum(n-1 for n in seen.values()),
                reader=len(reader), reader_cases=family[0]["cases"],
                reader_status=dict(Counter(row["reader"] for row in reader)),
                replay_status=dict(Counter(row["replay"] for row in reader)),
                disputed=sum(r["disputed"] for r in reader)))
            data["held_example"] = next(dict(id=item, held=a["held"], reason=a["withheld"][0][1])
                                        for item, a in grants.items() if a["held"])
            for group in groups:
                nodes = sorted({"spells/" + prior[item]["node"] for item in group["ids"]})
                needs = {k for node in nodes for k in schedule.get(node, {}).get("needs", [])}
                missing = sorted(k for k in needs if schedule.get(k, {}).get("status") != "complete")
                group.update(consumer=nodes, scope="offline spell review only",
                             operation=digest(_key(group)), eligible=False,
                             held=sum(grants[item]["held"] for item in group["ids"]),
                             exclusions=(["source conflict"] if s.errors else []) +
                             ["unmet " + k for k in missing] + ["no live grant or dual acknowledgment checked"])
    except (ValueError, KeyError, TypeError, csv.Error, StopIteration):
        s.errors.append("incomplete or inconsistent frozen spell evidence")
    data["revision"] = digest(dict(sources=s.sources, schedule=schedule))
    for group in data["groups"]:
        group["source"] = data["revision"]
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="include the full local review inventory")
    args = parser.parse_args()
    report = build(Path(__file__).resolve().parents[2])
    summary = {k: report[k] for k in ("revision", "counts", "eligible", "exceptions", "reader_changes",
                                     "held_example") if k in report}
    print(json.dumps(report if args.json else summary, indent=2, sort_keys=True))
    raise SystemExit(int(bool(report["exceptions"])))
