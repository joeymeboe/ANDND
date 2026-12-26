"""One local inbox for Chat 4, with a restartable checkpoint for Chat 1.

No app credentials or commands come from project data. A Chat 1 turn supplies
live readings and uses the Codex thread tool. A response is never approval here.
"""
import argparse
import ast
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import runpy
import tempfile
from datetime import datetime
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
HOME = ROOT / "private/universal-effects-night"
BASE = ROOT / "evidence/production/universal-effects/r1"
RESERVE = HOME / "RESERVE"
INBOX = HOME / "reviews"
PRIORITY = ("4.1", "2.4", "2.6", "5.1", "2.5", "2.7", "5.3", "7.2", "6.1", "5.5")
PHASES = {"source", "results", "inventory", "independent", "journey"}
DENVER = ZoneInfo("America/Denver")
STATIC_PROBES = {"7.1/switch.md": "switch_check.py", "7.1/fields.md": "conservation.py",
                 "7.2/store.md": "decision_store.py", "7.2/reply.md": "decision_race.py"}


def now():
    return datetime.now(DENVER).strftime("%Y-%m-%d %H:%M:%S %Z")


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as f:
        json.dump(data, f, sort_keys=True, indent=2)
        f.write("\n")
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def read(path):
    return json.loads(path.read_bytes())


def guard(left):
    if left is None or not 0 <= left <= 100 or left <= 30:
        HOME.mkdir(parents=True, exist_ok=True)
        try:
            with RESERVE.open("x") as out:
                out.write(f"{now()} Weekly remaining {left}. No automatic restart.\n")
        except FileExistsError:
            pass
    return RESERVE.exists() or (HOME / "PAUSE").exists()


def evidence(name):
    path = BASE / name
    if (not re.fullmatch(r"[A-Za-z0-9._/-]+\.(md|json)", name)
            or path.resolve() != path or not path.is_relative_to(BASE)):
        raise ValueError("Invalid evidence path")
    return path


def identity(name):
    path = evidence(name)
    return sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def schedule():
    return runpy.run_path(str(ROOT / "tools/universal_effects/next_work.py"))["inspect"]()


def priority(k):
    return (PRIORITY.index(k) if k in PRIORITY else len(PRIORITY), k)


def plan(report, rows, reviewer):
    """A changed input, failed decision or untriaged answer takes precedence over idle."""
    tasks = report["review"] + report["ready"]
    ready = sorted(report["ready"], key=priority)
    open_rows = [r for r in rows if not r.get("closed")]
    seen = {t for r in open_rows for t in r["tasks"]}
    unsent = sorted(set(report["review"]) - seen, key=priority)
    pending, inspect, retry, active = [], [], [], []
    for r in open_rows:
        if not set(r["tasks"]) <= set(tasks):
            inspect.append([r["id"], "schedule changed, reconcile before sending"])
        elif any(identity(file) != value for file, value in r["inputs"].items()):
            inspect.append([r["id"], "input changed"])
        elif all(identity(name) for name in r["outputs"]):
            inspect.append([r["id"], "read decision and compare exact scope"])
        elif r["state"] == "sending":
            inspect.append([r["id"], "reconcile send with actual thread"])
        elif r["state"] == "queued":
            pending.append(r)
        elif reviewer == "idle":
            if r["attempts"] < 3:
                retry.append(r)
            else:
                inspect.append([r["id"], "check failure and isolate exact outstanding issue"])
        else:
            active.append(r["id"])
    # Work on independent ready tasks while reviews run. Never message a busy chat.
    queue = sorted(retry + pending, key=lambda r: min(map(priority, r["tasks"])))
    send = queue[0]["id"] if queue and reviewer == "idle" and not inspect else None
    return dict(accepted=report["accepted"], total=report["nodes"], ready=ready,
                toQueue=unsent, examine=inspect, active=active, dispatch=send,
                waitingReviews=[r["id"] for r in queue], waiting=len(report["waiting"]),
                developmentOnly=report.get("developmentOnly", {}),
                unresolved=report["holds"], missing=report["missingReviewNotes"],
                unlocks=report["wouldUnlockAlone"], joint=report["jointPrerequisites"],
                complete=not open_rows and report["accepted"] == report["nodes"],
                checkBlockers=not (tasks or open_rows) and bool(report["holds"]))


def inspect_probe(note, path):
    """Catch typos before the independent review. Never load the named tool."""
    if path.resolve(strict=True) != path or path.stat().st_nlink != 1:
        raise ValueError("Unexpected source alias")
    raw = path.read_bytes()
    if sha256(raw).hexdigest() not in note:
        raise ValueError("Probe bytes differ from the proposed source")
    ast.parse(raw.decode("utf-8"), filename=path.name)


def packet(args, report):
    tasks = args.tasks.split(",")
    if not tasks or len(set(tasks)) != len(tasks) or set(tasks) - set(report["review"] + report["ready"]):
        raise ValueError("Every task must have met its prerequisites and need a decision")
    if args.phase == "source" and "2.4" in tasks and "4.1" not in tasks:
        raise ValueError("Include measurements with the quoted offer")
    pins = {name: identity(name) for name in args.inputs}
    if not all(pins.values()) or any(identity(p) for p in args.outputs):
        raise ValueError("Missing evidence or existing decision. Reconcile first.")
    for note, name in STATIC_PROBES.items():
        if note in pins:
            inspect_probe(evidence(note).read_text(), Path(__file__).resolve().with_name(name))
    data = dict(tasks=tasks, phase=args.phase, inputs=pins, outputs=args.outputs)
    key = sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:24]
    return dict(data, id=key, state="sent" if args.sent else "queued",
                attempts=int(args.sent), created=now())


