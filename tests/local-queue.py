"""Use disposable ledgers and captured or fabricated replies. Never opens a model."""
import json
import os
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.local_agents import dispatch as d, versions, runtime as rt


def refused(call,error,reason):
    try:
        call()
    except error as exc:
        assert reason in str(exc),str(exc)
        return
    raise AssertionError("unsafe action succeeded")


def main():
    os.umask(0o077)
    store=rt.STATE
    report={}
    with TemporaryDirectory() as tmp, patch.object(rt,"STATE",Path(tmp)), \
         patch.object(rt,"INFO",Path(tmp)/"worker.json"),patch.object(rt,"available",return_value=2048):
        for folder in ("objects","bundles"):
            shutil.copytree(store/folder,rt.STATE/folder)
        shutil.copy(store/"active.json",rt.STATE)
        rt.save(rt.INFO,dict(model="30b"))
        bundle=json.loads((rt.STATE/"active.json").read_text())["current"]
        rows=versions.manifest(bundle)
        del rows["2.3"]
        broken=d.digest(rows)
        rt.save(rt.STATE/"bundles"/(broken+".json"),rows)
        refused(lambda:d.verify_bundle(broken),ValueError,"dispatch bundle")
        traces=d.helper(bundle,"3.4","job")
        assert traces==dict(duplicate=["job","job"],crash=["job","crash"],
                            changed=["job","changed"],held=["job","hold"],
                            restart=["job","crash","resume","job"])
        events=[]
        for case,trace in traces.items():
            spec=dict(task=case,brief="return the input",source="",model="30b",
                      function="echo",cases=[[1,1]])
            rev=d.prepare(spec)
            dest=d.directory("direct",rev)
            root=dest/"workspace"
            key="local/"+case
            state=lambda:d.ledger(root,"status",key)
            before=state()
            def fake(*args):
                if "hold" in trace:
                    d.ledger(root,"hold",key,"--reason","test hold",agent="lead",op="hold")
                    return "bad",{}
                if "changed" in trace:
                    (root/d.TARGET).write_text("different base")
                return "def echo(data): return data",{}
            with patch.object(rt,"infer",side_effect=fake) as inference:
                if case=="held" or case=="changed":
                    refused(lambda:d.run(rev),RuntimeError,"hold, stale revision")
                elif "crash" in trace:
                    # Simulate a lost response immediately after the ledger committed.
                    with patch.object(d,"finish",side_effect=InterruptedError("crash")):
                        refused(lambda:d.run(rev),InterruptedError,"crash")
                    assert not (dest/"result.json").exists()
                    if "resume" in trace:
                        assert d.run(rev)["status"]=="offered"
                else:
                    assert d.run(rev)==d.run(rev)
                after=state()
                count=sum(e["action"]=="offer" for e in d.ledger(root,"history",key)["events"])
                assert inference.call_count==1 and count==int(case not in ("held","changed"))
                assert after["state"]==("offered" if count else "claimed")
                report[case]=dict(initial=before["state"],final=after["state"],held=bool(after["hold"]),
                                  attempts=inference.call_count,offers=count,receipt=(dest/"result.json").exists())
                events.append(dict(id=case,held=bool(after["hold"]),generation=after["generation"],
                                   expected=after["generation"]+int(case=="changed"),
                                   status="paused" if case=="crash" else "done"))
        report["actions"]=d.helper(bundle,"3.2",events+events)
        assert report["actions"]==["review","resume","stale","hold","review"]
        # Reuse a real draft from the initial direct run as a fixture for both fresh entry points.
        spec=json.loads((rt.ROOT/"tools/local_agents/example.json").read_text())
        original=d.digest(dict(spec=spec,bundle=bundle))
        path=store/"attempts"/("job-direct-"+original)/"1.json"
        record=json.loads(path.read_text())
        response=record["response"]
        assert record["binding"]["revision"]==original and d.digest(response)==record["content_hash"]
        with patch.object(rt,"infer",return_value=(response,{})) as inference:
            receipts=[]
            for entry in ("direct","paperclip"):
                rev=d.prepare(spec,entry)
                assert d.run(rev,entry)==d.run(rev,entry)
                receipts.append(json.loads((d.directory(entry,rev)/"result.json").read_text()))
            assert inference.call_count==1 and receipts[0]==receipts[1]
            assert receipts[0]["summary"]["status"]=="offered"
            report["matched"]=dict(receipts[0],simulated_calls=inference.call_count)
    rt.save(store/"recovery.json",report)
    print(json.dumps(report))


if __name__=="__main__":
    main()
