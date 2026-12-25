"""Read only known offline capture formats and enforce their evidence bindings."""

import json
import re
from dataclasses import dataclass
from pathlib import Path

from images import sha

DIGEST = re.compile(r"[a-f0-9]{64}\Z")
ROOM = re.compile(r"[a-z0-9][a-z0-9-]{0,95}\Z")
WIDTHS = {320, 390}


def valid_digest(value):
    return isinstance(value, str) and DIGEST.fullmatch(value) is not None


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()


class EvidenceError(ValueError):
    def __init__(self, code, path=None):
        super().__init__(code)
        self.code = code
        self.path = path


class Evidence:
    def __init__(self, root):
        self.root = root.resolve()

    def read(self, path, limit=12_000_000):
        path = Path(path)
        absolute = self.root / path
        if path.is_absolute() or ".." in path.parts or absolute.resolve() != absolute:
            raise EvidenceError("unsafe-path", path)
        try:
            with absolute.open("rb") as source:
                data = source.read(limit + 1)
        except FileNotFoundError:
            raise EvidenceError("missing-file", path) from None
        except OSError:
            raise EvidenceError("unreadable-file", path) from None
        if len(data) > limit:
            raise EvidenceError("oversized-file", path)
        return data

    def json(self, path):
        data = self.read(path)
        try:
            return json.loads(data), {"path": str(path), "sha256": sha(data)}
        except (ValueError, UnicodeError, RecursionError):
            raise EvidenceError("malformed-metadata", path) from None

    def pin(self, ref):
        if not isinstance(ref, dict) or not valid_digest(ref.get("sha256")):
            raise EvidenceError("malformed-pin")
        path = ref["path"]
        if sha(self.read(path)) != ref["sha256"]:
            raise EvidenceError("stale-capture", path)
        return {"path": path, "sha256": ref["sha256"]}


@dataclass
class Capture:
    kind: str
    images: list
    provenance: list


def image_ref(path, digest, width, view, phase, size=None):
    if not valid_digest(digest) or width not in WIDTHS or view not in {
        "initial-angle", "turned-angle", "angle-0", "angle-1",
    }:
        raise EvidenceError("malformed-image-pin", path)
    return {"path": str(path), "sha256": digest, "width": width,
            "view": view, "phase": phase, **({"bytes": size} if size is not None else {})}


def candidate(evidence, assessment_path, row):
    digest = row.get("digest")
    if not valid_digest(digest):
        raise EvidenceError("no-current-candidate")
    path = assessment_path.parent / "candidates" / (digest + ".json")
    data, pin = evidence.json(path)
    scene = data["scene"]
    if pin["sha256"] != digest or scene["room"] != row["id"] or not valid_digest(scene.get("revision")):
        raise EvidenceError("stale-candidate", path)
    return data, pin


