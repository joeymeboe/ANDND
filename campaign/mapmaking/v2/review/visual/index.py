#!/usr/bin/env python3
"""Prepare and reconcile local mapmaking visual review jobs."""

import argparse
from collections import Counter, defaultdict
import fcntl
import json
import os
from pathlib import Path
import sys
import tempfile

# The desktop runtime already ships Pillow. A system installation works too.
try:
    import PIL
except ModuleNotFoundError:
    python = Path.home() / ".cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
    if __name__ == "__main__" and python.is_file() and Path(sys.executable) != python:
        os.execv(python, [str(python), "-B", *sys.argv])
    raise

from discovery import (
    Capture, Evidence, EvidenceError, ROOM, WIDTHS, candidate, capture_options,
    json_bytes, runtime_capture, valid_digest,
)
from images import ImageProblem, read_png, sha, sheet


ROOT = Path(__file__).resolve().parents[5]
OUTPUT = Path("private/mapmaking/v2/review/visual")
ASSESSMENT = Path("private/mapmaking/v2/build/assessment.json")
ROOM_BUILDER = Path("private/room-builder/v1")
VISITS = Path("private/mapmaking/v2/review/visits")
CODES = (
    "clipping", "occlusion", "overlap", "camera", "scale", "legibility",
    "blank", "duplicate", "visual-regression", "insufficient-evidence", "other",
)
PREFLIGHT_ERRORS = (EvidenceError, KeyError, IndexError, TypeError, ValueError)


def issue(error):
    if isinstance(error, EvidenceError):
        return {"code": error.code, **({"path": str(error.path)} if error.path else {})}
    return {"code": "malformed-metadata"}


def try_capture(build, issues):
    try:
        return build()
    except PREFLIGHT_ERRORS as error:
        issues.append(issue(error))
        return None


def checked_capture(evidence, capture, assets):
    ordered = sorted(capture.images, key=lambda i: (
        not i["phase"].startswith("baseline"), i["width"], i["phase"], i["view"],
    ))
    if not 2 <= len(ordered) <= 8:
        raise EvidenceError("unexpected-image-count")
    slots = {(i["width"], i["phase"], i["view"]) for i in ordered}
    if len(slots) != len(ordered):
        raise EvidenceError("ambiguous-view-slots")
    seen = {}
    tiles = []
    for index, item in enumerate(ordered, 1):
        path = item["path"]
        if path not in assets:
            raw = evidence.read(path, 8_000_000)
            try:
                image, pixels_sha = read_png(raw)
            except ImageProblem as error:
                raise EvidenceError(str(error), path) from None
            except (OSError, SyntaxError, ValueError, RuntimeError, PIL.Image.DecompressionBombWarning,
                    PIL.Image.DecompressionBombError):
                raise EvidenceError("malformed-image", path) from None
            assets[path] = (image, sha(raw), len(raw), pixels_sha)
        image, image_sha, size, pixels_sha = assets[path]
        if image_sha != item["sha256"] or size != item.get("bytes", size):
            raise EvidenceError("stale-image", path)
        if capture.kind != "room-builder-app" and image.size != (item["width"], 276):
            raise EvidenceError("unexpected-image-dimensions", path)
        previous = seen.get(pixels_sha)
        tile = {**item, "tile": f"V{index}", "pixelSha256": pixels_sha,
                "dimensions": list(image.size)}
        if previous:
            if previous["phase"] == tile["phase"] and previous["width"] == tile["width"]:
                raise EvidenceError("duplicate-angle", path)
            tile["duplicateOf"] = previous["tile"]
        else:
            seen[pixels_sha] = tile
        tiles.append(tile)
    return Capture(capture.kind, tiles, capture.provenance)


def rank(capture):
    images = capture.images
    width_count = len({i["width"] for i in images if not i["phase"].startswith("baseline")})
    baseline = any(i["phase"].startswith("baseline") for i in images)
    return (capture.kind == "runtime-webgl", width_count, baseline,
            capture.kind == "room-builder-app", len(images))


