"""Supplement to the frozen batch. Only change temporary copies of input fixtures."""
import json
import sqlite3
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.exceptions71 import run, Coverage, Review68, resolution, coverage
from campaign.exceptions71.intake import digest

with TemporaryDirectory() as tmp:
    folder = Path(tmp)
    ledger = folder/"ledger"
    for name in ("shore.txt","sheet.json"):
        (folder/name).write_bytes((resolution.FIXTURE/name).read_bytes())
    with patch.object(resolution,"FIXTURE",folder):
        legacy = run([Review68()],ledger)
        assert legacy["issues"][0]["after"]["stale"] and not legacy["issues"][0]["after"]["emitted"]
        assert legacy["counts"]["held"] == 1 and legacy["counts"]["decisions"] == 0
        review = dict(revision="b0ac42b58d13a19b3269adf09596325f3e476918a8bb3fb66303826ea13de6c8", approve=True)
        def reviewed():
            return Review68.approved((folder/"shore.txt").read_text(),
                                     json.loads((folder/"sheet.json").read_bytes()), review, resolution.PACK)
        prior = run([reviewed()], ledger)
        assert prior["issues"][0]["after"]["stale"] and prior["counts"]["decisions"] == 0
        # Public Shore fixture only. tests/joint68x.cjs verifies the same
        # source against the unchanged approved output revision.
        review = dict(revision="63f81aae24aefe664186c3b1ebcb21e385a9ecf777b3cdc734df10a536e122bc", approve=True)
        first = run([reviewed()],ledger)
        repeat = run([reviewed()],ledger)
        assert first["counts"]["decisions"] == repeat["counts"]["carried"] == 1
        assert first["issues"] == repeat["issues"] and first["issues"][0]["after"]["accepted"]
        sheet = json.loads((folder/"sheet.json").read_bytes())
        sheet["points"]["6"] = [9,9]
        (folder/"sheet.json").write_text(json.dumps(sheet))
        held = run([reviewed()],ledger)
        assert held["counts"]["held"] == 1 and held["counts"]["carried"] == 0
        assert held["issues"][0]["after"]["stale"] and not held["issues"][0]["after"]["emitted"]
    print("68: historical approval refused, synthetic approval applied, reused, stale map refused")
    (folder/"lock").mkdir()
    for name in ("lock.json","lock/"+coverage.FAULT):
        (folder/name).write_bytes((coverage.SOURCE/name).read_bytes())
    previous = folder/"lock/coverage.json"
    # The original positive receipt still owns the historical observation.
    # tests/play-v2/contracts.py exercises fresh recovery on registered data.
    original = (coverage.SOURCE/"lock/coverage.json").read_bytes()
    assert digest(original) == coverage.GOLD
    assert json.loads(original)["regressions"][0]["code"] == "stranded"
    previous.write_bytes(b"stale")
    with patch.object(coverage,"SOURCE",folder):
        result = run([Coverage()],ledger)
        candidate, = result["issues"]
        assert candidate["status"] == "held" and candidate["reason"] == "unregistered-draft"
        assert previous.read_bytes() == b"stale" and result["counts"]["attempts"] == 0
        assert run([Coverage()],ledger) == result
        with sqlite3.connect(ledger/"history.sqlite") as db:
            assert db.execute("SELECT COUNT(*) FROM decisions").fetchone()[0] == 1
            assert db.execute("SELECT COUNT(*) FROM artifacts").fetchone()[0] == 0
        (folder/"lock.json").write_bytes(b"{}")
        try:
            run([Coverage()],ledger)
        except ValueError:
            pass
        else:
            raise AssertionError("unrecognized pack accepted")
    print("70: original stranded record retained as history, repair held, changed pack refused")
