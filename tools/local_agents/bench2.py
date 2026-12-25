"""Sealed follow-up to the first worker comparison. Controller only."""
import ast
from hashlib import sha256
import json
from pathlib import Path
import re

from . import bench


_ROOT = Path(__file__).resolve().parents[2] / "private/local-agents/v1/heldout-2"
SEAL = "a179398ef5046a94ef76d6e603d484829f5c4c09bd6e886ea9cb258f150e96a8"


def _read(name, expected):
    raw = (_ROOT / name).read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise ValueError("supplement pin mismatch")
    return json.loads(raw)


def _manifest():
    return _read("manifest.json", SEAL)


def ids(group):
    if group not in ("worker", "application"):
        raise ValueError("unknown comparison group")
    return list(_manifest()["cases"]) if group == "worker" else []


def packet(key):
    return _read("inputs.json", _manifest()["files"]["inputs.json"])[key]


def _signatures(value):
    yield bench._digest(bench._canonical(value))
    if isinstance(value, str) and value:
        yield bench._digest(value)
        yield bench._digest(" ".join(value.split()))
        if re.fullmatch("[0-9a-f]{64}", value):
            yield value
    if isinstance(value, dict):
        for field in ("prompt", "source", "data"):
            if field in value:
                yield from _signatures(value[field])


def verify(development=()):
    """Refuse overlap with the initial comparison and supplied development examples."""
    manifest = _manifest()
    files = {name: _read(name, digest) for name, digest in manifest["files"].items()}
    if (ids("worker") != ["T03", "T04"]
            or any(set(table) != set(ids("worker")) for table in files.values())):
        raise ValueError("unexpected supplemental roster")
    previous = [bench.packet(k) for g in ("worker", "application") for k in bench.ids(g)]
    seen = {sig for value in [*previous, *development] for sig in _signatures(value)}
    for key, pin in manifest["cases"].items():
        item = files["inputs.json"][key]
        answer = files["answers.json"][key]
        if (item["id"] != key or item["kind"] != "worker" or item["mode"] != "python"
                or bench._digest(bench._canonical(item)) != pin["input"]
                or bench._digest(bench._canonical(answer)) != pin["answer"]
                or bench._digest(item["prompt"]) != pin["prompt"]
                or len(item["prompt"].encode()) >= 2500
                or len(answer["inputs"]) != len(answer["outputs"]) or not answer["inputs"]):
            raise ValueError("invalid supplemental case")
        index = [dict(path=item["file"], name=node.name, start=node.lineno, end=node.end_lineno)
                 for node in ast.parse(item["source"]).body]
        failure = next(e for e in item["events"] if e["status"] == "failed" and e["check"] != "wrapper")
        target = [row["name"] for row in index if row["path"] == failure["file"]
                  and row["start"] <= failure["line"] <= row["end"] and row["end"] - row["start"] < 24]
        if (len(index) < 3 or index != item["index"] or target != ["solve"]
                or "Current job.py:\n" + item["source"] not in item["prompt"]):
            raise ValueError("inconsistent task, event or source index")
        for value in (item, *answer["inputs"]):
            signatures = set(_signatures(value))
            if seen & signatures:
                raise ValueError("reused comparison example")
            seen.update(signatures)
    return {"worker": 2}


def grade(key, response, evaluate=None):
    """Check controller-normalized source through the trusted isolated evaluator."""
    manifest = _manifest()
    answer = _read("answers.json", manifest["files"]["answers.json"])[key]
    packet(key)
    if evaluate is None:
        raise RuntimeError("isolated evaluator required")
    try:
        if (not isinstance(response, str)
                or len(response.encode()) > manifest["limits"]["max_response_bytes"]
                or not re.match(r"^def\s+solve\s*\(\s*data\s*\)\s*:", response.lstrip())):
            return False
        actual = evaluate(response, "solve", answer["inputs"])
        return bench._canonical(actual) == bench._canonical(answer["outputs"])
    except (ValueError, TypeError, RecursionError, OverflowError):
        return False


if __name__ == "__main__":
    print(bench._canonical(verify()))