def message(r):
    missing = ", ".join(o for o in r["outputs"] if not identity(o))
    inputs = ", ".join(f"{f} {v}" for f, v in r["inputs"].items())
    return ("Joey authorized #74 independent verification only in this existing Chat 4. "
            "Read AGENTS.md, tools/universal_effects/overnight.md and mine. Check weekly usage and "
            "the shared RESERVE before work. Stop at 30% remaining or unavailable after retry. "
            "No delegation, implementation, unapproved execution, retired code, gameplay, provider, "
            "player data, services or delivery. Batch universal-effects-night, role chat4. "
            f"Review {r['id']} {r['phase']} for {', '.join(r['tasks'])}. "
            f"Use evidence/production/universal-effects/r1/ with inputs {inputs}. "
            f"Write only outstanding decisions {missing}. "
            "Verify the specified scope, author, inputs and cases independently. Preserve prior decisions. "
            "If returning, record the smallest concrete failing example. "
            + ("Resume only the unfinished decision. " if r["attempts"] else "")
            + ("Concentrate on the first missing decision and record that before proceeding." if r["attempts"] > 1 else ""))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--left", type=int, required=True, help="fresh weekly remaining, -1 if unavailable after retry")
    parser.add_argument("--reviewer", choices=["active", "idle", "unknown"], default="unknown")
    subs = parser.add_subparsers(dest="action", required=True)
    p = subs.add_parser("queue")
    p.add_argument("phase", choices=sorted(PHASES))
    p.add_argument("tasks")
    p.add_argument("--inputs", nargs="+", required=True)
    p.add_argument("--outputs", nargs="+", required=True)
    p.add_argument("--sent", action="store_true", help="register a confirmed earlier send")
    for name in ("sent", "close", "unsent"):
        p = subs.add_parser(name)
        p.add_argument("id")
        if name != "sent":
            p.add_argument("reason")
    for name in ("status", "dispatch", "stop-check"):
        subs.add_parser(name)
    args = parser.parse_args()
    if guard(args.left):
        return {"paused": True, "reserve": RESERVE.exists()}
    # This is the Linux desktop coordinator. An interrupted call automatically
    # releases its kernel lock. A potentially submitted message stays 'sending'
    # on disk and always needs reconciliation against the real chat.
    INBOX.mkdir(parents=True, exist_ok=True)
    with (INBOX/".coordinator").open("a") as writer:
        fcntl.flock(writer,fcntl.LOCK_EX)
        if guard(args.left):
            return {"paused": True, "reserve": RESERVE.exists()}
        return process(args)


def process(args):
    report = schedule()
    rows = [read(p) for p in sorted(INBOX.glob("*.json"))]
    selected = {r["id"]:r for r in rows}
    if args.action == "queue":
        row = packet(args, report)
        key = row["id"]
        if key not in selected:
            if any(set(row["tasks"]) & set(other["tasks"]) for other in rows if not other.get("closed")):
                raise ValueError("Resolve the existing review for this task first")
            write(INBOX / (key + ".json"), row)
        return {"id": key, "reused": key in selected}
    if args.action in ("sent", "close", "unsent"):
        row = selected[args.id]
        if row.get("closed"):
            raise ValueError("Already closed")
        if args.action == "close":
            if not args.reason.strip():
                raise ValueError("Supply the handoff result")
            row.update(closed=args.reason, observed={p: identity(p) for p in row["outputs"]})
        else:
            if row["state"] != "sending":
                raise ValueError("No unresolved dispatch")
            if args.action == "sent":
                row.update(state="sent", attempts=row["attempts"]+1)
            else:
                row.update(state="queued", reconciled=args.reason)
        row["updated"] = now()
        write(INBOX / (args.id+".json"), row)
        return {"id":args.id,"state":row["state"],"closed":bool(row.get("closed"))}
    state = plan(report, rows, args.reviewer)
    if args.action == "dispatch" and state["dispatch"]:
        row = selected[state["dispatch"]]
        if guard(args.left):
            return {"paused": True}
        if (INBOX / (row["id"] + ".lock")).exists():
            return {"reconcile":row["id"]}
        path = INBOX / (row["id"]+".json")
        if row != read(path):
            raise ValueError("Dispatch changed. Recheck.")
        row.update(state="sending", updated=now())
        write(path, row)
        return {"send":row["id"], "message":message(row)}
    if args.action == "stop-check":
        if not (state["complete"] or state["checkBlockers"]):
            raise SystemExit("Unfinished work, decisions, or recoverable checks remain. Reconcile status.")
        state["requiresManualReconciliation"] = True
    write(HOME/"status.json", dict(state, observed=now(), weeklyRemaining=args.left, reviewer=args.reviewer))
    return state


if __name__ == "__main__":
    print(json.dumps(main(), sort_keys=True))
