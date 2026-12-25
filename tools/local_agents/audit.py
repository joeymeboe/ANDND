"""Compare a staged header repair and recompute usage from per-attempt records."""
import difflib
import json
from pathlib import Path
from unittest.mock import patch

from tools.handoffs import catalog
from . import runtime as rt
from .proposals import approved, digest, use


def camera():
    name="design/production/room-camera.md"
    src=(rt.ROOT/name).read_text()
    line=next(x for x in src.splitlines() if x.startswith("| ID | Parent | Depth |"))
    header=catalog._columns(line)
    result=use("4.3",header)
    if result != [x if x!="Blocked by" else "Needs" for x in header]:
        raise ValueError("unexpected column change")
    staged=src.replace(line,"| "+" | ".join(result)+" |",1)
    reader=catalog._Catalog.read
    def scan(snapshot):
        with patch.object(catalog._Catalog,"read",lambda c,key: snapshot if key==name else reader(c,key)):
            return catalog.scan(rt.ROOT)
    def others(data):
        return [r for r in data["units"] if r["source"]!=name]
    def camera_errors(data):
        return [r for r in data["issues"] if r.startswith(name)]
    before=scan(src)
    after=scan(staged)
    malformed=header[:5]+["Unknown dependency field"]+header[6:]
    if use("4.3",malformed)!=malformed:
        raise ValueError("overbroad normalization")
    bad=scan(src.replace(line,"| "+" | ".join(malformed)+" |",1))
    errors=[len(camera_errors(x)) for x in (before,after,bad)]
    rows={r["key"]:r for r in after["units"] if r["source"]==name}
    if errors!=[14,0,14] or len(rows)!=13 or others(before)!=others(after):
        raise ValueError("unexpected catalog difference")
    for line in src.splitlines():
        if not line.startswith("| ") or len(catalog._columns(line))!=8:
            continue
        node,parent,depth,_,_,needs,_,status=catalog._columns(line)
        if node=="ID": continue
        entry=rows["room-camera/"+node]
        if (entry["status"]!="complete" or status!="complete" or
            entry["parent"]!=(None if parent=="—" else "room-camera/"+parent) or
            entry["needs"]!=["room-camera/"+k for k in needs.split() if k!="—"]):
            raise ValueError("history mismatch")
    out=rt.STATE/"camera"
    delta="".join(difflib.unified_diff(src.splitlines(True),staged.splitlines(True),
                                      fromfile="a/"+name,tofile="b/"+name))
    if src!=(rt.ROOT/name).read_text():
        raise ValueError("source changed")
    report=dict(errors=errors,complete=len(rows),other_records=len(others(before)),
                source_hash=digest(src),candidate=digest(staged),worker_hash=digest(approved("4.3")))
    rt.save(out/"receipt.json",report)
    (out/"schedule.patch").write_text(delta)
    return report


def score():
    groups={}
    for path in sorted((rt.STATE/"results").glob("*.json")):
        r=json.loads(path.read_text())
        tag=r["model"]+("-worker-"+("tools" if r["helpers"] else "plain") if r["key"].startswith("T") else "")
        totals=groups.setdefault(tag,dict(first=0,passed=0,cases=0,unavailable=0,prompt=0,output=0,attempts=0))
        totals["cases"]+=1
        totals["passed"]+=int(r["status"]=="passed")
        totals["unavailable"]+=int(r["status"]=="unavailable")
        totals["first"]+=int(r["status"]=="passed" and len(r["attempts"])<=1)
        for a in r["attempts"]:
            totals["attempts"]+=1
            for k,t in [("prompt","prompt_tokens"),("output","completion_tokens")]:
                extra=(a.get("usage") or {}).get(t)
                totals[k]=None if extra is None or totals[k] is None else totals[k]+extra
    return groups


def check_scorecard():
    events=[]
    for f in sorted((rt.STATE/"attempts").glob("*/*.json")):
        r=json.loads(f.read_text())
        if r.get("state")!="answered": continue
        b=r["binding"]
        report=rt.STATE/"results"/(b["run"]+".json")
        if not report.exists(): continue
        result=json.loads(report.read_text())["attempts"][b["attempt"]-1]
        if result["hash"]!=r["content_hash"]:
            raise ValueError("answer changed")
        events.append(dict(run=b["run"],attempt=b["attempt"],status="passed" if result["passed"] else "failed",
                           tokens=(r["metrics"]["usage"] or {}).get("total_tokens")))
    expected=dict(attempts=len(events),passed=sum(e["status"]=="passed" for e in events),
                  tokens=sum(e["tokens"] for e in events) if all(e["tokens"]!=None for e in events) else None)
    if not events or use("4.2",events+events[:1])!=expected:
        raise ValueError("local scorecard mismatch")
    rt.save(rt.STATE/"summary.json",dict(groups=score(),reconciled=expected))
    return expected


def routing_replay():
    """Reuse recorded first choices only. Route by capability, never by grade."""
    from . import bench
    rows=[]
    for key in bench.ids("application"):
        # No model fallback based on whether the grader liked an answer.
        model="scripts" if bench.packet(key)["mode"]=="json" else "30b"
        result=json.loads((rt.STATE/"results"/f"{key}-{model}-plain.json").read_text())
        passed=(result["status"]=="passed" if model=="scripts" else result["attempts"][0]["passed"])
        rows.append(dict(key=key,route=model,passed=passed))
    summary=dict(cases=rows,passed=sum(r["passed"] for r in rows),
                 inference_calls=sum(r["route"]!="scripts" for r in rows),
                 policy="retrospective coverage by declared mode, no retries or answer-based selection")
    rt.save(rt.STATE/"routing.json",summary)
    return summary


if __name__=="__main__":
    print(json.dumps(score(),indent=2))
