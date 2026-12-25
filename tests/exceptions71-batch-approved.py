"""Pre-reviewed disposable two-room control. No approval synthesized at runtime."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.exceptions71 import Review68, run

source = """Room jetty: Jetty
Player: Grey waves break.
Door to tower.
Room tower: Tower
Player: The lamp is dark.
Door to jetty.
Goal: Reach the tower."""
sheet = {"id":"jetty","title":"Beacon","start":"jetty",
         "rooms":{name:{"grid":[".."],"spawn":[0,0]} for name in ("jetty","tower")},
         "points":{"3":[1,0],"6":[1,0],"7":[0,0]}}
review = {"revision":"89c679d0fa419b728eee7cbb77da07b4f85e71a1db8dde890f281c16cbaa288e",
          "approve": True}
pack = "7ed8f4153c74f41576009f3aaaaf3b41ec027201684e7809d9b402a07271d7b9"
with TemporaryDirectory() as ledger:
    prior = Review68.approved(source, sheet, review, pack)
    legacy = run([prior], ledger)
    assert legacy["issues"][0]["after"]["stale"] and not legacy["issues"][0]["after"]["emitted"]
    assert legacy["counts"]["held"] == 1 and legacy["counts"]["decisions"] == 0
    # Separate explicit synthetic fixture for the passage reader. Never refresh from its output.
    review = dict(revision="d89017172ee9f42b09847ce799139ff9263ab2ab4da9d5440591866a4ce60169", approve=True)
    prior = Review68.approved(source, sheet, review, pack)
    first = run([prior], ledger)
    assert first["counts"]["decisions"] == first["counts"]["verified"] == 1
    assert first["issues"][0]["after"]["packRevision"] == pack
    changed = Review68.approved(source.replace("Grey", "Blue"), sheet, review, pack)
    stale = run([changed], ledger)
    assert stale["issues"][0]["after"]["stale"] and not stale["issues"][0]["after"]["emitted"]
    wrong = run([Review68.approved(source, sheet, review, "0"*64)], ledger)
    for result in (stale, wrong):
        assert result["counts"]["held"] == 1
        assert result["counts"]["carried"] == result["counts"]["decisions"] == 0
    repeat = run([prior], ledger)
    assert repeat["issues"] == first["issues"] and repeat["counts"]["carried"] == 1
    try:
        Review68.approved(source, sheet, dict(review, approve=False), pack)
    except ValueError:
        pass
    else:
        raise AssertionError("missing prior approval accepted")
print("Second authoring source verified and reused. Changed text, wrong pack and absent approval refused.")
