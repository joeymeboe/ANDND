"""Local control-flow checks only. No app, candidate or real queue."""
from pathlib import Path
from hashlib import sha256
import runpy
import sys
import tempfile
from unittest.mock import patch

module = runpy.run_path(str(Path(__file__).with_name("overnight.py")))
run = module["main"]
g = run.__globals__
classify = runpy.run_path(str(Path(__file__).with_name("next_work.py")))["classify"]
tasks = {"1":dict(Status="complete",Needs="—"),
         "2":dict(Status="blocked",Needs="1"),
         "3.1":dict(Status="planned",Needs="2",Prepare="1",Depth="2"),
         "3":dict(Status="planned",Needs="3.1")}
def ready():
    return classify(tasks, list(tasks))

assert ready()["ready"] == ["3.1"] and ready()["developmentOnly"] == {"3.1":["2"]}
assert "3" in ready()["waiting"]
tasks["3.1"]["Status"] = "complete"
try:
    ready()
except ValueError as exc:
    assert "Completion without" in str(exc)
else:
    raise AssertionError("Early development must not authorize acceptance")
tasks["2"]["Status"] = "complete"
assert ready()["ready"] == ["3"] and not ready()["developmentOnly"]
tasks["3.1"]["Prepare"] = "3"
try:
    ready()
except ValueError as exc:
    assert "cycle" in str(exc)
else:
    raise AssertionError("Preparation cycles must fail")


def call(*args, left=72, state="idle"):
    with patch.object(sys, "argv", ["night", "--left", str(left), "--reviewer", state, *args]):
        return run()


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    probe = root / "probe.py"
    for body, problem in [(b'raise TypeError()', None), (b'a = {**b:c:1}', SyntaxError),
                          (b'pass', ValueError)]:
        probe.write_bytes(body)
        try:
            g["inspect_probe"]("wrong" if problem is ValueError else sha256(body).hexdigest(), probe)
        except (SyntaxError, ValueError) as exc:
            assert type(exc) is problem
        else:
            assert problem is None
    g.update(HOME=root, BASE=root, INBOX=root/"reviews", RESERVE=root/"RESERVE")
    report = dict(nodes=4, accepted=1, review=["4.1"], ready=["5.1"], waiting={"4.2":{}},
                  missingReviewNotes=[], holds=[], wouldUnlockAlone={"4.1":["4.2"]}, jointPrerequisites={})
    g["schedule"] = lambda: report
    (root/"proposal.json").write_text("{}")
    params = ("queue","source","4.1","--inputs","proposal.json","--outputs","review.json")
    item = call(*params)
    assert call(*params)["reused"] and not item["reused"]
    assert not call("dispatch",state="active")["dispatch"]
    assert not call("dispatch",state="unknown")["dispatch"]
    key = item["id"]
    assert call("dispatch")["send"] == key
    assert call("dispatch")["examine"] and call("status")["ready"] == ["5.1"]
    report.update(accepted=4,review=[],ready=[],waiting={})
    assert "schedule changed" in call("dispatch")["examine"][0][1]
    try:
        call("stop-check")
    except SystemExit:
        pass
    else:
        raise AssertionError("Schedule completion hid an unreviewed dispatch")
    report.update(accepted=1,review=["4.1"],ready=["5.1"],waiting={"4.2":{}})
    call("unsent",key,"confirmed no delivery")
    for _ in range(3):
        assert call("dispatch")["send"] == key
        call("sent",key)
        assert call("status",state="active")["active"] == [key]
    assert call("dispatch")["examine"] and not call("status")["dispatch"]
    (root/"review.json").write_text('{"accepted":false}')
    assert "decision" in call("status")["examine"][0][1]
    (root/"proposal.json").write_text('{"v":2}')
    assert "changed" in call("status")["examine"][0][1]
    call("close",key,"returned")
    assert call("status")["toQueue"] == ["4.1"]
    try:
        call("stop-check")
    except SystemExit:
        pass
    else:
        raise AssertionError("Work was skipped")
    assert call("status",left=31)["ready"] == ["5.1"]
    report.update(ready=[],review=[],holds=["4.1","5.1"])
    assert call("stop-check")["checkBlockers"]
    assert call("dispatch",left=30)["paused"] and call("status",left=100)["paused"]
    g["RESERVE"] = root/"unavailable"
    assert call("status",left=-1)["paused"]
print("Overnight queue, recovery, prerequisite and reserve checks passed")
