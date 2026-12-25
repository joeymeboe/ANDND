"""Same-turn checkpoints. Only counts from this Codex thread and the offline batch."""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import time
from uuid import UUID

from . import admission as a, runtime as rt, supervisor as s
from .batch_admin import load, digest
from .coordinator_usage import worker

STEPS = ("start", "direct", "local")


def snapshot():
    thread = str(UUID(os.environ["CODEX_THREAD_ID"]))
    sessions = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex") / "sessions"
    path, = sessions.glob("*/*/*/*-" + thread + ".jsonl")
    last = None
    with path.open("rb") as stream:
        if path.stat().st_size > 2_000_000:
            stream.seek(-2_000_000, 2)
            stream.readline()
        for line in stream:
            if b'"token_usage_record"' not in line or not line.endswith(b"\n"):
                continue
            event = json.loads(line)
            if event["type"] == "token_usage_record":
                last = event
    a.require(last is not None, "no local response telemetry")
    record = last["payload"]
    at = time.time()
    age = at - datetime.fromisoformat(last["timestamp"]).timestamp()
    a.require(record["thread_id"] == thread and 0 <= age < 30, "stale response telemetry")
    return dict(turn=record["turn_id"], model=record["model"], at=at, usage=record["turn_token_usage"])


def counts(usage):
    cached = usage["cached_input_tokens"]
    fresh = usage["input_tokens"] - cached
    output = usage["output_tokens"]
    a.require(min(cached, fresh, output) >= 0 and cached + fresh + output == usage["total_tokens"],
              "invalid counter")
    return dict(cached=cached, uncached=fresh, output=output)


def delta(before, after):
    a.require(all(before[k] == after[k] for k in ("turn", "model")) and before["at"] <= after["at"],
              "incomparable checkpoints")
    start, end = counts(before["usage"]), counts(after["usage"])
    net = {k: end[k] - start[k] for k in start}
    a.require(min(net.values()) >= 0 and net["output"] > 0, "incomplete counters")
    return dict(**net, elapsed=round(after["at"] - before["at"], 2))


def mark(home, step):
    path = home / "admin" / "meter.json"
    with rt.lock("v2-controller"):
        marks = a.read(path) if path.exists() else {}
        if step in marks:
            return
        a.require(set(marks) == set(STEPS[:STEPS.index(step)]), "out of order")
        if step != "start":
            a.require((path.parent / (step + "-closed.json")).exists(), "review pending")
        marks[step] = snapshot()
        if step != "start":
            delta(marks[STEPS[STEPS.index(step)-1]], marks[step])
        rt.save(path, marks)


def compare(home):
    base = home / "admin"
    marks = a.read(base / "meter.json")
    batch, pack = load(home)
    scope = digest([digest(batch),pack])
    measured = worker(home.name)
    a.require(marks["direct"]["at"] <= measured["start"] <= measured["end"] <= marks["local"]["at"],
              "worker outside measured interval")
    result = dict(setup=counts(marks["start"]["usage"]), observations=sum(len(c["rows"]) for c in pack),
                  jobs=len(pack), scope=scope, model=marks["start"]["model"])
    for prior, arm in zip(STEPS, STEPS[1:]):
        report = a.read(base / (arm + ".json"))
        decision = a.read(base / (arm + "-closed.json"))
        rows = report["rows"]
        a.require(report["scope"] == scope and report["arm"] == arm and
                  decision["review"] == digest(report) and
                  [(r["id"],r["count"]) for r in rows] == [(c["id"],len(c["rows"])) for c in pack],
                  "stale results")
        passed = [r for r in rows if decision["actions"][r["id"]] == "accept"]
        a.require(all(r["issue"] is None for r in passed), "unresolved result")
        repaired = {}
        path = base / (arm + "-repair.json")
        if path.exists():
            repair = a.read(path)
            codes = a.read(base / (arm + "-replacement.json"))
            repaired = {r["id"]:r["count"] for r in rows if decision["actions"][r["id"]] == "return"}
            a.require(repair == dict(review=decision["review"], rows=repaired, code=digest(codes))
                      and set(codes) == set(repaired), "stale repair")
        result[arm] = dict(**delta(marks[prior],marks[arm]), passed=len(passed),
                           matched=sum(r["count"] for r in passed), repaired=repaired,
                           final=sum(r["count"] for r in passed) + sum(repaired.values()))
        if arm == "local":
            a.require(sum(r["tokens"] for r in rows) == measured["tokens"], "worker token mismatch")
            result["worker"] = dict(tokens=measured["tokens"], calls=measured["calls"],
                                    first=sum(r["calls"]==1 for r in passed),
                                    elapsed=round(measured["end"]-measured["start"], 2))
    direct, local = result["direct"], result["local"]
    result["equal_without_repairs"] = result["jobs"] == direct["passed"] == local["passed"]
    result["equal_coverage"] = result["observations"] == direct["final"] == local["final"]
    if result["equal_coverage"]:
        result["local_minus_direct"] = {k:round(local[k]-direct[k],2)
                                       for k in ("uncached","output","cached","elapsed")}
    rt.save(base / "comparison.json",result)
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("batch")
    cli.add_argument("step", choices=(*STEPS, "report"))
    args = cli.parse_args()
    home = s.batch_path(args.batch)
    if args.step == "report":
        print(json.dumps(compare(home)))
    else:
        mark(home, args.step)
        print("Recorded",args.step)
