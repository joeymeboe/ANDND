import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.exceptions71.intake import digest, group


def observation(reason="ambiguous-wall", stage="map", role="agent", **changes):
    row = dict(stage=stage, source=digest("revision"), location="cell-4", cause="door-1",
               facts=["edge-open", "mask-closed"], reason=reason, checks=["travel"],
               missing="approved-edge", role=role)
    row.update(changes)
    return row


routes = [observation(location=f"cell-{n}",checks=[f"route-{n}"]) for n in range(4)]
other = [observation("unsupported-rule","compiler","protected"),
         observation("missing-anchor","replay"),observation(cause="door-2")]
joined = list(group(routes + routes + other))
assert joined == list(group(other + routes)) and len(joined) == 4
assert sum(len(g["checks"]) for g in joined) == 7
assert all(g["status"] == "held" for g in joined)
for invalid in [dict(source=""),dict(missing=""),dict(location="../save"),dict(command="run"),
                dict(role="automatic"),dict(checks=[]),dict(facts=["private prose"])]:
    try:
        list(group([observation(**invalid)]))
    except ValueError:
        continue
    raise AssertionError("accepted malformed record")
print("intake: 4 routes -> 1 cause, 3 distinct holds, 7 invalid records refused")

from tempfile import TemporaryDirectory
from unittest.mock import patch
from dataclasses import replace
import json
import sqlite3
from campaign.exceptions71 import controls, run, repair

good,bad = controls()
with TemporaryDirectory() as tmp:
    first = run([good,bad,bad],tmp)
    candidate,rejected = sorted(first["issues"],key=lambda i:i["cause"])
    assert candidate["status"] == "verified" and candidate["candidate"] == [1]
    assert all(candidate["after"].values()) and candidate["preserved"] and candidate["diff"]
    assert rejected["status"] == "held" and rejected["outcome"] == "rollback"
    assert rejected["before"] == dict(placement=False,forward=True,reverse=True)
    assert rejected["after"] == dict(placement=True,forward=False,reverse=False)
    assert "candidate" not in rejected and rejected["preserved"]
    with patch.object(repair,"generate",side_effect=AssertionError("retried")):
        repeated = run([bad],tmp)
        assert repeated["counts"]["reused"] == 1 and not repeated["counts"]["attempts"]
    changed = run([replace(bad,width=6)],tmp)
    assert changed["counts"]["retries"] == 1 and changed["counts"]["held"] == 1
    assert changed["issues"][0]["key"] != rejected["key"]
    with sqlite3.connect(Path(tmp)/"history.sqlite") as db:
        assert db.execute("SELECT COUNT(*) FROM trials").fetchone()[0] == 3
    generate = repair.generate
    def conflict(folder):
        generate(folder)
        (folder/"source").write_text("unapproved")
    with patch.object(repair,"generate",conflict):
        assert run([replace(good,width=7)],tmp)["issues"][0]["failure"] == "scope-conflict"
    with patch.object(repair,"describe",return_value={"key":"changed"}):
        assert run([replace(good,width=8)],tmp)["issues"][0]["failure"] == "revision-conflict"
    consumer = Path(tmp)/"consumer"
    consumer.write_bytes(b"consumer revision")
    with patch.object(repair,"CONSUMERS",[*repair.CONSUMERS,consumer]):
        assert run([good],tmp)["counts"]["retries"] == 1
print("repair: verified, rollback, retry after revision, source/scope/consumer invalidation")

with TemporaryDirectory() as tmp:
    imports = [observation(stage="import",location=f"row-{n}",cause="edge-3" if n < 3 else "edge-4")
               for n in (1,2,3)]
    rows = imports + [other[0]]
    before = run(rows,tmp)
    assert before["counts"]["groups"] == 3
    case, = [p for p in before["queue"] if p["affected"] == 2]
    protected, = [p for p in before["queue"] if p["role"] == "protected"]
    assert case["facts"] == ["edge-open","mask-closed"] and case["checks"] == ["travel"]
    assert "locations" not in case and "row-2" not in json.dumps(case)
    decision = (case["pin"],"request-source")
    assert run(rows,tmp,decision)["counts"]["decisions"] == 1
    assert run(rows,tmp)["counts"]["carried"] == 1
    revised = [dict(r,source=digest("changed map")) for r in rows]
    assert run(revised,tmp)["counts"]["carried"] == 0
    assert run(rows,tmp)["counts"]["held"] == 3
    for batch,choice in [(rows,(protected["pin"],"defer")),(rows,(case["pin"],"defer")),
                         (rows,(case["pin"],"release")),(revised,decision)]:
        try:
            run(batch,tmp,choice)
        except ValueError:
            continue
        raise AssertionError("unsafe decision")
    with sqlite3.connect(Path(tmp)/"history.sqlite") as db:
        assert db.execute("SELECT COUNT(*) FROM decisions").fetchone()[0] == 1
        assert db.execute("SELECT COUNT(*) FROM reports").fetchone()[0] == 4
print("queue: adjacent imports grouped only by shared cause, protected and stale decisions refused")

from campaign.exceptions71.intake import bind_dependency
adjacent = [observation(stage="import",cause=f"row-{n}",location=f"row-{n}") for n in (1,2,3)]
linked = bind_dependency(adjacent[:2],"shared source opening") + adjacent[2:]
assert sorted(len(i["locations"]) for i in group(linked)) == [1,2]
assert "shared source opening" not in str(linked)
