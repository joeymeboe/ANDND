"""Offline V2 administration for public JSON observation packs. No live queue."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

from . import admission as a, runtime as rt, supervisor as s
from .inbox import Inbox
from .isolate import evaluate
from .proposals import digest


def compile_jobs(pack):
    jobs = []
    for case in pack:
        key, rows, expected = case["id"], case["rows"], case["expected"]
        a.require(set(case) == {"id", "brief", "rows", "expected"} and
                  len(rows) == len(expected) > 6 and len(set(map(digest, rows))) == len(rows),
                  "incomplete or duplicate observations")
        name = key.replace("-", "_")
        brief = ("Map data (list of rows) to a list of predictions, one per row in order. "
                 "Keep nested outputs together. Return [] for empty input. " + case["brief"])
        spec = dict(task="predict-" + key, model="30b", function=name, brief=brief,
                    source=f"def {name}(data):\n    pass\n",
                    cases=[[[], []], [rows[:3], expected[:3]]])
        job = dict(id=key, kind="function", language="python", spec=spec)
        a.require(a.packet(job) == "draft", "unexpected route")
        jobs.append(job)
    return jobs


def prepare(home, pack):
    jobs = compile_jobs(pack)
    _, pin = s.sources(jobs)
    expires = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    with rt.lock("v2-controller"):
        path = home / "batch.json"
        batch = (a.read(path) if path.exists() else a.create(home.name, jobs, expires, pin()))
        a.require(batch["jobs"] == jobs and batch["version"] == pin(), "changed jobs")
        private = home / "admin" / "pack.json"
        if private.exists():
            a.require(digest(a.read(private)) == digest(pack), "changed observations")
        else:
            a.require(not path.exists(), "existing batch without frozen observations")
            rt.save(private, pack)
        frozen = private.with_name("scope.json")
        scope = digest([digest(batch), pack])
        if frozen.exists():
            a.require(a.read(frozen) == scope, "changed scope")
        else:
            a.require(not path.exists(), "cannot retroactively seal a batch")
            rt.save(frozen, scope)
        token = s.seal(batch, home)
    return dict(approval=token, scope=scope, ids=[j["id"] for j in jobs],
                observations=sum(len(c["rows"]) for c in pack), reserved=sum(len(c["rows"])-3 for c in pack))


def grade(code, spec, case):
    if not code:
        return "no offer"
    try:
        # Recheck both the visible and independent lists. No draft runs in the parent.
        empty, seed, actual = evaluate(code, spec["function"], [[], case["rows"][:3], case["rows"][3:]])
        if digest([empty, seed]) != digest([[], case["expected"][:3]]):
            return "seed mismatch"
        if type(actual) is not list or len(actual) != len(case["rows"]) - 3:
            return "row count"
        for i, value in enumerate(actual, 3):
            if digest(value) != digest(case["expected"][i]):
                return dict(row=i, input=case["rows"][i], expected=case["expected"][i],
                            actual=json.dumps(value)[:100])
    except (ValueError, TypeError, RecursionError):
        return "isolation or invalid output"
    return None


def load(home):
    batch = a.read(home / "batch.json")
    pack = a.read(home / "admin" / "pack.json")
    a.require(a.read(home / "admin" / "scope.json") == digest([digest(batch),pack]), "changed pack")
    a.require(compile_jobs(pack) == batch["jobs"] and not batch["trial"], "changed scope")
    return batch, pack


def screen(home, arm, direct=None):
    a.require(not (home / "admin" / (arm + "-closed.json")).exists(), "review already closed")
    batch, pack = load(home)
    pin = digest(batch)
    if arm == "direct":
        a.require(set(direct) == {job["id"] for job in batch["jobs"]}, "incomplete direct set")
    rows, samples = [], {}
    for i, (job, case) in enumerate(zip(batch["jobs"], pack, strict=True)):
        key = job["id"]
        revision, calls, tokens = None, 0, 0
        if arm == "direct":
            code = direct[key]
        else:
            row = a.read(home / "results" / (key + ".json"), 8_000_000)
            s.verify_result(row, pin, job)
            revision = row["revision"]
            result = row["output"]["plain"]
            rev = result["revision"]
            raw = a.read(s.dispatch.directory("direct", rev) / "result.json")
            code, attempts = s.get_answer(rev, raw)
            a.require(digest(code) == result["hash"] and attempts == result["attempts"] and
                      (code is not None) == (row["kind"] == "offer"), "inconsistent receipt")
            calls = len(attempts)
            tokens = sum(x["metrics"]["usage"]["total_tokens"] for x in attempts)
        issue = grade(code, job["spec"], case)
        rows.append(dict(id=key, revision=revision, code=digest(code), issue=issue,
                         count=len(case["rows"]), calls=calls, tokens=tokens))
        if i in (0, len(pack)-1) or issue:
            samples[key] = (code or "")[:650]
    report = dict(arm=arm, scope=digest([pin, pack]), rows=rows)
    folder = home / "admin"
    if arm == "direct":
        rt.save(folder / ("direct-" + digest(report) + ".json"), direct)
    rt.save(folder / (arm + ".json"), report)
    return dict(review=digest(report), passed=sum(r["issue"] is None for r in rows),
                issues={r["id"]:r["issue"] for r in rows if r["issue"]}, samples=samples)


def decisions(report, review, returned):
    a.require(digest(report) == review, "stale review")
    keys = {r["id"] for r in report["rows"]}
    a.require(returned <= keys and all(r["issue"] is None or r["id"] in returned
                                      for r in report["rows"]), "unresolved failure")
    return {r["id"]: "return" if r["id"] in returned else "accept" for r in report["rows"]}


def close(home, arm, review, returned):
    folder = home / "admin"
    batch, pack = load(home)
    report = a.read(folder / (arm + ".json"))
    actions = decisions(report, review, returned)
    pin = digest(batch)
    a.require(report["arm"] == arm and report["scope"] == digest([pin, pack]), "changed observations")
    receipt = dict(review=review, actions=actions)
    dest = folder / (arm + "-closed.json")
    if dest.exists():
        a.require(a.read(dest) == receipt, "decision already recorded")
        return receipt
    if arm == "local":
        # Only acknowledge the exact screened revisions after explicit lead review.
        box = Inbox(home.parent.parent / "inbox.sqlite")
        _, source = s.sources(batch["jobs"])
        a.guard(batch, pin, home, source)
        for job, verdict in zip(batch["jobs"], report["rows"], strict=True):
            row = a.read(home / "results" / (job["id"] + ".json"), 8_000_000)
            s.verify_result(row, pin, job)
            a.require(row["revision"] == verdict["revision"] and verdict["id"] == job["id"],
                      "changed revision")
        for row in report["rows"]:
            box.review(home.name, row["id"], row["revision"], actions[row["id"]], "lead")
        a.require(not any(r["batch"] == home.name for r in box.pending()), "incomplete review")
    else:
        codes = a.read(folder / ("direct-" + review + ".json"))
        a.require(all(digest(codes[r["id"]]) == r["code"] for r in report["rows"]), "changed direct")
    rt.save(dest, receipt)
    return receipt


def repair(home, arm, review, codes):
    """Grade coordinator replacements separately. Never change the worker's score."""
    folder = home / "admin"
    batch, pack = load(home)
    report = a.read(folder / (arm + ".json"))
    actions = a.read(folder / (arm + "-closed.json"))
    a.require(review == actions["review"] == digest(report) and
              report["scope"] == digest([digest(batch), pack]), "stale repair")
    failed = {k for k,v in actions["actions"].items() if v == "return"}
    a.require(failed and set(codes) == failed, "repair returned items only")
    rows = {}
    for job, case in zip(batch["jobs"], pack, strict=True):
        key = job["id"]
        if key in codes:
            issue = grade(codes[key], job["spec"], case)
            a.require(issue is None, f"repair failed for {key}: {issue}")
            rows[key] = len(case["rows"])
    record = dict(review=review, rows=rows, code=digest(codes))
    dest = folder / (arm + "-repair.json")
    if dest.exists():
        a.require(a.read(dest) == record, "repair already recorded")
    else:
        rt.save(folder / (arm + "-replacement.json"), codes)
        rt.save(dest, record)
    return rows

def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("batch")
    sub = cli.add_subparsers(dest="op", required=True)
    sub.add_parser("prepare")
    for op in ("screen", "close", "repair"):
        cmd = sub.add_parser(op)
        cmd.add_argument("arm", choices=["direct","local"])
        if op in ("close", "repair"):
            cmd.add_argument("--review", required=True)
        if op == "close":
            cmd.add_argument("--return-id", action="append", default=[])
    args = cli.parse_args()
    home = s.batch_path(args.batch)
    if args.op == "prepare":
        result = prepare(home, json.load(sys.stdin))
    elif args.op == "screen":
        with rt.lock("v2-controller"):
            result = screen(home, args.arm, json.load(sys.stdin) if args.arm == "direct" else None)
    elif args.op == "repair":
        with rt.lock("v2-controller"):
            result = repair(home, args.arm, args.review, json.load(sys.stdin))
    else:
        with rt.lock("v2-controller"):
            receipt = close(home, args.arm, args.review, set(args.return_id))
            result = dict(accepted=list(receipt["actions"].values()).count("accept"),
                          returned=args.return_id)
    print(json.dumps(result, separators=(",",":")))


if __name__ == "__main__":
    main()
