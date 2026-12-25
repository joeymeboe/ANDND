"""V2 one bounded local batch. No scheduler, live publisher, daemon attachment or remote calls."""
import argparse
import difflib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from contextlib import contextmanager

from . import admission as a, dispatch, runtime as rt
from .inbox import Inbox
from .proposals import digest, extract


def slot_ready():
    if not rt.INFO.is_file() or not rt.SOCK.is_socket() or rt.available()<1000:
        return False
    info = a.read(rt.INFO)
    return info["model"]=="30b" and info["sha"]==rt.MODELS["30b"][1]


@contextmanager
def capacity(start):
    """Start lazily. Do not stop a pre-existing service or claim before capacity."""
    child = None

    def reserve():
        nonlocal child
        if slot_ready():
            return True
        if not start or child is not None or rt.INFO.exists() or rt.SOCK.exists():
            return False
        try:
            if not rt.enough("30b",rt.available(),rt.gpu_free()):
                return False
        except (OSError, ValueError, IndexError, subprocess.SubprocessError):
            return False
        child = subprocess.Popen([sys.executable, "-B", "-m","tools.local_agents.runtime","30b"],
                                 cwd=rt.ROOT,stdout=subprocess.DEVNULL)
        deadline = time.monotonic()+185
        while child.poll() is None and time.monotonic()<deadline:
            if slot_ready():
                return True
            time.sleep(.25)
        return False

    try:
        yield reserve
    finally:
        if child is not None and child.poll() is None:
            # The runtime owns the file while its server lock is held.
            if rt.INFO.exists() and a.read(rt.INFO).get("owner")==child.pid:
                rt.INFO.unlink(missing_ok=True)
            child.wait(timeout=25)


def seal(batch, home):
    """Freeze the authorization and all source pins once, before reserving a worker."""
    a.validate(batch)
    a.require(home.resolve()==home.absolute() and home.name==batch["batch"],"invalid batch path")
    home.mkdir(parents=True,exist_ok=True,mode=0o700)
    dest = home/"batch.json"
    if dest.exists():
        a.require(a.read(dest)==batch,"batch ID already bound")
    else:
        rt.save(dest,batch)
    return digest(batch)


def get_answer(rev, receipt):
    """Validate attempt lineage and extract a diff, without executing any draft here."""
    a.require(receipt["attempts"] in (1,2) and receipt["summary"]["revision"]==rev,
              "unbound attempt")
    attempts = []
    code = None
    for n in range(1,receipt["attempts"]+1):
        row = a.read(rt.STATE/"attempts"/("job-"+rev)/(str(n)+".json"))
        b = row["binding"]
        a.require(row["state"]=="answered" and b["revision"]==rev and b["run"]=="job-"+rev and b["attempt"]==n
                  and b["model"]=="30b" and row["content_hash"]==digest(row["response"]),
                  "invalid attempt receipt")
        code = extract(row["response"])
        attempts.append(dict(attempt=n,hash=row["content_hash"],metrics=row["metrics"],
                             started=row["started"],run=b["run"]))
    if receipt["summary"]["status"]=="offered":
        a.require(code and digest(code)==receipt["hash"],"answer hash mismatch")
    else:
        code = None
    return code,attempts


def _draft(job, arm, batch, check):
    spec = job["spec"]
    policy = dict(runtime=batch["runtime"],arm=arm,source=batch["version"] if batch["trial"]
                  else digest(spec),checks=digest(spec["cases"]))
    coach = a.coach(batch["bundle"],spec) if arm=="assisted" else None
    check()
    rev = dispatch.prepare(spec,policy=policy)
    summary = dispatch.run(rev,policy=policy,authorize=check,coach=coach)
    dest = dispatch.directory("direct",rev)
    result = a.read(dest/"result.json")
    code,attempts = get_answer(rev,result)
    diff = "".join(difflib.unified_diff(spec["source"].splitlines(True),
        (code or "").splitlines(True),fromfile="original",tofile="candidate"))
    return dict(revision=rev,summary=summary,attempts=attempts,hash=result["hash"],
                diff=diff if code else "", failure=None if code else "failed visible checks")


