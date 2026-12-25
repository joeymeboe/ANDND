"""Scoped offline controller checks. Never touches the actual slot, model or ledger."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.local_agents import runtime as rt, isolate, proposals as jobs, tasks

def denied(action,error):
    try:
        action()
    except error:
        return
    raise AssertionError("unsafe operation accepted")


def main():
    assert isolate.probe()
    assert isolate.evaluate("def pick(x): return x[0]", "pick", [[42]]) == [42]
    for body in ("import os", "return open('sibling')", "while True: pass",
                 "return '!'*80000", "return [1]*100000000", "return data.__class__"):
        denied(lambda: isolate.evaluate("def bad(data):\n    "+body,"bad",[{}]),ValueError)
    assert not tasks.check("1.4","def summarize(data): return None")
    assert not rt.enough("9b",9000,2000) and not rt.enough("30b",2500,7900)
    assert rt.enough("30b",12000,8050)
    assert rt.placement("30b",8200)==("all",25,10)
    assert rt.placement("30b",7600)==("all",28,8)
    assert rt.placement("30b",7200)==("20",0,8)
    with TemporaryDirectory() as d, patch.object(rt,"STATE",Path(d)), patch.object(rt,"INFO",Path(d)/"info"):
        dummy=Path(d)/"models/demo.gguf"
        dummy.parent.mkdir()
        dummy.write_bytes(b"fixture")
        dummy.chmod(0o600)
        pin=rt.hashlib.sha256(dummy.read_bytes()).hexdigest()
        with patch.object(rt,"DATA",Path(d)),patch.dict(rt.MODELS,{"demo":(dummy,pin)}):
            assert rt.verify_weights("demo")=="full"
            assert rt.verify_weights("demo")=="unchanged"
            dummy.write_bytes(b"changed")
            denied(lambda:rt.verify_weights("demo"),RuntimeError)
        rt.save(rt.INFO,dict(model="8b",pid=1,sha=rt.MODELS["8b"][1]))
        send=lambda:jobs.request("example","8b","short","rev",1)
        with patch.object(rt,"infer",return_value=("ok",{})) as fake:
            with patch.object(rt,"available",return_value=5):
                denied(send,RuntimeError)
            with rt.lock("receipts"):
                denied(send,BlockingIOError)
            assert fake.call_count==0
            assert send()==send() and fake.call_count==1
            denied(lambda:jobs.request("example","8b","short","new",1),ValueError)
            denied(lambda:jobs.request("example","8b","short","rev",3),ValueError)
        with patch.object(rt,"_Local") as link:
            with rt.lock("inference"):
                denied(lambda:rt.infer("8b","x"),BlockingIOError)
            denied(lambda:rt.infer("9b","x"),RuntimeError)
            assert not link.called
            link.return_value.request.side_effect=ConnectionRefusedError
            send=lambda:jobs.request("endpoint","8b","synthetic","rev",1)
            denied(send,ConnectionRefusedError)
            denied(send,ValueError)
            assert link.return_value.request.call_count==1
    print("PASS isolated pure function, syscall denials, invalid edit, resource limits, headroom and single-slot checks, receipt deduplication, stale binding and interrupted endpoint")

if __name__=="__main__":
    main()
