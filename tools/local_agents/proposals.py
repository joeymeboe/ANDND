"""One-file proposals, durable per-attempt receipts, no autonomous promotion."""
import hashlib
import json
import re
import time
from . import runtime as rt
from .isolate import evaluate
from .tasks import recipe, check, event

def digest(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,allow_nan=False).encode()).hexdigest()


def clean(text):
    text=text.strip()
    match=re.fullmatch(r"\x60{3}(?:python|json)?\s*\n(.*?)\n\x60{3}",text,re.S)
    return match[1].strip() if match else text


def extract(source):
    """Strict code-only view for the reviewer. Always run the normal isolated checks."""
    body=source.strip()
    fence=chr(96)*3
    if fence in body:
        lines=body.splitlines()
        if body.count(fence)!=2 or lines[0] not in (fence, fence+"python") or fence not in lines[1:]:
            return None
        body="\n".join(lines[1:lines.index(fence,1)]).strip()
    return body if body.startswith("def ") else None


def request(run, model, prompt, revision, attempt, *, limit=360):
    if not re.fullmatch("[a-zA-Z0-9_.-]{1,88}",run) or run in (".","..") or attempt not in (1,2):
        raise ValueError("unrecognized run")
    dest=rt.STATE/"attempts"/run/f"{attempt}.json"
    binding=dict(run=run, model=model, prompt=digest(prompt), revision=revision,
                 attempt=attempt, limit=limit)
    with rt.lock("receipts"):
        if dest.exists():
            cached=json.loads(dest.read_text())
            if (cached["binding"]!=binding or cached["state"]!="answered" or
                cached["content_hash"]!=digest(cached["response"])):
                raise ValueError("different or interrupted request needs review")
            return cached
        if attempt==2 and not (dest.parent/"1.json").exists():
            raise ValueError("missing first attempt")
        if rt.available()<1000:
            raise RuntimeError("insufficient memory")
        if not rt.INFO.exists() or json.loads(rt.INFO.read_text())["model"]!=model:
            raise RuntimeError("wrong or missing local model")
        row=dict(binding=binding,state="pending",started=time.time())
        rt.save(dest,row)
        content,meta=rt.infer(model,prompt,limit)
        src=clean(content)
        row.update(state="answered",response=src,content_hash=digest(src),metrics=meta)
        rt.save(dest,row)
        return row


def approved(key):
    pin=json.loads((rt.STATE/"accepted"/(key+".json")).read_text())
    source=(rt.STATE/"objects"/pin["hash"]).read_text()
    if digest(source)!=pin["hash"]:
        raise ValueError("wrong approved bytes")
    return source


def use(key, arg):
    return evaluate(approved(key),recipe(key)[0],[arg])[0]


def problem(key):
    name,brief,_=recipe(key)
    prev={}
    if key=="2.1":
        msg=use("1.4",[event("select only the containing function"),event("repeat")]*8)
        prev["1.4"]=digest(approved("1.4"))
        brief+=" Example failure summary: "+json.dumps(msg)
    if key=="4.3":
        fail=use("2.4",[event("Broad column replacement changed an unrelated schedule. Only the exact header is authorized.",
                              check="foreign-header",file="catalog.py",line=282)])
        prev["2.4"]=digest(approved("2.4"))
        brief+="\n"+fail["reason"]
    if key=="2.4":
        old=approved("1.4")
        case=use("2.2",[dict(id="wrapper",input=[event(check="wrapper"),event()])])[0]["input"]
        fail=use("1.4",case)
        if fail==use("1.4",[event()]):
            raise ValueError("no existing failure")
        lines=old.splitlines()
        span=use("2.1",dict(summary=dict(file="old.py",line=1),index=[dict(path="old.py",start=1,end=len(lines))],budget=60))
        snippet="\n".join(lines[span[0]-1:span[1]])
        extra=use("2.3",dict(consistent=True,attempt=1,reason="Old code incorrectly kept a wrapper. Fix:",source=snippet))
        brief+="\n"+extra
        prev={k:digest(approved(k)) for k in ["1.4","2.1","2.2","2.3"]}
    return ("Write exactly one pure Python function def "+name+"(data): using only builtins, no imports, "
            "no print, no markdown, no explanation. Use readable multiline code. Return code only. "+brief),prev


def task_run(key, model):
    # Explicitly reviewed schema clarification, retaining both original failed attempts.
    return "task-"+key+"-"+model+("-r2" if key in ("2.2","4.3") else "")


def propose(key, model):
    prompt,prev=problem(key)
    print(key, model, "helpers",list(prev),flush=True)
    revision=digest([key,prompt,prev])
    for attempt in (1,2):
        r=request(task_run(key,model),model,prompt,revision,attempt)
        code=r["response"]
        try:
            ok=check(key,code)
        except (ValueError,TypeError,OverflowError):
            ok=False
        print(key, attempt,r["content_hash"][:12],ok,code,sep="\n",flush=True)
        verdict=task_run(key,model).removeprefix("task-")
        rt.save(rt.STATE/"checks"/f"{verdict}-{attempt}.json",dict(passed=ok,helpers=prev,hash=r["content_hash"]))
        if ok:
            return
        prompt+="\nThe previous code failed a reserved check. Recheck missing values and edge cases."
        if key in ("1.4","2.4"):
            prompt+=" Explicitly validate relative paths, positive line numbers, and non-empty fields."
        prompt+=" Previous attempt:\n"+code[:1800]
    raise ValueError("refer for review")


def accept(key,model,prefix):
    folder=rt.STATE/"attempts"/task_run(key,model)
    record=json.loads(sorted(folder.glob("*.json"))[-1].read_text())
    src=record["response"]
    sha=digest(src)
    if len(prefix)<12 or not sha.startswith(prefix) or sha!=record["content_hash"]:
        raise ValueError("review pin mismatch")
    prompt,prev=problem(key)
    if record["binding"]["revision"]!=digest([key,prompt,prev]) or not check(key,src):
        raise ValueError("stale or failing")
    with rt.lock("promotion"):
        obj=rt.STATE/"objects"/sha
        obj.parent.mkdir(exist_ok=True)
        if not obj.exists():
            with obj.open("x") as out:
                out.write(src)
            obj.chmod(0o400)
        if digest(obj.read_text())!=sha:
            raise ValueError("object changed")
        pin=dict(hash=sha,helpers=prev,receipt=record["binding"])
        rt.save(rt.STATE/"accepted"/(key+".json"),pin)
    print(key,sha[:12],"accepted")


if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument("model",choices=rt.MODELS)
    p.add_argument("task",choices=["1.4","2.1","2.2","2.3","2.3-format","2.4","3.1","3.2","3.3","3.4","4.2","4.3"])
    p.add_argument("--accept")
    a=p.parse_args()
    if a.accept:
        accept(a.task,a.model,a.accept)
    else:
        propose(a.task,a.model)