def _fixed(job, index):
    if job["kind"]=="room":
        return a.script_plan(job)
    return index["reader" if job["kind"]=="replay" else "groups"]


def verify_result(row,pin,job):
    a.require(row["batchPin"]==pin and row["job"]==job["id"] and
              row["revision"]==digest([pin,job,row["kind"],row["output"]]),"changed result")


@contextmanager
def record_interruption(home, name, approved, box):
    """Persist one inspectable stop per batch and cause. No exception text is sent."""
    try:
        yield
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
        stopped = (home/"STOP").exists() or (home.parent.parent/"STOP").exists()
        state = "stopped" if stopped else "needs-review"
        # Different read errors after the same interrupted operation are one incident.
        ref = digest([approved, state])
        summary = box.flush(name, "drain")
        if not stopped:
            # Separate alerts cannot fill the ten review slots or hide behind a full inbox.
            alerts = Inbox(home.parent.parent/"alerts.sqlite",limit=1024)
            alerts.record(name,"incident-"+ref[:16],ref,"critical")
            alerts.flush(name,"critical")
        rt.save(home/"status.json",dict(batch=name,state=state,reference=ref,digest=summary))
        raise


def run(home, approved, source_pin, *, index=None, start=False, limit=10):
    """Caller supplies a freshly computed source_pin(), never a worker-controlled command."""
    with rt.lock("v2-controller"), capacity(start) as reserve:
        batch = a.read(home/"batch.json")
        a.require(approved==digest(batch) and home.name==batch["batch"],"approval mismatch")
        routes = a.validate(batch)
        name = batch["batch"]
        box = Inbox(home.parent.parent/"inbox.sqlite",limit)
        with record_interruption(home,name,approved,box):
            return _process(home,batch,approved,source_pin,index,reserve,routes,box)


def _process(home,batch,approved,source_pin,index,reserve,routes,box):
    name=batch["batch"]
    def check():
        a.guard(batch,approved,home,source_pin)
    finished, deferred = [], []
    cause = "exhausted"
    # CPU-only operations do not wait for training or an unavailable slot.
    order = sorted(batch["jobs"],key=lambda j:routes[j["id"]]=="draft")
    for job in order:
        key = job["id"]
        target = home/"results"/(key+".json")
        if (home/"DRAIN").exists() or (home/"STOP").exists() or (home.parent.parent/"STOP").exists():
            cause = "drain"
            break
        check()
        if target.exists():
            row = a.read(target,8_000_000)
            verify_result(row,approved,job)
        else:
            if box.full():
                cause="capacity"
                break
            route = routes[key]
            begin = time.time()
            if route=="draft" and not reserve():
                deferred.append(key)
                continue
            # Write the intended operation before there is an external effect.
            intent = home/"intent"/(key+".json")
            operation = dict(job=key,source=digest(job),approval=approved)
            if intent.exists():
                a.require(a.read(intent)==operation,"changed operation")
            else:
                rt.save(intent,operation)
            check()
            if route=="refer":
                output,kind = job["missing"],"decision"
            elif route=="script":
                output,kind = _fixed(job,index),"report"
            else:
                arms=["plain"]
                if batch["trial"]:
                    arms=["plain","assisted"]
                    if int(key[1:])%2==0:
                        arms.reverse()
                output={arm:_draft(job,arm,batch,check) for arm in arms}
                primary="assisted" if batch["trial"] else "plain"
                kind="offer" if output[primary]["summary"]["status"]=="offered" else "decision"
            check()
            row=dict(batchPin=approved,job=key,kind=kind,output=output,
                     revision=digest([approved,job,kind,output]),started=begin,finished=time.time())
            rt.save(target,row)
        check()
        box.record(name,key,row["revision"],row["kind"])
        finished.append(key)
    if deferred and cause=="exhausted":
        cause="deferred"
    summary = box.flush(name,cause if cause!="deferred" else "drain")
    status=dict(batch=name,finished=finished,deferred=deferred,state=cause,
                digest=summary or next((x for x in reversed(box.digests()) if x["batch"]==name),None))
    rt.save(home/"status.json",status)
    return status


