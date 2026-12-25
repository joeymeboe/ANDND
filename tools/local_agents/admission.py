"""V2 approved inputs. A digest authorizes only this offline batch, never project writes."""
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
from pathlib import Path
import sys

from . import dispatch, routing, runtime as rt
from .inbox import ID
from .proposals import digest

HOME = rt.DATA / "v2"
SECRET = re.compile(r"(?i)(?:\bsk-[\w-]{12}|BEGIN .*PRIVATE KEY|password\s*[:=]|"
                    r"api[_-]?key\s*[:=]|bearer +\S|[/\\]private[/\\]|"
                    r"\b(?:hidden_cases|holdouts|player_speech)\b)")
ROOM = ["build", "compare", "visit", "render", "inspect"]
LIMIT = 10


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path, limit=2_000_000):
    path = Path(path).absolute()
    require(path.resolve(strict=True) == path and path.is_file(), "unsafe source path")
    require(path.stat().st_size <= limit, "oversized manifest")
    return json.loads(path.read_bytes())


def file_pin(path):
    path = path.absolute()
    require(path.resolve(strict=True) == path and path.is_file(), "unsafe pin")
    return sha256(path.read_bytes()).hexdigest()


def runtime_pin():
    names = ("admission", "routing", "dispatch", "runtime", "isolate", "proposals","tasks",
             "versions", "supervisor", "inbox", "inventory")
    ledger = [rt.ROOT/"tools/handoff.py", *sorted((rt.ROOT/"tools/handoffs").glob("*.py"))]
    return digest([sys.version,rt.MODELS["30b"][1],
                   [file_pin(path) for path in ledger],
                   {name:file_pin(Path(__file__).with_name(name+".py")) for name in names}])


def scope(source, holds, *, approved, writer, version, current, occupied=False,
          dependencies=True, recipient="local", dual=False, linked=True):
    """Conservative policy. A successful check never substitutes for a real ledger grant."""
    require(linked and approved and writer == "local" and recipient == writer,
            "unapproved scope, role or offer")
    require(dependencies and not occupied and version and version == current,
            "conflicting path, prerequisite or version")
    require(not source.startswith("spells/") or dual, "dual acceptance required")
    keys = {"*", "roadmap/39", "local-agents-v2/root", source}
    if "/" in source:
        plan, node = source.rsplit("/",1)
        keys.add(plan+"/root")
        parts = node.split(".")
        keys.update(plan+"/"+".".join(parts[:i]) for i in range(1,len(parts)))
    require(not keys.intersection(holds), "held scope")


def script_plan(job):
    require(job["kind"] == "room" and set(job)=={"id","kind","done"}
            and isinstance(job["done"],list) and all(x in ROOM for x in job["done"]),
            "unknown room operation")
    return routing.pending_steps({"steps":ROOM,"done":job["done"]})


def packet(job):
    require(isinstance(job, dict) and ID.fullmatch(job.get("id","")), "job ID")
    route = routing.suggest_route(job)
    kind = job.get("kind")
    if route == "draft":
        require(set(job)=={"id","kind","language","spec"} and kind=="function"
                and job["language"]=="python", "invalid draft route")
        spec = job["spec"]
        dispatch.validate(spec)
        require(spec["model"]=="30b", "only approved model")
        visible = spec["brief"] + "\n" + spec["source"]
        # A byte is a conservative upper bound for a BPE token. Reserve template,
        # instructions, optional helper/correction and 500 generated tokens.
        require(len(visible.encode())<=1900 and not SECRET.search(visible)
                and not SECRET.search(spec["function"]+" "+spec["task"]),
                "unsafe or oversized input")
    elif route == "script" and kind=="room":
        script_plan(job)
    elif route == "script":
        require(kind in ("inventory","replay") and set(job)=={"id","kind"}, "script scope")
    else:
        require(kind in ("room","subject") and set(job)=={"id","kind","missing"}
                and job["missing"]=={"room":"outline","subject":"authority"}[kind],
                "undocumented exception")
    return route


def active_bundle():
    bundle = read(rt.STATE/"active.json")["current"]
    dispatch.verify_bundle(bundle)
    return bundle


def validate(batch):
    require(set(batch)=={"batch","expires","jobs","reviewer","scope","version","bundle",
                         "source","trial","runtime"} and batch["scope"]=="disposable"
            and batch["reviewer"]=="lead" and ID.fullmatch(batch["batch"]),
            "batch scope")
    require(datetime.fromisoformat(batch["expires"])>datetime.now(timezone.utc),
            "grant expired")
    require(batch["source"] in ("local-agents-v2/4.2","local-agents-v2/2.2")
            and type(batch["trial"]) is bool and batch["trial"]==(batch["source"]=="local-agents-v2/4.2"),
            "unrecognized authority")
    require(batch["runtime"]==runtime_pin() and batch["bundle"]==active_bundle(),
            "environment changed")
    require(isinstance(batch["jobs"],list) and 0<len(batch["jobs"])<=LIMIT,"batch limit")
    require(isinstance(batch["version"],str) and re.fullmatch("[a-f0-9]{64}",batch["version"]),
            "unbound source")
    jobs = {}
    seen = set()
    for job in batch["jobs"]:
        route = packet(job)
        key = digest({k:v for k,v in job.items() if k!="id"})
        require(key not in seen and job["id"] not in jobs,"duplicate operation or ID")
        seen.add(key)
        jobs[job["id"]]=route
    return jobs


def create(name, jobs, expires, source_pin, trial=False):
    batch = dict(batch=name,jobs=jobs,expires=expires,scope="disposable",reviewer="lead",
                 runtime=runtime_pin(),bundle=active_bundle(),version=source_pin,trial=trial,
                 source="local-agents-v2/4.2" if trial else "local-agents-v2/2.2")
    validate(batch)
    return batch


def guard(batch, pin, home, source_pin):
    require(digest(batch)==pin and read(home/"batch.json")==batch,"manifest changed")
    require(not (home/"STOP").exists() and not (home.parent.parent/"STOP").exists(),"stopped")
    require(batch["bundle"] == active_bundle() and batch["runtime"]==runtime_pin(),
            "environment changed")
    require(datetime.fromisoformat(batch["expires"])>datetime.now(timezone.utc),"grant expired")
    holds = dispatch.ledger(rt.ROOT, "mine",agent="lead")["holds"]
    require(not ({"local-agents-v2/1","local-agents-v2/2","local-agents-v2/3"} & holds.keys()),
            "held prerequisite")
    if any(j["kind"] in ("inventory","replay") for j in batch["jobs"]):
        require(not any(k=="roadmap/1" or k.startswith("spells/") for k in holds),
                "held spell source")
    scope(batch["source"],holds,approved=True,writer="local",version=batch["version"],
          current=source_pin())


def coach(bundle, spec):
    """Only visible source informs assistance. Checks, answers and private records stay out."""
    lines = spec["source"].splitlines()
    start = next((i for i,line in enumerate(lines,1) if line.startswith("def ")),None)
    if not start:
        raise ValueError("expected a function")
    selection = dispatch.helper(bundle,"2.1",dict(summary=dict(file="draft.py",line=start),
        index=[dict(path="draft.py",start=start,end=len(lines))],budget=48))
    require(selection==[start,len(lines)],"ambiguous or long source")
    def assist(prompt, previous):
        if previous is None:
            return (prompt + "\nEdit just the indicated function, lines %d-%d. " % tuple(selection)
                    + "Check ordering, repeated values, missing data and field scope. "
                    "Use fresh local containers, preserve inputs, and return only the function.")
        return prompt + "\nReview the contract again, including edge cases. Return code only."
    return assist