def runtime_capture(evidence, record, pin, row):
    capture = record["capture"]
    if not re.fullmatch(r"render-[a-zA-Z0-9]{6}", capture) or Path(pin["path"]).stem != capture:
        raise EvidenceError("wrong-capture-scope", pin["path"])
    if record["digest"] != row.get("digest"):
        raise EvidenceError("stale-capture", pin["path"])
    if (record.get("version") != 1 or not valid_digest(record.get("host")) or
            record.get("returnVerified") is not True or record.get("restoreVerified") is not True or
            type(record.get("inspections")) is not int or record["inspections"] < 0 or
            record["frame"]["widths"] != [320, 390] or not valid_digest(record["render"]["script"])):
        raise EvidenceError("malformed-visit-receipt", pin["path"])
    folder = Path("private/mapmaking/v2") / capture
    image_refs = []
    frame_pin = evidence.pin({"path": str(folder / "frames.json"), "sha256": record["frame"]["sha256"]})
    provenance = [frame_pin, pin]
    if "approach" in record:
        approach = record["approach"]
        if not isinstance(approach, dict) or not valid_digest(approach.get("journey")):
            raise EvidenceError("malformed-visit-receipt", pin["path"])
        key = approach["journey"]
        provenance.append(evidence.pin({"path": "campaign/mapmaking/v2/batch/journey.cjs",
                                        "sha256": approach.get("program")}))
        provenance.append(evidence.pin({"path": f"private/mapmaking/v2/journeys/{key}.json",
                                        "sha256": key}))
    if record.get("archived"):
        # Preserve the scope of older receipts by using their independently
        # archived evidence anchor in place of the regenerated receipt.
        archive = record["archived"]
        archive_path = Path(archive["file"])
        if archive_path.parts[:3] != ("evidence", "production", "mapmaking"):
            raise EvidenceError("wrong-capture-scope", archive_path)
        provenance[1] = evidence.pin({"path": str(archive_path), "sha256": archive["sha256"]})
    files = record["render"]["files"]
    after = "after-inspection" if record["inspections"] else "after-reopen"
    views = {"entry": "initial-angle", "turn": "turned-angle"}
    for width, phase in ((320, "entry"), (390, after)):
        for name, view in views.items():
            filename = f"{name}-{width}.png"
            image_refs.append(image_ref(folder / filename, files[filename], width, view, phase))
    if len(files) != len(image_refs):
        raise EvidenceError("unexpected-image-count", pin["path"])
    return Capture("runtime-webgl", image_refs, provenance)


def author_study(evidence, path, revision, phase):
    row, pin = evidence.json(path)
    if row.get("revision") != revision:
        raise EvidenceError("stale-capture", path)
    refs = []
    for view in row["views"]:
        name = view.get("file", view.get("name"))
        match = re.fullmatch(r"(?:angle|inspection|study)-(320|390)-([01])\.png", name)
        if not match:
            raise EvidenceError("wrong-capture-scope", path)
        width, angle = match.groups()
        refs.append(image_ref(path.parent / name, view.get("sha256", view.get("sha", view.get("digest"))),
                              int(width), "angle-" + angle, phase, view.get("bytes")))
    return Capture("author-study", refs, [pin])


def appearance(evidence, path, revision, phase):
    row, pin = evidence.json(path)
    if row.get("scene") != revision:
        raise EvidenceError("stale-capture", path)
    if len(row["views"]) != 2:
        raise EvidenceError("malformed-metadata", path)
    refs = [image_ref(path.parent / f"author-{angle}.png", digest, row["width"], f"angle-{angle}", phase)
            for angle, digest in enumerate(row["views"])]
    return Capture("author-study", refs, [pin])


def room_revision(evidence, path, room_id, expected=None):
    data, pin = evidence.json(path)
    row = data["rooms"][room_id]
    revision = row["revision"]
    if not valid_digest(revision) or not valid_digest(row.get("digest")):
        raise EvidenceError("malformed-metadata", path)
    pins = [pin]
    if expected is not None:
        scene_path = path.parent / (revision + ".json")
        scene, scene_pin = evidence.json(scene_path)
        if scene_pin["sha256"] != row["digest"] or scene != expected:
            raise EvidenceError("stale-author-build", scene_path)
        pins.append(scene_pin)
    return revision, pins


def layout(evidence, path, room_id, revision, phase):
    row, pin = evidence.json(path / "captures.json")
    metrics, metapin = evidence.json(path / "metrics.json")
    widths = {}
    for metric in metrics:
        if metric.get("id") != room_id or metric.get("revision") != revision:
            raise EvidenceError("stale-capture", path / "metrics.json")
        widths[metric["width"], metric["phase"]] = metric
    refs = []
    inputs = {}
    for view in row["saved"]:
        match = re.fullmatch(r"(entry|after)-(320|390)", view["name"])
        if not match or view["angle"] not in (0, 1):
            raise EvidenceError("wrong-capture-scope", path)
        state, width_text = match.groups()
        width = int(width_text)
        if (width, state) not in widths:
            raise EvidenceError("wrong-capture-scope", path)
        input_path = path / (view["name"] + ".json")
        expected = view["input"]
        if input_path not in inputs:
            inputs[input_path] = evidence.pin({"path": str(input_path), "sha256": expected})
        if inputs[input_path]["sha256"] != expected:
            raise EvidenceError("stale-capture", input_path)
        name = f'{view["name"]}-{view["angle"]}.png'
        refs.append(image_ref(path / name, view["png"], width, f'angle-{view["angle"]}',
                              phase + "-" + state))
    return Capture("room-builder-app", refs, [pin, metapin, *inputs.values()])


