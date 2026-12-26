"""Registered reader and authoring contracts. Run from the root with python3 -I -B."""
from pathlib import Path
import json
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from campaign.exceptions71 import Coverage, run
from campaign.exceptions71.adapters import supplied
from campaign.exceptions71.coverage import reader_inputs
from campaign.exceptions71.intake import digest


def fixture(test, *args):
    # Only fixed local tests. Keep all driver output in memory.
    result = subprocess.run(["node", ROOT / test, *args], cwd=ROOT, capture_output=True, timeout=90)
    if result.returncode:
        raise AssertionError(f"offline fixture failed, inspect {test} locally")
    return result.stdout


def contracts(folder):
    reference = fixture("tests/playtesting70.cjs", "--fixture")
    data = json.loads(reference)
    assert data["pack"] == "mine" and data["budget"] == 2 and data["actions"] == 4
    assert len(data["runs"]) == 2 and data["regressions"] == []
    assert fixture("tests/engine-batch/quests.cjs").startswith(b"PASS")
    assert fixture("tests/join63r.cjs", "--contract").startswith(b"PASS")
    options = dict(revision=data["revision"], budget=2, seeds=[13, 37], parties=["standard", "reverse"],
                   expected=digest(reference))

    def measurement(**changes):
        return Coverage.registered("mine", **{**options, **changes})

    for changes in (dict(revision="0"*64),dict(budget=1),dict(seeds=[37,13]),dict(parties=["reverse","standard"])):
        try:
            measurement(current=reference,**changes).describe()
        except ValueError:
            continue
        raise AssertionError("matching bytes with a different run identity")

    for invalid in ("draft.json", b"mine", {"id": "mine"}):
        try:
            Coverage.registered(invalid, **options)
        except ValueError:
            continue
        raise AssertionError("unregistered campaign accepted")
    draft = (ROOT / "tests/fixtures/gameplay67/reed.json").read_bytes()
    historical = Coverage.measured(draft, budget=2, seeds=[13, 37], expected=digest(reference))
    held = run([historical], folder)
    assert held["counts"]["attempts"] == 0 and held["issues"][0]["reason"] == "unregistered-draft"
    assert held["counts"]["protected"] == 1
    # Crossed campaign, revision, run and budget links are not replayable.
    claimed = dict(code="stranded", seed=13, party="reverse")
    report = dict(pack="mine", revision=data["revision"], budget=2, regression=claimed)
    for bad in (report, dict(report, revision="0"*64), dict(report, budget=3), dict(report, pack="house")):
        try:
            supplied(replays70=[("mine", dict(data, regressions=[claimed]), bad)])
        except ValueError:
            continue
        raise AssertionError("foreign trace accepted")

    # Damage only a disposable copy. The ledger must reproduce and reduce
    # that exact case, save the original bytes as a candidate and stop there.
    path = folder / "damaged.json"
    point = data["runs"][1]["witness"]["checkpoints"][1]
    point["time"] += 1
    path.write_text(json.dumps(data))
    damaged = path.read_bytes()
    repair = measurement(current=damaged)
    first = run([repair, repair], folder)
    assert first["counts"]["attempts"] == first["counts"]["verified"] == 1
    issue, = first["issues"]
    assert issue["preserved"] and issue["outcome"] == "candidate" and all(issue["after"].values())
    assert issue["witnesses"] == 2 and issue["replayed"] == 0
    fault = issue["fault"]
    assert fault["code"] == "coverage-checkpoint" and fault["seed"] == 37 and fault["party"] == "reverse"
    assert len(fault["ids"]) == 1 and fault["originalLength"] == 2
    assert fault["expected"]["time"] == point["time"] - 1
    assert fault["observedTime"] == point["time"]
    assert fault["revision"] == options["revision"] and fault["pack"] == "mine" and fault["budget"] == 2
    with patch.object(Coverage, "attempt", side_effect=AssertionError("duplicate recovery")):
        repeated = run([repair], folder)
        assert repeated["issues"] == first["issues"] and repeated["counts"]["reused"] == 1
        assert run([measurement(current=reference)], folder)["counts"]["attempts"] == 0

    data["runs"][0]["witness"]["checkpoints"][0]["time"] += 1
    ambiguous = measurement(current=json.dumps(data).encode())
    wrong = measurement(revision="0"*64)
    errors = run([ambiguous, wrong, measurement(traces=[b"extra"], expected="0"*64)], folder)
    assert errors["counts"]["held"] == 3 and errors["counts"]["verified"] == 0
    assert {i["failure"] for i in errors["issues"]} == {"wrong-revision", "ambiguous-report", "check-failed"}
    failed = next(i for i in errors["issues"] if i["failure"] == "check-failed")
    assert not failed["after"]["exact-report"] and not failed["after"]["same-regression"]
    assert path.read_bytes() == damaged
    with sqlite3.connect(folder / "history.sqlite") as db:
        assert db.execute("SELECT pin,report FROM artifacts").fetchall() == [(issue["key"], reference)]
        assert db.execute("SELECT COUNT(*) FROM decisions").fetchone() == (0,)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("contract assertions required")
    try:
        reader_inputs(ROOT)
    except (OSError, ValueError):
        print("UNAVAILABLE registered reader authoring inputs missing or linked")
        raise SystemExit(77)
    with TemporaryDirectory() as temporary:
        contracts(Path(temporary))
    print("PASS two registered paths, four Mine goals, thirty legacy holds, Forge registration, isolated repair 2→1, reused once, three invalid candidates held")