def scan(root, assessment_path):
    evidence = Evidence(root)
    assessment, assessment_pin = evidence.json(assessment_path)
    if assessment.get("version") != 2 or not isinstance(assessment.get("rows"), list):
        raise ValueError("expected a version 2 mapmaking assessment")
    ids = [row.get("id") for row in assessment["rows"]]
    if any(not isinstance(id_, str) or not ROOM.fullmatch(id_) for id_ in ids) or len(set(ids)) != len(ids):
        raise ValueError("assessment has invalid or repeated room identity")

    roots = defaultdict(list)
    for stage in ("5.2", "5.3", "5.4"):
        directory = root / ROOM_BUILDER / stage
        for decision in sorted(directory.glob("chat[1-4]/*/decision.json")):
            if decision.parent.name in ids:
                roots[decision.parent.name].append(decision.parent.relative_to(root))
    runtime = defaultdict(list)
    rejected_receipts = []
    for path in sorted((root / VISITS).glob("render-*.json")):
        fetched = try_capture(lambda: evidence.json(path.relative_to(root)), rejected_receipts)
        if fetched:
            record, pin = fetched
            if not isinstance(record, dict) or record.get("id") not in ids:
                rejected_receipts.append({"code": "wrong-capture-scope", "path": pin["path"]})
            elif "render" in record:
                runtime[record["id"]].append((record, pin))
    assets = {}
    rows = []
    for item in assessment["rows"]:
        if item.get("authority") == "existing-release":
            continue
        id_ = item["id"]
        row = {"id": id_, "status": "missing", "candidateSha256": item.get("digest"), "issues": []}
        rows.append(row)
        issues = row["issues"]
        known = [folder for folder in roots[id_] if any((root / folder / file).exists() for file in (
            "layout/captures.json", "visual/summary.json", "visual/compare.png", "study.json", "pair.png",
        ))]
        if not known and not runtime[id_]:
            issues.append({"code": "no-capture-found"})
            continue
        record = try_capture(lambda: candidate(evidence, assessment_path, item), issues)
        if not record:
            row["status"] = "escalate"
            continue
        record, candidate_pin = record
        options = []
        for receipt, pin in runtime[id_]:
            capture = try_capture(lambda: runtime_capture(evidence, receipt, pin, item), issues)
            if capture:
                options.append(capture)
        for folder in known:
            try_capture(lambda: capture_options(evidence, folder, item, record, options, issues, try_capture), issues)
        checked = []
        for capture in options:
            result = try_capture(lambda: checked_capture(evidence, capture, assets), issues)
            if result:
                checked.append(result)
        if not checked:
            row["status"] = "escalate"
            if not issues:
                issues.append({"code": "no-verifiable-image-pins"})
            continue
        preferred = max(checked, key=rank)
        row.update({"status": "queued", "scope": {
            "version": 1, "id": id_, "kind": preferred.kind,
            "candidateSha256": item["digest"], "revision": record["scene"]["revision"],
            "images": preferred.images,
            "provenance": [candidate_pin, *preferred.provenance],
        }})
        widths = {i["width"] for i in preferred.images if not i["phase"].startswith("baseline")}
        row["unobservedWidths"] = sorted(WIDTHS - widths)
        row["scopeSha256"] = sha(json_bytes(row["scope"]))
        row["availableScopes"] = sorted(set(c.kind for c in checked))

    # An exact matching current image across rooms cannot independently
    # establish which room was captured. Ambiguity stays out of the queue.
    owners = defaultdict(set)
    for row in rows:
        for img in row.get("scope", {}).get("images", []):
            if not img["phase"].startswith("baseline"):
                owners[img["pixelSha256"]].add(row["id"])
    ambiguous = set().union(*(ids for ids in owners.values() if len(ids) > 1))
    for row in rows:
        if row["id"] in ambiguous:
            row["status"] = "escalate"
            row["issues"].append({"code": "cross-room-duplicate"})
        row["issues"] = list({json_bytes(item): item for item in row["issues"]}.values())
    return assessment_pin["sha256"], rows, assets, rejected_receipts


def atomic(root, relative, data):
    path = root / relative
    if path.resolve() != path:
        raise ValueError("output files must remain inside the review workspace")
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        try:
            stream.write(data)
            stream.close()
            os.replace(stream.name, path)
        finally:
            Path(stream.name).unlink(missing_ok=True)


