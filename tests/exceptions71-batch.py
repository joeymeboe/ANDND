"""Offline #71 mixed acceptance control. No replay commands from input."""
import json
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campaign.exceptions71.adapters import DATA, rows
from campaign.exceptions71.intake import digest
from campaign.exceptions71.repair import controls

FOLDER = DATA / "71/batch71"
UPSTREAM = "9d8cb3ad1071f97f95b4b760790dfb33088cd5784cb0a353f54420e5a976afc3"
CALIBRATION = "e9ee0c6461d41efbe3c727b118976a32ffd962966bc4c23c9f1319e269521da1"


def freeze(saved):
    path = FOLDER / "normalized.json"
    observations = json.loads(path.read_bytes()) if saved else rows()
    examples = controls()
    assert digest(observations) == UPSTREAM and len(observations) == 59
    assert digest([vars(c) for c in examples]) == CALIBRATION
    # Independent expected outcomes, frozen before either pass. A stale cache
    # on cell 3 after regeneration would block the exit in the second case.
    expected = {(r["source"], r["cause"], r["reason"]): ("held", r["role"])
                for r in observations}
    for case, status in zip(examples, ["verified", "held"], strict=True):
        expected[digest(vars(case)), f"corridor-{case.number}", "stale-placement"] = status, "automatic"
    assert len(expected) == 61
    return observations, examples, expected


def verify(result, expected):
    actual = {(i["source"], i["cause"], i["reason"]): (i["status"], i["role"])
              for i in result["issues"]}
    assert len(result["issues"]) == len(expected) and actual == expected
    held = {i["key"] for i in result["issues"] if i["status"] == "held"}
    assert len(held) == len(result["queue"]) == 60
    assert {p["key"] for p in result["queue"]} == held
    counts = result["counts"]
    assert counts["held"] == 60 and counts["verified"] == 1 and counts["protected"] == 1
    return counts


def main():
    from campaign.exceptions71 import run
    if not __debug__ or sys.argv[1:] not in ([], ["--saved"], ["--record"]):
        raise SystemExit("Run without optimization, optionally --saved or --record")
    observations, examples, expected = freeze("--saved" in sys.argv)
    batch = observations + examples
    with tempfile.TemporaryDirectory() as folder:
        first = run(batch, folder)
        repeat = run(batch, folder)
    a, b = verify(first, expected), verify(repeat, expected)
    assert (a["attempts"], a["reused"], b["attempts"], b["reused"]) == (2, 0, 0, 2)
    assert a["retries"] == b["retries"] == a["decisions"] == b["decisions"] == 0
    assert first["issues"] == repeat["issues"] and first["queue"] == repeat["queue"]
    for issue in first["issues"]:
        if issue["role"] == "automatic":
            good = issue["cause"] == "corridor-1"
            assert issue["preserved"] and issue["before"]["placement"] is False
            assert issue["after"] == dict(placement=True, forward=good, reverse=good)
            assert issue["outcome"] == ("candidate" if good else "rollback")
            assert ("candidate" in issue) == good
    assert digest(observations) == UPSTREAM and digest([vars(c) for c in examples]) == CALIBRATION
    if "--record" in sys.argv:
        FOLDER.mkdir(parents=True, exist_ok=True)
        for name, value in [("normalized", observations), ("first", first), ("repeat", repeat)]:
            with (FOLDER / (name + ".json")).open("x") as stream:
                json.dump(value, stream, indent=2, sort_keys=True)
    print(json.dumps(dict(first=a, repeat=b, falseClosures=0, falseRepairs=0)))


if __name__ == "__main__":
    main()
