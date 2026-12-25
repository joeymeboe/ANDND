"""One sealed comparison, with the trial inbox separate from ordinary batches."""
import argparse
import json
import os
from datetime import datetime,timedelta,timezone
from pathlib import Path

from . import admission as a, supervisor as s, trialcases, runtime as rt
from .proposals import digest

PROOF = "2c5db5a01b58dffe2d0a603193737cf5e927bde2a042c6011e84e0867c022065"
HOME = s.batch_path("pilot-01",True)


def roster():
    specs = trialcases.build()
    a.require(digest([specs,trialcases.holdouts()])==PROOF,"case set changed")
    return ([dict(id="J01",kind="inventory"),dict(id="J02",kind="replay")]
            +[dict(id=key,kind="function",language="python",spec=spec) for key,spec in specs.items()]
            +[dict(id="J09",kind="subject",missing="authority"),
              dict(id="J10",kind="room",missing="outline")])


def freeze():
    jobs=roster()
    index,pin=s.sources(jobs,True)
    counts=index["counts"]
    a.require(not index["exceptions"] and [counts[x] for x in ("ids","groups","unresolved","reader")]
              ==[479,157,320,22],"reconcile inventory")
    now = datetime.now(timezone.utc)
    expires=(now+timedelta(hours=4)).isoformat()
    scorecard=dict(cases=PROOF,script=digest([index["groups"],index["reader"]]),
                   referrals=["authority","outline"],seeded=["J07","J08"],consumer="offline review",
                   rule="Blind exact cases and independent code review. Abstain on missing review costs.",
                   criteria=a.file_pin(rt.ROOT/"design/production/local-agents-v2.md"),
                   order="odd plain first, even assisted first",attempts=2,token_limit=500)
    with rt.lock("v2-controller"):
        if (HOME/"batch.json").exists():
            a.require(a.read(HOME/"scorecard.json")==scorecard,"prior freeze differs")
            expires=a.read(HOME/"batch.json")["expires"]
        batch=a.create(HOME.name,jobs,expires,pin(),trial=True)
        approval=s.seal(batch,HOME)
        rt.save(HOME/"scorecard.json",scorecard)
    return dict(approval=approval,scorecard=digest(scorecard),routes=a.validate(batch),sources=len(index["sources"]))


def run(approval,start=False):
    index,pin=s.sources(roster(),True)
    scorecard=a.read(HOME/"scorecard.json")
    a.require(scorecard["cases"]==PROOF and
              digest([index["groups"],index["reader"]])==scorecard["script"] and
              scorecard["criteria"]==a.file_pin(rt.ROOT/"design/production/local-agents-v2.md"),
              "trial conditions changed")
    return s.run(HOME,approval,pin,index=index,start=start)


if __name__=="__main__":
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--freeze",action="store_true")
    g.add_argument("--approve")
    p.add_argument("--start-worker",action="store_true")
    args=p.parse_args()
    print(json.dumps(freeze() if args.freeze else run(args.approve,args.start_worker)))
