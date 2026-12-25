"""Single supervised job entry. The worker cannot address the live checkout or publish."""
import argparse
from datetime import datetime
from hashlib import sha256
import inspect
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from . import runtime as rt, versions
from .isolate import evaluate
from .proposals import digest, request, extract
from .tasks import recipe

TARGET="draft.py"
REQUIRED={"2.3","3.1","3.2","3.3"}


def verify_bundle(bundle):
    if not REQUIRED<=versions.manifest(bundle).keys():
        raise ValueError("select an approved dispatch bundle")
    for key in REQUIRED:
        versions.pinned(bundle,key)


def parser_pin():
    return sha256(inspect.getsource(extract).encode()).hexdigest()


def ledger(root,cmd,*args,agent="local",op=None):
    argv=[sys.executable,"-B",str(rt.ROOT/"tools/handoff.py"),"--root",str(root),"--agent",agent]
    if op:
        argv+=["--op",digest([op,agent,cmd])[:32]]
    p=subprocess.run(argv+[cmd,*map(str,args)],cwd=root,env={"PATH":"/usr/bin:/bin"},
                     capture_output=True,timeout=20)
    if p.returncode:
        raise RuntimeError("ledger refused "+cmd)
    return json.loads(p.stdout)


def directory(entry,rev):
    if entry not in ("direct","paperclip") or not re.fullmatch("[a-f0-9]{64}",rev):
        raise ValueError("invalid job")
    return rt.STATE/"jobs"/entry/rev


def validate(spec):
    if set(spec)!={"task","model","function","brief","source","cases"}:
        raise ValueError("expected task, model, function, brief, source, cases")
    if (not re.fullmatch("[a-z][a-z0-9-]{0,48}",spec["task"]) or spec["model"] not in rt.MODELS
        or not re.fullmatch("[a-z][a-z0-9_]{0,48}",spec["function"])
        or not 1<=len(spec["cases"])<=20 or any(not isinstance(c,list) or len(c)!=2 for c in spec["cases"])
        or not isinstance(spec["source"],str) or not isinstance(spec["brief"],str)
        or not spec["brief"].strip() or len((spec["brief"]+spec["source"]).encode())>4300):
        raise ValueError("invalid job specification")
    if len(json.dumps(spec,allow_nan=False).encode())>50000:
        raise ValueError("too large")


def prepare(spec,entry="direct",*,policy=None):
    validate(spec)
    with rt.lock("job"):
        bundle=json.loads((rt.STATE/"active.json").read_text())["current"]
        verify_bundle(bundle)
        job=dict(spec=spec,bundle=bundle,extractor=parser_pin())
        if policy is not None:
            job["policy"]=policy
        revision=digest(job)
        dest=directory(entry,revision)
        if (dest/"task.json").is_file():
            return revision
        dest.mkdir(parents=True,exist_ok=True,mode=0o700)
        root=dest/"workspace"
        root.mkdir(exist_ok=True)
        (root/TARGET).write_text(spec["source"])
        ledger(root,"init",agent="lead",op="initialize")
        ledger(root,"add","local/"+spec["task"],"--title","Review one pure function",
               "--write",TARGET,"--reviewer","lead","--next","Check the proposed file.",
               agent="lead",op="add")
        rt.save(dest/"task.json",job)
        return revision


def helper(bundle,key,data):
    return evaluate(versions.pinned(bundle,key),recipe(key)[0],[data])[0]


def answer(spec,rev,bundle,guard,*,coach=None,bounded=False):
    prompt=("Return only one Python function def "+spec["function"]+"(data): using ordinary builtins. "
            "No imports, I/O, prose or markdown. "+spec["brief"]+"\nExisting file:\n"+spec["source"])
    if coach:
        prompt=coach(prompt, None)
    for attempt in (1,2):
        guard()
        if bounded and len(prompt.encode())+500+256>4096:
            raise ValueError("packet exceeds context")
        # Entry selects the ledger. Both entry points share one inference receipt.
        result=request("job-"+rev,spec["model"],prompt,rev,attempt,limit=500)
        source=extract(result["response"])
        if source:
            try:
                got=evaluate(source,spec["function"],[x for x,_ in spec["cases"]])
                if digest(got)==digest([y for _,y in spec["cases"]]):
                    return source,attempt
            except (ValueError,TypeError,RecursionError,OverflowError):
                pass
        if attempt==1:
            brief=helper(bundle,"2.3",dict(reason="Invalid output or failed case. Correct this implementation.",
                                         source=result["response"] or "No code.",attempt=1,consistent=True))
            if not brief: break
            prompt+="\n"+(coach(brief,source) if coach else brief)
    return None,attempt


def finish(dest,entry,rev,key,bundle,intent):
    root=dest/"workspace"
    status=ledger(root,"status",key)
    operation=digest([rev,"local","pause"])[:32]
    event="offer" if intent["status"]=="offered" else "blocked"
    events=ledger(root,"history",key)["events"]
    matches=[e for e in events if e["action"]==event and e["actor"]=="local"
             and e["details"].get("operation")==operation and e["head"]==status["head"]
             and e["generation"]==status["generation"]==intent["generation"]]
    if (len(matches)!=1 or status["hold"] or status["state"]!=intent["status"]
        or intent["revision"]!=rev or status["head"]!=intent["prior"]+1):
        raise RuntimeError("no matching ledger handoff")
    expected=dict(task=key,revision=rev,status=status["state"])
    if helper(bundle,"3.3",dict(entry=entry,**expected))!=expected:
        raise ValueError("bad summary")
    rt.save(dest/"result.json",dict(summary=expected,head=status["head"],
                                   attempts=intent["attempts"],hash=intent["hash"]))
    return expected