def read_results(root, output):
    path = output / "results.json"
    if not (root / path).exists():
        return {}
    data, _ = Evidence(root).json(path)
    if data.get("version") != 1 or not isinstance(data.get("reviews"), dict):
        raise ValueError("invalid private review ledger")
    return data["reviews"]


def live_result(review, row):
    return isinstance(review, dict) and review.get("scopeSha256") == row["scopeSha256"]


def publish(root, output, input_sha, rows, assets, reviews, rejected_receipts):
    to_queue = []
    for row in rows:
        if row["status"] != "queued":
            continue
        review = reviews.get(row["scopeSha256"])
        if live_result(review, row):
            row.update({"status": review["status"], "review": review})
        else:
            to_queue.append(row)

    # Preserve the sole runtime pilot as a small independent job.
    priority = {"runtime-webgl": 2, "room-builder-app": 1, "author-study": 0}
    to_queue.sort(key=lambda row: (
        -priority[row["scope"]["kind"]], len(row["unobservedWidths"]),
        not any(i["phase"].startswith("baseline") for i in row["scope"]["images"]), row["id"],
    ))
    groups = []
    for row in to_queue:
        if row["scope"]["kind"] == "runtime-webgl" or not groups or len(groups[-1]) >= 4 or (
            groups[-1][0]["scope"]["kind"] == "runtime-webgl"
        ):
            groups.append([])
        groups[-1].append(row)

    queue = []
    for number, group in enumerate(groups, 1):
        manifest = {"version": 1, "issueCodes": list(CODES), "rows": []}
        for row in group:
            scope_sha = row["scopeSha256"]
            images = row["scope"]["images"]
            contact = sheet(images, {item["path"]: assets[item["path"]][0] for item in images})
            path = output / "sheets" / (scope_sha + ".png")
            atomic(root, path, contact)
            entry = {"id": row["id"], "scopeSha256": scope_sha, "scope": row["scope"],
                     "sheet": {"path": str(path), "sha256": sha(contact)},
                     "unobservedWidths": row["unobservedWidths"]}
            manifest["rows"].append(entry)
        raw = json_bytes(manifest)
        manifest_sha = sha(raw)
        archived = output / "manifests" / (manifest_sha + ".json")
        alias = output / "jobs" / f"{number:03d}" / "manifest.json"
        atomic(root, archived, raw)
        atomic(root, alias, raw)
        for row in group:
            row["jobSha256"] = manifest_sha
            row["jobManifest"] = str(archived)
        queue.append({"path": str(alias), "immutablePath": str(archived), "sha256": manifest_sha,
                      "rows": len(group)})

    count = Counter(row["status"] for row in rows)
    summary = {status: count[status] for status in ("queued", "clear", "escalate", "missing")}
    summary["jobs"] = len(queue)
    summary["rooms"] = len(rows)
    summary["rejectedReceipts"] = len(rejected_receipts)
    atomic(root, output / "queue.json", json_bytes({"version": 1, "inputSha256": input_sha, "jobs": queue}))
    atomic(root, output / "index.json", json_bytes({"version": 1, "inputSha256": input_sha,
                                                   "rows": rows, "summary": summary,
                                                   "rejectedReceipts": rejected_receipts}))
    return summary


def exact_fields(value, fields):
    return isinstance(value, dict) and set(value) == set(fields.split())


def unique_fields(fields):
    result = dict(fields)
    if len(result) != len(fields):
        raise ValueError("review result repeats JSON fields")
    return result


