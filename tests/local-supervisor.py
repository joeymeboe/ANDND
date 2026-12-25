"""One offline, disposable V2 controller rehearsal. No worker or network access."""
import json
import os
from pathlib import Path
import shutil
import sys
from datetime import datetime,timedelta,timezone
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.local_agents import admission as a, supervisor as s, runtime as rt, dispatch as d, versions
from tools.local_agents.inbox import Inbox
from tools.local_agents.proposals import digest


def denied(call):
    try:
        call()
    except (RuntimeError, ValueError, InterruptedError, PermissionError):
        return
    raise AssertionError("unsafe operation succeeded")


def spec(task):
    return dict(id=task,kind="function",language="python",spec=dict(task=task,model="30b",
        function="copy",source="def copy(data): pass",brief="Return data.",cases=[[7,7]]))


def main():
    os.umask(0o077)
    expiry=(datetime.now(timezone.utc)+timedelta(minutes=20)).isoformat()
    base=dict(approved=True,writer="local",version="v",current="v")
    leaf="local-agents-v2/2.2"
    a.scope(leaf,{},**base)
    for hold in ["*","roadmap/39",leaf,"local-agents-v2/2","local-agents-v2/root"]:
        denied(lambda:a.scope(leaf,{hold:True},**base))
    for edits in [dict(current="u"),dict(linked=False),dict(occupied=True),dict(dependencies=False),
                  dict(approved=False),dict(recipient="other"),dict(writer="other")]:
        denied(lambda:a.scope(leaf,{},**(base|edits)))
    denied(lambda:a.scope("spells/2.1",{},**base))
    assert a.script_plan(dict(id="den",kind="room",done=["build","compare","render"]))==["visit","render","inspect"]
    denied(lambda:a.packet(dict(id="x",kind="shell")))
    for bad in ("x"*2200,"password=sample","hidden_cases","sk-"+"x"*20):
        row=spec("bad")
        row["spec"]["brief"]=bad
        denied(lambda:a.packet(row))
    root=rt.STATE
    with TemporaryDirectory() as tmp, patch.object(rt,"STATE",Path(tmp)/"v1"), \
          patch.object(rt,"INFO",Path(tmp)/"v1/worker.json"),patch.object(rt,"available",return_value=2000), \
          patch.object(s,"slot_ready",return_value=True) as ready,patch.object(rt,"infer") as model:
        for folder in ("bundles","objects"):
            shutil.copytree(root/folder,rt.STATE/folder)
        shutil.copy(root/"active.json",rt.STATE)
        rt.save(rt.INFO,dict(model="30b"))
        old=a.active_bundle()
        versions.select(a.read(rt.STATE/"active.json")["previous"])
        assert versions.rollback()==old
        path=Path(tmp)/"offline"
        box=Inbox(path/"inbox.sqlite",limit=2)
        origin=digest("input")
        def prepare(name,jobs):
            home=path/"batches"/name
            batch=a.create(name,jobs,expiry,origin)
            pin=s.seal(batch,home)
            return home,pin
        def run(pair):
            return s.run(*pair,lambda:origin,limit=2)
        f=Path(tmp)/"real"
        f.write_text("{}")
        (Path(tmp)/"link").symlink_to(f)
        denied(lambda:a.read(Path(tmp)/"link"))
        jobs=[spec("one"),dict(id="two",kind="room",done=["build"]),
              dict(id="three",kind="subject",missing="authority")]
        denied(lambda:prepare("dup",[jobs[0]]*2))
        pair=prepare("batch",jobs)
        denied(lambda:s.run(*pair,lambda:digest("drift")))
        assert run(pair)["state"]=="capacity" and not model.called
        assert len(box.digests())==1
        denied(lambda:box.review("batch","two","0"*64,"accept","lead"))
        for item in box.pending():
            box.review(item["batch"],item["job"],item["revision"],"accept","lead")
        ready.return_value=False
        assert run(pair)["deferred"]==["one"] and not model.called
        ready.return_value=True
        (pair[0]/"DRAIN").touch()
        assert run(pair)["state"]=="drain" and not model.called
        (pair[0]/"DRAIN").unlink()
        model.return_value=("def copy(data): return data",{})
        with patch.object(d,"finish",side_effect=InterruptedError("after commit")):
            denied(lambda:run(pair))
        assert run(pair)["state"]=="exhausted" and model.call_count==1
        assert run(pair)["digest"]==box.digests()[-1] and len(box.pending())==1
        row=a.read(pair[0]/"results/one.json")
        rev=row["output"]["plain"]["revision"]
        denied(lambda:d.run(rev))
        assert model.call_count==1
        box.review("batch","one",row["revision"],"return","lead")
        hold=prepare("hold",[spec("hold")])
        def stop(*args):
            (hold[0]/"STOP").touch()
            return "def copy(data): return data",{}
        model.side_effect=stop
        denied(lambda:run(hold))
        assert not box.pending()
        model.side_effect=InterruptedError("unknown")
        unknown=prepare("pending",[spec("uncertain")])
        denied(lambda:run(unknown))
        before=model.call_count
        denied(lambda:run(unknown))
        assert before==model.call_count and not box.pending()
        alerts=Inbox(path/"alerts.sqlite")
        assert len([r for r in alerts.digests() if r["batch"]=="pending"])==1
        model.side_effect=None
        model.return_value=("def copy(data): return None",{})
        assert run(prepare("fail",[spec("fail")]))["state"]=="exhausted"
        assert model.call_count==before+2 and box.pending()[0]["kind"]=="decision"
        # A managed batch must leave a pre-existing worker alone.
        assert rt.INFO.exists()
        assert not (path/"batches"/"hold"/"results"/"hold.json").exists()
        print(json.dumps(dict(rollback=True,guarded=True,capacity=2,deferred=1,drained=True,
            fault_recovery_offers=1,ambiguous_resends=0,failed_attempts=2,stale_offers=0,
            digests=len(box.digests()),mock_calls=model.call_count)))


if __name__=="__main__":
    main()