def run(rev,entry="direct",*,policy=None,authorize=None,coach=None):
    dest=directory(entry,rev)
    with rt.lock("job"):
        job=json.loads((dest/"task.json").read_text())
        if digest(job)!=rev:
            raise ValueError("stale task")
        if job.get("policy")!=policy or (policy is not None and authorize is None):
            raise ValueError("requires the bound supervisor")
        if authorize:
            authorize()
        spec,bundle=job["spec"],job["bundle"]
        validate(spec)
        key="local/"+spec["task"]
        root=dest/"workspace"
        state=ledger(root,"status",key)
        if state["hold"]:
            raise RuntimeError("held")
        if (dest/"result.json").exists():
            result=json.loads((dest/"result.json").read_text())
            if (state["head"]!=result["head"] or
                result["summary"]!=dict(task=key,revision=rev,status=state["state"])):
                raise ValueError("stale receipt")
            return result["summary"]
        if job.get("extractor")!=parser_pin():
            raise RuntimeError("prepare job with current parser")
        verify_bundle(bundle)
        intent_file=dest/"pause.json"
        if state["state"] in ("offered","blocked"):
            return finish(dest,entry,rev,key,bundle,json.loads(intent_file.read_text()))
        if json.loads((rt.STATE/"active.json").read_text())["current"]!=bundle:
            raise RuntimeError("approval version changed")
        model=spec["model"]
        if (not (rt.STATE/"attempts"/("job-"+rev)/"1.json").is_file() and
            (not rt.INFO.exists() or json.loads(rt.INFO.read_text())["model"]!=model or rt.available()<1000)):
            raise RuntimeError("slot unavailable, deferred")
        if state.get("writer")=="local":
            claim=ledger(root,"resume",key)
        else:
            claim=ledger(root,"claim",key,"--head",state["head"],op=rev)
        original=dest/"claim.json"
        anchor=dict(revision=rev,head=claim["head"],generation=claim["generation"])
        if original.exists():
            if json.loads(original.read_text())!=anchor:
                raise RuntimeError("stale checkpoint")
        else:
            rt.save(original,anchor)
        stage=Path(claim["stage"])
        if not stage.resolve().is_relative_to(root.resolve()) or (stage/TARGET).is_symlink():
            raise RuntimeError("wrong stage")
        snapshot=ledger(root,"status",key)
        target=stage/TARGET
        def guard():
            if authorize:
                authorize()
                # resume checks the lease, base, dependencies and permitted actor.
                current_claim=ledger(root,"resume",key)
                if current_claim["claim"]!=claim["claim"]:
                    raise RuntimeError("changed lease")
                expires=datetime.fromisoformat(current_claim["expires"])
                if (expires-datetime.now(expires.tzinfo)).total_seconds()<240:
                    ledger(root,"renew","--claim",claim["claim"],"--head",claim["head"],
                           op=rev+current_claim["expires"])
            current=ledger(root,"status",key)
            if (current["hold"] or current.get("writer")!="local" or current["head"]!=claim["head"]
                or current["state"]!="claimed" or current["generation"]!=claim["generation"]
                or current["write"]!=[TARGET] or target.is_symlink()
                or digest(json.loads((dest/"task.json").read_text()))!=rev
                or (root/TARGET).read_text()!=spec["source"]):
                raise RuntimeError("hold, stale revision or wrong scope")
        guard()
        packet=helper(bundle,"3.1",dict(task=key,scope=TARGET,owner=snapshot["writer"],
                           held=bool(snapshot["hold"]),head=snapshot["head"],expected=claim["head"],
                           revision=rev,state=snapshot["state"]))
        if packet!={"task":key,"scope":TARGET,"revision":rev}:
            raise RuntimeError("refused packet")
        if target.read_text()!=spec["source"]:
            validated=dest/"validated.json"
            if (not validated.exists() or json.loads(validated.read_text())!=
                    dict(hash=digest(target.read_text()),revision=rev)):
                raise RuntimeError("dirty stage requires review")
        code,n=answer(spec,rev,bundle,guard,coach=coach,bounded=policy is not None)
        guard()
        auth=["--claim",claim["claim"],"--head",claim["head"]]
        if code is None:
            args=["--blocked","Candidate failed checks","--condition","Review the smallest failure"]
        else:
            if target.read_text() not in (spec["source"],code):
                raise RuntimeError("stage changed")
            rt.save(dest/"validated.json",dict(hash=digest(code),revision=rev))
            if target.read_text()!=code:
                target.write_text(code)
            args=["--offer","--to","lead","--done","Independent cases passed in isolation"]
        intent=dict(revision=rev,prior=claim["head"],generation=claim["generation"],
                    status="blocked" if code is None else "offered",attempts=n,hash=digest(code))
        rt.save(intent_file,intent)
        guard()
        if target.read_text()!=(spec["source"] if code is None else code):
            raise RuntimeError("staged bytes changed")
        ledger(root,"pause",*args,*auth,"--next","Independent review required",op=rev)
        if authorize:
            authorize()
        return finish(dest,entry,rev,key,bundle,intent)


def main():
    os.umask(0o077)
    p=argparse.ArgumentParser()
    p.add_argument("--entry",choices=["direct","paperclip"],default="direct")
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--prepare",type=Path)
    g.add_argument("--run")
    a=p.parse_args()
    if a.prepare:
        print(prepare(json.loads(a.prepare.read_text()),a.entry))
    else:
        print(json.dumps(run(a.run,a.entry),sort_keys=True))

if __name__=="__main__":
    main()