def inventory_pin(index):
    return {name:a.file_pin(rt.ROOT/name) for name in index["sources"]}


def sources(jobs, trial=False):
    """Pin public sources separately from the inventory itself."""
    index=None
    if any(j["kind"] in ("inventory","replay") for j in jobs):
        from .inventory import build
        index=build(rt.ROOT)
        a.require(not index["exceptions"] and index["groups"] and index["reader"],
                  "reconcile source exceptions")
    def pin():
        pins = inventory_pin(index) if index is not None else {}
        if index is not None:
            a.require(pins==index["sources"],"inventory drift")
            pins["inventory_revision"]=index["revision"]
        if trial:
            for module in ("trialcases","trial"):
                pins[module]=a.file_pin(Path(__file__).with_name(module+".py"))
        return digest([jobs,pins])
    return index,pin


def batch_path(name,trial=False):
    a.require(a.ID.fullmatch(name),"invalid batch")
    return a.HOME/("trial" if trial else "offline")/"batches"/name


def main():
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    commands=p.add_subparsers(dest="command",required=True)
    prepare=commands.add_parser("prepare")
    prepare.add_argument("batch")
    prepare.add_argument("input",type=Path,help="reviewed JSON array of disposable jobs")
    prepare.add_argument("--expires",required=True,help="ISO instant with offset")
    launch=commands.add_parser("run")
    launch.add_argument("batch")
    launch.add_argument("--approve",required=True,help="exact reviewed manifest SHA-256")
    launch.add_argument("--start-worker",action="store_true")
    for cmd in ("drain","stop","resume","status"):
        commands.add_parser(cmd).add_argument("batch")
    commands.add_parser("inbox")
    commands.add_parser("alerts")
    acknowledge=commands.add_parser("ack-alert")
    acknowledge.add_argument("batch")
    acknowledge.add_argument("revision")
    review=commands.add_parser("review")
    review.add_argument("batch")
    review.add_argument("job")
    review.add_argument("revision")
    review.add_argument("decision",choices=("accept","return"))
    opts=p.parse_args()
    if opts.command in ("inbox","alerts"):
        print(json.dumps(Inbox(a.HOME/"offline"/(opts.command+".sqlite")).pending()))
        return
    if opts.command=="ack-alert":
        alerts=Inbox(a.HOME/"offline/alerts.sqlite")
        print(alerts.review(opts.batch,"incident-"+opts.revision[:16],opts.revision,"return","lead"))
        return
    home=batch_path(opts.batch)
    if opts.command=="prepare":
        jobs=a.read(opts.input)
        index,pin=sources(jobs)
        batch=a.create(opts.batch,jobs,opts.expires,pin())
        with rt.lock("v2-controller"):
            print(json.dumps(dict(approval=seal(batch,home),routes=a.validate(batch))))
        return
    batch=a.read(home/"batch.json")
    if opts.command=="run":
        index,pin=sources(batch["jobs"])
        print(json.dumps(run(home,opts.approve,pin,index=index,start=opts.start_worker)))
    elif opts.command=="status":
        print(json.dumps(a.read(home/"status.json") if (home/"status.json").exists()
                         else dict(batch=opts.batch,state="no completed pass")))
    elif opts.command=="review":
        a.require(a.ID.fullmatch(opts.job),"invalid job")
        job=next(j for j in batch["jobs"] if j["id"]==opts.job)
        row=a.read(home/"results"/(opts.job+".json"),8_000_000)
        verify_result(row,digest(batch),job)
        if opts.decision=="accept":
            _,pin=sources(batch["jobs"])
            a.guard(batch,digest(batch),home,pin)
        box=Inbox(home.parent.parent/"inbox.sqlite")
        print(box.review(opts.batch,opts.job,opts.revision,opts.decision,"lead"))
    elif opts.command=="resume":
        with rt.lock("v2-controller"):
            for flag in ("STOP","DRAIN"):
                (home/flag).unlink(missing_ok=True)
    else:
        (home/opts.command.upper()).touch()


if __name__=="__main__":
    main()
