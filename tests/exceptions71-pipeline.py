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
    previous.write_bytes(b"stale")
    with patch.object(coverage,"SOURCE",folder):
        result = run([Coverage()],ledger)
        candidate, = result["issues"]
        assert all(candidate["after"].values()) and candidate["status"] == "verified"
        assert previous.read_bytes() == b"stale" and candidate["preserved"]
        assert run([Coverage()],ledger)["counts"]["reused"] == 1
        with sqlite3.connect(ledger/"history.sqlite") as db:
            assert db.execute("SELECT COUNT(*) FROM decisions").fetchone()[0] == 1
            assert db.execute("SELECT COUNT(*) FROM reports").fetchone()[0] == 6
            artifact, = db.execute("SELECT report FROM artifacts").fetchone()
            assert digest(artifact) == coverage.GOLD
            assert json.loads(artifact)["regressions"][0]["code"] == "stranded"
        (folder/"lock.json").write_bytes(b"{}")
        try:
            run([Coverage()],ledger)
        except ValueError:
            pass
        else:
            raise AssertionError("unrecognized pack accepted")
    print("70: stale report regenerated and reused, stranded retained, changed pack refused")