def capture_options(evidence, folder, row, record, options, issues, try_capture):
    room_id = row["id"]
    revision = record["scene"]["revision"]
    root = evidence.root
    data, decision = evidence.json(folder / "decision.json")
    if data.get("id") != room_id or data.get("revision", revision) != revision:
        raise EvidenceError("stale-author-decision", folder / "decision.json")
    local, local_pins = room_revision(evidence, folder / "built/current.json", room_id, record["scene"])
    registered, _ = evidence.json(folder / "registered.json")
    if local != revision or registered != record["registered"]:
        raise EvidenceError("stale-author-build", folder / "built/current.json")

    sources = (
        ("layout/captures.json", lambda: layout(evidence, folder / "layout", room_id, revision, "current")),
        ("visual/summary.json", lambda: author_study(evidence, folder / "visual/summary.json", revision, "current")),
        ("study.json", lambda: author_study(evidence, folder / "study.json", revision, "current")),
        ("pair.png", lambda: appearance(evidence, folder / "appearance.json", revision, "current")),
    )
    for marker, build in sources:
        if not (root / folder / marker).is_file():
            continue

        def get():
            current = build()
            # The candidate pin already commits to the verified scene and
            # registration. Keep identical reviews when rechecking those bytes.
            current.provenance.extend((decision, local_pins[0]))
            return current

        current = try_capture(get, issues)
        if current:
            options.append(current)
            for baseline in baselines(evidence, folder, marker, room_id, revision, issues, try_capture):
                # Match comparable camera/viewport strata. Unlike a different
                # capture format, matching pairs can be visually compared.
                strata = {(i["width"], i["view"]) for i in current.images}
                matched = [i for i in baseline.images if (i["width"], i["view"]) in strata]
                if matched:
                    options.append(Capture(current.kind, matched + current.images,
                                           baseline.provenance + current.provenance))


def baselines(evidence, folder, marker, room_id, revision, issues, try_capture):
    root = evidence.root / folder
    if marker == "layout/captures.json":
        old = folder / "layout-before-corner"
        if (evidence.root / old / "captures.json").is_file():
            def prior_layout():
                rows, _ = evidence.json(old / "metrics.json")
                previous = {r["revision"] for r in rows if r.get("id") == room_id}
                if len(previous) != 1 or revision in previous:
                    raise EvidenceError("ambiguous-baseline", old)
                return layout(evidence, old, room_id, previous.pop(), "baseline")
            value = try_capture(prior_layout, issues)
            if value:
                yield value
        return

    patterns = {"study.json": "before-*", "pair.png": "prior-*", "visual/summary.json": "previous-*"}
    for absolute in sorted(root.glob(patterns[marker])):
        old = folder / absolute.name
        required = "appearance.json" if marker == "pair.png" else marker
        if not (absolute / required).is_file() or not (absolute / "decision.json").is_file():
            continue

        def prior_author():
            decision, pin = evidence.json(old / "decision.json")
            if decision.get("id") != room_id:
                raise EvidenceError("wrong-capture-scope", old)
            current = "current.json" if (absolute / "current.json").is_file() else "built/current.json"
            previous, build_pins = room_revision(evidence, old / current, room_id)
            if previous == revision:
                raise EvidenceError("ambiguous-baseline", old)
            reader = appearance if marker == "pair.png" else author_study
            captured = reader(evidence, old / required, previous, "baseline")
            captured.provenance.extend((pin, *build_pins))
            return captured

        value = try_capture(prior_author, issues)
        if value:
            yield value
