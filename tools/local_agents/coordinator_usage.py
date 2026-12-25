"""Save token counts for a local batch or a direct comparison turn, without chat text."""
import argparse
from collections import Counter
from datetime import datetime
import json
import os
from pathlib import Path
from uuid import UUID

from . import admission as a, runtime as rt, supervisor as s
from .proposals import digest


def worker(name):
    home = s.batch_path(name)
    batch = a.read(home / "batch.json")
    pin, results, calls = digest(batch), [], []
    for job in batch["jobs"]:
        row = a.read(home / "results" / (job["id"] + ".json"), 8_000_000)
        s.verify_result(row, pin, job)
        results.append(row)
        if job["kind"] == "function":
            calls.extend(row["output"]["plain"]["attempts"])
    return dict(batch=name, pin=pin, jobs=len(results), calls=len(calls),
                tokens=sum(c["metrics"]["usage"]["total_tokens"] for c in calls),
                start=min(r["started"] for r in results), end=max(r["finished"] for r in results))


def metadata(path, size):
    with path.open("rb") as f:
        if path.stat().st_size > size:
            f.seek(-size, 2)
            f.readline()
        for line in f:
            if not line.endswith(b"\n") or not any(tag in line for tag in (
                    b'"token_count"', b'"task_started"', b'"task_complete"', b'"turn_context"', b'"compacted"')):
                continue
            event = json.loads(line)
            if event["type"] not in ("event_msg", "turn_context", "compacted"):
                continue
            data = event["payload"]
            yield datetime.fromisoformat(event["timestamp"]).timestamp(), data.get("type", event["type"]), data


def measure(events, local=None, turn=None):
    # Count changes in cumulative counters, never repeated snapshots. A
    # turn can include unrelated work, so retain its ID for deduplication.
    last = active = None
    buckets = {}
    total = Counter()
    for at, kind, data in events:
        if kind == "task_started":
            if active:
                raise ValueError("missing turn end")
            active = data["turn_id"]
            start, compactions, model, project = at, 0, None, False
            total.clear()
            buckets.clear()
            baseline = last
        elif kind == "turn_context" and active:
            project = Path(data["cwd"]).resolve() == rt.ROOT
            model = data["model"]
        elif kind == "compacted" and active:
            compactions += 1
        elif kind == "token_count" and data.get("info"):
            info = data["info"]
            current = info["total_token_usage"]
            prior, last = last, current
            if not active or not prior or current == prior:
                continue
            delta = {k: current[k] - prior[k] for k in
                     ("input_tokens", "cached_input_tokens", "output_tokens", "total_tokens")}
            if min(delta.values()) < 0 or any(v != info["last_token_usage"][k] for k, v in delta.items()):
                baseline = None
                continue
            counts = dict(requests=1, uncached=delta["input_tokens"] - delta["cached_input_tokens"],
                          cached=delta["cached_input_tokens"], output=delta["output_tokens"])
            total.update(counts)
            if local:
                phase = "before" if at < local["start"] else "during" if at <= local["end"] else "after"
                buckets.setdefault(phase, Counter()).update(counts)
        elif kind == "task_complete" and active:
            a.require(active == data["turn_id"], "turn mismatch")
            if active == turn or (local and start <= local["start"] <= local["end"] <= at):
                break
            active = None
    else:
        if not active or (active != turn and not (local and start <= local["start"])):
            return None
        kind = "open"
    if not baseline or not total or not project:
        return None
    return dict(turn=active, complete=kind == "task_complete", model=model, compactions=compactions,
                coordinator=dict(total), phases=buckets, local=local)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    group = cli.add_mutually_exclusive_group(required=True)
    group.add_argument("--batch", help="completed offline V2 batch contained within this thread's turn")
    group.add_argument("--turn", help="explicit turn UUID for a direct baseline or separate review")
    args = cli.parse_args()
    thread = str(UUID(os.environ["CODEX_THREAD_ID"]))
    sessions = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex") / "sessions"
    path, = sessions.glob("*/*/*/*-" + thread + ".jsonl")
    local = worker(args.batch) if args.batch else None
    turn = str(UUID(args.turn)) if args.turn else None
    size = 8_000_000
    while True:
        result = measure(metadata(path, size), local, turn)
        if result:
            break
        if size >= path.stat().st_size:
            raise ValueError("no reliable same-project turn found")
        size *= 4
    tag = "batch-" + args.batch if local else "turn-" + turn
    rt.save(a.HOME / "usage" / thread / (tag + ".json"), result)
    print(json.dumps({k: result[k] for k in ("complete", "coordinator", "compactions", "phases")},
                     separators=(",", ":")), "local tokens", local["tokens"] if local else "n/a")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, OSError, RuntimeError):
        raise SystemExit("Token breakdown unavailable. Check current thread, turn and batch receipts.")
