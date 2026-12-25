"""Review the frozen batch without loading the model. Withheld cases never inform correction."""
import argparse
import json
import os
from pathlib import Path
import textwrap
import time

from . import admission as a, runtime as rt, supervisor as s, trial, trialcases
from .isolate import evaluate
from .proposals import digest

HOME = trial.HOME


def results():
    batch=a.read(HOME/"batch.json")
    a.require(trial.roster()==batch["jobs"],"wrong roster")
    status=a.read(HOME/"status.json")
    a.require(status["state"]=="exhausted" and len(set(status["finished"]))==10,"trial incomplete")
    rows={}
    for job in batch["jobs"]:
        key=job["id"]
        row=a.read(HOME/"results"/(key+".json"))
        s.verify_result(row,digest(batch),job)
        rows[key]=row
    pins=a.read(HOME/"scorecard.json")
    a.require(digest([rows[k]["output"] for k in ("J01","J02")])==pins["script"]
              and [rows[k]["output"] for k in ("J09","J10")]==pins["referrals"],
              "wrong script or referral")
    return rows


def hidden(code, name, pairs):
    if not code:
        return False
    try:
        args=[x for x,y in pairs]
        got=evaluate(code,name,args)
        if digest(got)!=digest([y for x,y in pairs]):
            return False
        if name=="replay_diff":
            audit=("def both(data):\n"+textwrap.indent(code,"    ")+"\n    return [replay_diff(data), data]")
            return digest(evaluate(audit,"both",args))==digest([[y,x] for x,y in pairs])
        return True
    except (ValueError,TypeError,OverflowError,RecursionError):
        return False


def blinded(rows):
    checks=trialcases.holdouts()
    review={}
    for key,spec in trialcases.build().items():
        arms=rows[key]["output"]
        a.require(set(arms)=={"plain","assisted"},"missing arm")
        for answer in arms.values():
            token=digest([key,answer["hash"]])[:16]
            rev=answer["revision"]
            record=a.read(s.dispatch.directory("direct",rev)/"result.json")
            code,attempts=s.get_answer(rev,record)
            a.require(answer["hash"]==digest(code) and answer["attempts"]==attempts,"changed arm")
            if token in review:
                a.require(code==review[token]["code"],"conflicting reference")
                continue
            check_id=digest([key,code,checks[key],a.file_pin(Path(__file__)),
                             a.file_pin(Path(__file__).with_name("isolate.py"))])
            file=HOME/"checks"/(check_id+".json")
            if not file.exists():
                begin=time.monotonic()
                passed=hidden(code,spec["function"],checks[key])
                rt.save(file,dict(passed=passed,seconds=time.monotonic()-begin))
            review[token]=dict(job=key,code=code,**a.read(file))
    return dict(sorted(review.items()))


def decide(rows,review,accepted):
    a.require(set(accepted)<={token for token,v in review.items() if v["passed"]},
              "unverified or unknown draft")
    decisions=dict(revisions=digest(rows),graded=digest(review),accepted=sorted(accepted))
    file=HOME/"verdicts.json"
    if not file.exists():
        rt.save(file,dict(decisions,at=time.time()))
    stored=a.read(file)
    a.require(all(stored[k]==v for k,v in decisions.items()),"original decision differs")
    report={}
    seen=set()
    for side in ("plain","assisted"):
        totals=dict(first=0,accepted=0,attempts=0,input=0,output=0,seconds=0.0,seeded=0)
        by_job={}
        for key in trialcases.build():
            result=rows[key]["output"][side]
            token=digest([key,result["hash"]])[:16]
            ok=token in accepted
            by_job[key]=dict(candidate=token,accepted=ok,attempts=len(result["attempts"]),
                             withheld=review[token]["passed"])
            totals["accepted"]+=int(ok)
            totals["first"]+=int(ok and len(result["attempts"])==1)
            totals["seeded"]+=int(ok and key in ("J07","J08"))
            for attempt in result["attempts"]:
                uid=attempt["run"],attempt["attempt"]
                a.require(uid not in seen,"repeated attempt")
                seen.add(uid)
                meta=attempt["metrics"]
                totals["attempts"]+=1
                totals["input"]+=meta["usage"]["prompt_tokens"]
                totals["output"]+=meta["usage"]["completion_tokens"]
                totals["seconds"]+=meta["seconds"]
        totals["seconds"]=round(totals["seconds"],3)
        report[side]=dict(totals,by_job=by_job)
    report["review"]=dict(unique=len(review),paired=12,
        check_seconds=round(sum(x["seconds"] for x in review.values()),3),
        combined_elapsed=round(stored["at"]-a.read(HOME/"opened.json")["at"],3),
        active_per_arm=None,reason="Shared blind review does not establish per-arm human effort.")
    report["window_seconds"]=round(max(r["finished"] for r in rows.values())-
                                   min(r["started"] for r in rows.values()),3)
    report["disposition"]="supervised only"
    box=s.Inbox(HOME.parent.parent/"inbox.sqlite")
    for key,row in rows.items():
        grade=report["assisted"]["by_job"].get(key)
        disposition="accept" if grade is None or grade["accepted"] else "return"
        box.review(HOME.name,key,row["revision"],disposition,"lead")
    a.require(len(box.digests())==1 and not box.pending(),"missing batch review")
    report["digest"]=box.digests()[0]
    rt.save(HOME/"comparison.json",report)
    return report


if __name__=="__main__":
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--accept",nargs="*")
    args=p.parse_args()
    rows=results()
    blind=blinded(rows)
    if args.accept is None:
        opened=HOME/"opened.json"
        if not opened.exists():
            rt.save(opened,dict(at=time.time()))
        for token,row in blind.items():
            print(token,row["job"],"pass" if row["passed"] else "fail",row["code"],sep="\n")
    else:
        print(json.dumps(decide(rows,blind,args.accept),indent=2))
