"""Trusted, offline comparisons for local-agents 4.1. Never mount this on a worker.

Only packet(key)["prompt"] goes to a plain worker. The controller may select
code, event and index fields for helpers. Keep task labels and grades private.
"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re


_ROOT = Path(__file__).resolve().parents[2] / "private/local-agents/v1/heldout"
SEAL = "a24e7b9b5cda49f75c7a323dfc920b5f92406ce1635af88060ac121e58baf348"


def _canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _digest(value):
    return sha256(value.encode()).hexdigest()


def _read(name, pin):
    raw = (_ROOT / name).read_bytes()
    if sha256(raw).hexdigest() != pin:
        raise ValueError("changed comparison file: " + name)
    return json.loads(raw)


def _manifest():
    return _read("manifest.json", SEAL)


def ids(group):
    """Case order is fixed. These IDs belong to the controller."""
    if group not in ("worker", "application"):
        raise ValueError("unknown group")
    return [key for key, case in _manifest()["cases"].items()
            if (case["kind"] == "worker") == (group == "worker")]


def packet(key):
    """Fresh copy of the input, with no answers, solutions or provenance."""
    return _read("inputs.json", _manifest()["files"]["inputs.json"])[key]


def verify(development=()):
    """Validate the snapshot and refuse reuse of a development prompt, source or datum.

    Supply a sequence of development packets or strings, including raw digests.
    A subject-matter review is still required for paraphrases and near duplicates.
    """
    manifest = _manifest()
    files = {name: _read(name, pin) for name, pin in manifest["files"].items()}
    cases = manifest["cases"]
    if any(set(table) != set(cases) for table in files.values()):
        raise ValueError("case roster changed")
    counts = Counter(case["kind"] for case in cases.values())
    if counts != dict(worker=2, extract=3, room=3, edit=2, refer=2):
        raise ValueError("case mix changed")

    def signatures(value):
        yield _digest(_canonical(value))
        if isinstance(value, str) and value:
            yield _digest(value)
            yield _digest(" ".join(value.split()))
            if re.fullmatch("[0-9a-f]{64}", value):
                yield value
        if isinstance(value, dict):
            for field in ("prompt", "source", "data"):
                if value.get(field) not in (None, ""):
                    yield from signatures(value[field])

    seen = {sig for value in development for sig in signatures(value)}
    for key, pin in cases.items():
        item, answer = files["inputs.json"][key], files["answers.json"][key]
        if (item["id"] != key or item["kind"] != pin["kind"]
                or _digest(_canonical(item)) != pin["input"]
                or _digest(item["prompt"]) != pin["prompt"]
                or _digest(_canonical(answer)) != pin["answer"]):
            raise ValueError("inconsistent case pin")
        current = set(signatures(item))
        if seen & current:
            raise ValueError("reused comparison input")
        seen.update(current)
    return dict(counts)


def _unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate key")
    return result


def grade(key, response, evaluate=None):
    """Blind, exact decision. Pass only the trusted isolated evaluator for code."""
    manifest = _manifest()
    answer = _read("answers.json", manifest["files"]["answers.json"])[key]
    mode = packet(key)["mode"]
    try:
        if not isinstance(response, str) or len(response.encode()) > manifest["limits"]["response_bytes"]:
            return False
        if mode == "python":
            if not re.match(r"^def\s+solve\s*\(\s*data\s*\)\s*:", response.lstrip()):
                return False
            if evaluate is None:
                raise RuntimeError("isolated evaluator required")
            result = evaluate(response, "solve", answer["inputs"])
            target = answer["outputs"]
        else:
            result = json.loads(response, object_pairs_hook=_unique)
            target = answer
        return _canonical(result) == _canonical(target)
    except (ValueError, TypeError, RecursionError, OverflowError):
        return False


def _card(text):
    parts = text.split(" / ")[1:]
    fields = dict(part.split(": ", 1) for part in parts if ": " in part)
    duration = fields["Duration"].lower()
    match = re.search(r"(\d+) (hour|minute)", duration)
    minutes = int(match[1]) * (60 if match[2] == "hour" else 1) if match else 0
    level = next((int(s[6:]) for s in parts if s.startswith("Level ")), 0)
    return dict(level=level, classes=fields["Classes"].lower().split(", "),
                optional=fields["Optional"].lower().split(", ") if "Optional" in fields else [],
                components=fields["Components"].replace(", ", ""), minutes=minutes,
                costCp=int(fields["Cost"].split()[0]) * 100 if "Cost" in fields else None,
                concentration="concentration" in duration)


def _script(data):
    """Small deterministic rules for the supplied formats, with no answer lookup."""
    if isinstance(data, str):
        return _card(data)
    if "slots" in data:
        return dict(models=[
            next((name for role, name, w, d in data["stock"]
                  if role == kind and w <= width and d <= depth), None)
            for kind, width, depth in data["slots"]])
    if "requests" in data:
        counts = dict(markers=0, refused=0, bound=0)
        for req in data["requests"]:
            n = req.get("count", 1)
            action = req.get("action")
            if (req["kind"] not in data["stock"] or action and action not in data["actions"]
                    or req.get("removable") and action != "take"):
                counts["refused"] += n
            else:
                counts["markers"] += n
                if action:
                    counts["bound"] += n
        return counts
    if "top" in data:
        top = data["top"]
        fit, reject = [], []
        for name, w, d, z in data["proposals"]:
            supported = w <= top["width"] and d <= top["depth"] and z == top["z"]
            (fit if supported else reject).append(name)
        return dict(fit=fit, reject=reject)
    if "reverse" in data:
        missing = [k for k in ("reverse", "perimeter", "widthHere", "widthThere") if not data.get(k)]
        draw = not missing and data["widthHere"] == data["widthThere"]
        return dict(decision="draw" if draw else "refer", missing=missing,
                    width=data["widthHere"] if draw else None)
    if "mandatory" in data:
        missing = [k for k in data["mandatory"] if k not in data["present"]]
        styles = [item["id"] for item in data["style"] if not item.get("region")]
        conflicts = [k for k, v in data["map"].items() if data["text"].get(k, v) != v]
        return dict(decision="refer" if missing or styles or conflicts else "ready",
                    missing=missing, unmeasuredStyle=styles, disputed=conflicts)
    raise ValueError("unsupported data format")


def baseline(key):
    """One scripts-only proposal, or None when no patch generator is available."""
    item = packet(key)
    return _canonical(_script(item["data"])) if item["mode"] == "json" else None


if __name__ == "__main__":
    print(_canonical(verify()))
