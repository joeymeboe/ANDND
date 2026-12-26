"""Redact prior pipeline evidence. No command or path comes from an issue."""
import json
import re
import subprocess
import tempfile
from pathlib import Path

from ..intake import digest, group

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "private/priority-pipeline"


def read(path):
    return json.loads(path.read_bytes())


def require(condition):
    if not condition:
        raise ValueError("unexpected evidence in #71 upstream batch")


def observation(stage, source, location, reason, check, missing, facts, role="agent"):
    opaque = "obs-" + digest(location)
    return dict(stage=stage, source=source, location=opaque, cause=opaque, reason=reason,
                checks=[check], missing=missing, role=role, facts=facts)


def refusals():
    with tempfile.TemporaryDirectory() as tmp:
        raw = subprocess.check_output(["node", Path(__file__).with_name("refusals.cjs").resolve()],
                                      cwd=tmp, stderr=subprocess.PIPE, timeout=20)
    catalog, compiler = json.loads(raw)
    yield observation("import", catalog, "manifest.reader", "unsupported-reader",
                      "catalog66", "reader-approval", ["manifest-rejected", "reader-restricted"], "protected")
    yield observation("compiler", compiler, "notes:2", "unknown-actor",
                      "rules67", "actor-binding", ["action-present", "actor-undefined"])


def imports():
    for state in ("accepted", "blocked", "unresolved"):
        base = DATA / "68/import68/v3" / state
        result = read(base / "result.json")
        faults = read(base / "issues.json")
        require(result["faults"] == faults and result["placement"] == read(base / "placement.json"))
        if state == "accepted":
            require(result["loadable"] is True and not faults and result["pack"] == read(base / "pack.json"))
            continue
        require(len(faults) == 1)
        yield from import_rows(result)


def import_rows(result):
    if result["loadable"] is True:
        require(not result["faults"] and bool(result["pack"]))
        return
    require(result["loadable"] is False and result["faults"])
    for fault in result["faults"]:
        require(fault["status"] == "open" and fault["revision"] == result["revision"])
        if fault["stage"] == "67" and "blocked location" in fault["reason"]:
            yield observation("compiler", fault["revision"], fault["location"], "blocked-location",
                              "import68-placement", "valid-location", ["placement-rejected", "no-loadable-pack"])
        elif fault["stage"] == "68" and fault["reason"].startswith("Which destination"):
            yield observation("import", fault["revision"], fault["location"], "ambiguous-destination",
                              "import68-links", "destination-choice", ["door-present", "destination-unconfirmed"])
        else:
            yield observation("import", fault["revision"], [fault["location"], fault["key"]],
                              "import-held", "import68", "reviewed-source", ["no-loadable-pack", "review-required"])


# Only recognized classes cross the redaction boundary.
MAP = {
    "unconfirmed door": "unconfirmed-door",
    "verify weak outline exclusion": "weak-outline",
    "rotation unknown": "rotation-unknown",
    "feet unknown": "scale-unknown",
    "height unknown": "height-unknown",
    "elevationFeet unknown": "elevation-unknown",
    "unreachable or sealed conflict": "reachability-conflict",
    "reference disagreement on floor and exclusion centers": "floor-conflict",
    "646 proposed floor cells lack independent support": "floor-unsupported",
    "no independently supported floor": "floor-unconfirmed",
    "646 uncertain squares": "cells-uncertain",
    "missing grid or floor, no partial stack promoted": "missing-grid-or-floor",
    "critical crossings unavailable": "critical-crossings-unavailable",
}


def geometry():
    issues = read(DATA / "69/geometry69/issues.json")
    require(len(issues) == len({i["key"] for i in issues}) == 54)
    yield from map_rows(issues)


def map_rows(issues):
    for issue in issues:
        require(issue["stage"] == "69" and issue["status"] == "open")
        label = re.sub(r"^s[0-9]+p[0-9]+ ", "", issue["reason"])
        reason = MAP.get(label, "geometry-held")
        location = [issue["location"], issue["key"]] if reason == "geometry-held" else issue["location"]
        yield observation("map", issue["revision"], location, reason,
                          "geometry69", "independent-map-evidence", [reason, "survey-open"])


def replay():
    """Read the already observed, frozen #70 control. No old reader is run."""
    from ..coverage import PACK, TRACE, GOLD, FAULT
    base = DATA / "70/play70"
    for name, pin in (("lock.json", PACK), ("lock/"+FAULT, TRACE), ("lock/coverage.json", GOLD)):
        require(digest((base / name).read_bytes()) == pin)
    pack = read(base / "lock.json")
    coverage = read(base / "lock/coverage.json")
    case, = (base / "lock").glob("288*.json")
    report = read(case)
    fault = report["regression"]
    require(report["revision"] == pack["revision"] == coverage["revision"])
    require(coverage["regressions"] == [fault] and fault["code"] == "stranded")
    require(case.stem == fault["faultId"] and len(fault["ids"]) == 2)
    # Keep the historical observation unchanged for the frozen study roster.
    yield observation("replay",pack["revision"],fault["faultId"],"stranded",
                      "play70-replay","intended-exit",["two-actions","stranded-reproduced"])


def replay_rows(pack, coverage, report):
    fault = report["regression"]
    require(report["revision"] == coverage["revision"])
    require(report["budget"] == coverage["budget"] and report["pack"] == coverage["pack"])
    require(fault in coverage["regressions"])
    code = fault["code"]
    require(code in ("stranded", "closed-cycle", "empty-menu", "invalid-reload"))
    if type(pack) is dict:
        require(pack["revision"] == report["revision"] and pack["id"] == report["pack"])
        yield observation("replay",pack["revision"],fault["faultId"],"unregistered-draft",
                          "static-only","registered-reader",["historical-trace"],"protected")
        return
    require(pack in ("house", "mine") and pack == report["pack"])
    require(any((r["seed"],r["party"],r["budget"]) == (fault["seed"],fault["party"],report["budget"])
                for r in coverage["runs"]))
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "case.json").write_text(json.dumps(report,allow_nan=False))
        try:
            raw = subprocess.check_output(["node", ROOT / "campaign/playtesting70/index.cjs",
                                           pack, "--replay", "case.json"],
                                          cwd=tmp, stderr=subprocess.PIPE, timeout=20)
        except subprocess.SubprocessError as exc:
            raise ValueError("registered regression did not replay") from exc
    require(json.loads(raw) == {k: fault[k] for k in ("code", "checkpoint")})
    size = "two-actions" if len(fault["ids"]) == 2 else "trace-confirmed"
    need = "restore-contract" if code == "invalid-reload" else "intended-exit"
    yield observation("replay", report["revision"], fault["faultId"], code,
                      "play70-replay", need, [size, code + "-reproduced"])


def supplied(*, imports68=(), geometry69=(), replays70=()):
    """Use decoded result objects, open issues and (pack, coverage, case) triples."""
    result = [row for item in imports68 for row in import_rows(item)]
    result.extend(map_rows(geometry69))
    for pack, coverage, report in replays70:
        result.extend(replay_rows(pack, coverage, report))
    list(group(result))  # Validate before returning any observations.
    return result


def rows():
    result = [*refusals(), *imports(), *geometry(), *replay()]
    require(len(list(group(result))) == len(result))
    return result