def read_review_file(root, output, path, current, reviews):
    with path.open("rb") as result_file:
        source = result_file.read(65_537)
    if len(source) > 65_536:
        raise ValueError("review result exceeds size limit")
    result = json.loads(source, object_pairs_hook=unique_fields)
    if not exact_fields(result, "version jobSha256 rows") or type(result["version"]) is not int or result["version"] != 1:
        raise ValueError("invalid review result envelope")
    pin = result["jobSha256"]
    if not valid_digest(pin):
        raise ValueError("invalid job manifest digest")
    manifest, actual = Evidence(root).json(output / "manifests" / (pin + ".json"))
    if pin != actual["sha256"]:
        raise ValueError("manifest bytes changed")
    for sent in manifest["rows"]:
        if not sent.get("sheet"):
            raise ValueError("manifest lacks its contact sheet")
        Evidence(root).pin(sent["sheet"])
    expected = {row["id"]: row for row in manifest["rows"]}
    submitted = result["rows"]
    if not isinstance(submitted, list) or not 1 <= len(submitted) <= len(expected):
        raise ValueError("invalid result row count")
    seen = set()
    proposed = {}
    for review in submitted:
        if not exact_fields(review, "id scopeSha256 status findings"):
            raise ValueError("invalid review result row")
        id_, scope = review["id"], review["scopeSha256"]
        if not isinstance(id_, str) or id_ in seen or id_ not in expected:
            raise ValueError("duplicate or out-of-job review row")
        seen.add(id_)
        if not valid_digest(scope) or scope != expected[id_]["scopeSha256"]:
            raise ValueError("result scope does not match the job")
        latest = current.get(id_, {})
        if latest.get("scopeSha256") != scope or latest.get("status") != "queued":
            raise ValueError("result is stale or the room has unresolved evidence")
        verdict, findings = review["status"], review["findings"]
        if verdict not in ("clear", "escalate") or not isinstance(findings, list) or len(findings) > 8:
            raise ValueError("invalid visual verdict")
        if bool(findings) != (verdict == "escalate"):
            raise ValueError("escalation requires findings and clear requires none")
        image_shas = {image["sha256"] for image in latest["scope"]["images"]}
        for finding in findings:
            if not exact_fields(finding, "code note imageSha256"):
                raise ValueError("invalid finding")
            note = finding["note"]
            image_sha = finding["imageSha256"]
            if (finding["code"] not in CODES or not isinstance(note, str) or
                    not 1 <= len(note.strip()) <= 400 or any(ord(c) < 32 for c in note) or
                    not valid_digest(image_sha) or image_sha not in image_shas):
                raise ValueError("unsupported finding, unusable note or wrong image digest")
        value = {"status": verdict, "findings": findings, "scopeSha256": scope, "jobSha256": pin}
        if scope in reviews and reviews[scope] != value:
            raise ValueError("a different review already exists for this exact scope")
        proposed[scope] = value
    return proposed


def import_reviews(root, output, path, rows, reviews):
    paths = sorted(path.glob("*.json")) if path.is_dir() else [path]
    if not paths:
        raise ValueError("review results directory contains no JSON files")
    current = {row["id"]: row for row in rows}
    merged = dict(reviews)
    for source in paths:
        try:
            merged.update(read_review_file(root, output, source, current, merged))
        except (OSError, KeyError, TypeError, ValueError) as error:
            raise ValueError(f"{source.name}: {error}") from None
    atomic(root, output / "results.json", json_bytes({"version": 1, "reviews": merged}))
    return merged


def run(root, assessment_path, output, result=None):
    root = root.resolve()
    workspace = root / output
    if output.is_absolute() or ".." in output.parts or workspace.resolve() != workspace:
        raise ValueError("invalid output workspace")
    workspace.mkdir(parents=True, mode=0o700, exist_ok=True)
    lock = workspace / ".lock"
    if lock.resolve() != lock:
        raise ValueError("invalid review lock")
    with lock.open("a") as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        input_sha, rows, assets, rejected_receipts = scan(root, assessment_path)
        reviews = read_results(root, output)
        if result is not None:
            reviews = import_reviews(root, output, result, rows, reviews)
        return publish(root, output, input_sha, rows, assets, reviews, rejected_receipts)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assessment", type=Path, default=ASSESSMENT)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("refresh")
    import_parser = sub.add_parser("import")
    import_parser.add_argument("result", type=Path, help="One result JSON file or a directory of result JSON files")
    args = parser.parse_args()
    try:
        assessment = args.assessment.relative_to(ROOT) if args.assessment.is_absolute() else args.assessment
        summary = run(ROOT, assessment, OUTPUT, getattr(args, "result", None))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"visual review: {error}\n")
    print(json.dumps(summary, sort_keys=True))


if __name__ == "__main__":
    main()
