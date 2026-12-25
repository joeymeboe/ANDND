"""Offline V2 inbox checks. All jobs, thread IDs and delivery receipts are synthetic."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from subprocess import CompletedProcess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.local_agents import inbox
from tools.local_agents.inbox import Inbox, queue_args


THREAD = "11111111-2222-3333-4444-555555555555"
BATCH = "pilot-123"
HOSTILE = "worker text\n--remote ws://invalid/ $(ignored)"
refused = TestCase().assertRaises


def outcome(n, kind="offer", batch=BATCH):
    job = f"J{n:02d}"
    return dict(job=job, batch=batch, revision=sha256(job.encode()).hexdigest(), kind=kind)


def receipt(digest, state="resumed"):
    return dict(thread=THREAD, revision=digest["revision"], state=state,
                id=sha256((digest["revision"] + state).encode()).hexdigest())


def mixed(root):
    path = root / "mixed.db"
    box = Inbox(path)
    results = [outcome(i + 1, k) for i, k in enumerate(
        ["report"] * 2 + ["offer"] * 6 + ["decision"] * 2)]
    for _ in range(3):
        assert box.flush(BATCH) is None
    # Interruption after commit with an unobserved return. The missing IDs
    # stay absent until handed back by the controller, in any order.
    partial = box.replay([results[3], results[0], results[3]])
    box = Inbox(path)
    assert box.pending() == [results[0], results[3]] and box.cursor() == partial
    cursor = box.replay(reversed(results))
    assert box.replay(results + results) == cursor != partial
    assert box.pending() == results and box.full() and box.digests() == []
    refused(OverflowError, box.record, **outcome(11))
    refused(ValueError, box.record, **dict(results[0], revision="a" * 64))
    refused(ValueError, box.record, **dict(results[0], kind="decision"))
    # Abort inside the digest transaction. A retry must still see all ten.
    original = inbox._event
    def interrupt(*args):
        original(*args)
        raise InterruptedError()
    with patch.object(inbox, "_event", side_effect=interrupt):
        refused(InterruptedError, box.flush, BATCH)
    box = Inbox(path)
    assert not box.digests() and box.pending() == results
    with ThreadPoolExecutor(max_workers=2) as pool:
        digests = list(pool.map(box.flush, [BATCH, BATCH]))
    assert digests.count(None) == 1
    digest, = box.digests()
    assert digest in digests and digest["reason"] == "exhausted"
    assert digest["counts"] == dict(offer=6, report=2, decision=2, critical=0)
    other = Inbox(root / "ordered.db")
    assert other.replay(results) == cursor and other.flush(BATCH) == digest
    assert box.flush(BATCH, "drain") is None and box.flush(BATCH, "capacity") is None

    calls = []
    def warning(argv):
        calls.append(argv)
        assert Inbox(path).delivery(digest)["queue"] == "attempted"
        return CompletedProcess(argv, 0, HOSTILE, "warning: resume failed")
    assert box.deliver(digest)["queue"] == "prepared"
    refused(ValueError, box.deliver, digest, sender=warning)
    refused(ValueError, box.deliver, digest, sender=warning, approved_thread="wrong-thread")
    refused(ValueError, box.reconcile, digest, receipt(digest))
    assert not calls
    state = box.deliver(digest, sender=warning, approved_thread=THREAD)
    assert state == dict(queue="queued", resume="unknown", reviewed=False, outstanding=10)
    box = Inbox(path)
    assert box.deliver(digest, sender=warning, approved_thread=THREAD) == state
    assert len(calls) == 1 and calls[0] == [
        "codex", "queue", "--thread", THREAD, "--message",
        "Batch pilot-123 finished. Offers 6, reports 2, decisions 2, critical 0. "
        f"Open local inbox {digest['reference']}.", "--resume"]
    assert box.pending() == results and box.full()
    first, second = [(r["batch"], r["job"], r["revision"]) for r in results[2:4]]
    refused(PermissionError, box.review, *first, "accept", "worker")
    refused(ValueError, box.review, BATCH, first[1], "a" * 64, "accept", "lead")
    refused(ValueError, box.review, *first, "done", "lead")
    assert box.full()
    acceptance = box.review(*first, "accept", "lead")
    assert not box.full() and len(box.pending()) == 9
    assert box.review(*first, "accept", "lead") == acceptance
    refused(ValueError, box.review, *first, "return", "lead")
    box.review(*second, "return", "lead")
    box = Inbox(path)
    assert box.replay(results) == cursor
    assert box.pending() == results[:2] + results[4:] and box.delivery(digest)["outstanding"] == 8
    assert not box.flush(BATCH) and len(calls) == 1
    assert HOSTILE not in json.dumps(box.timeline()) and THREAD not in json.dumps(box.timeline())
    return dict(events=[r["kind"] for r in box.timeline()], counts=digest["counts"],
                idle=0, digests=len(box.digests()), stub_calls=len(calls),
                state=box.delivery(digest), pending_counts=[10, 9, 8])


def partial(root):
    box = Inbox(root / "partial.db", limit=3)
    box.record(**outcome(1))
    assert box.flush(BATCH, "blocked") is None
    box.record(**outcome(2, "decision"))
    early = box.flush(BATCH, "blocked")
    assert early["counts"] == dict(offer=1, decision=1, report=0, critical=0)
    box.record(**outcome(2, "decision"))
    assert box.flush(BATCH, "blocked") is None
    box.record(**outcome(3, "decision"))
    assert box.full() and box.flush(BATCH, "blocked")["counts"]["decision"] == 1
    box.review(BATCH, "J01", outcome(1)["revision"], "accept", "lead")
    assert not box.full()
    box.record(**outcome(4, "report"))
    assert box.full() and box.flush(BATCH, "capacity")["counts"]["report"] == 1
    box.review(BATCH, "J02", outcome(2)["revision"], "return", "lead")
    box.record(**outcome(5, batch="new"))
    assert box.flush("new", "drain")["counts"]["offer"] == 1
    box.review("new", "J05", outcome(5)["revision"], "accept", "lead")
    for _ in range(2):
        box.record(**outcome(6, "critical"))
        box.flush(BATCH)
    reasons = [d["reason"] for d in box.digests()]
    assert reasons == ["blocked", "blocked", "capacity", "drain", "critical"]
    return reasons


def transport(root, mode):
    path = root / (mode + ".db")
    box = Inbox(path)
    box.record(**outcome(1))
    digest = box.flush(BATCH)
    calls = []
    def send(argv):
        calls.append(argv)
        if mode == "crash":
            raise SystemExit()
        if mode == "timeout":
            raise TimeoutError(HOSTILE)
        return CompletedProcess(argv, 0, "resumed", "")
    opts = dict(approved_thread=THREAD, sender=send)
    if mode == "crash":
        refused(SystemExit, box.deliver, digest, **opts)
    else:
        box.deliver(digest, **opts)
    box = Inbox(path)
    before = box.deliver(digest, **opts)
    assert before["queue"] == {"crash": "attempted", "timeout": "unknown", "success": "queued"}[mode]
    assert before["resume"] == "unknown" and len(calls) == 1
    for bad in [{}, dict(receipt(digest), revision="a" * 64),
                dict(receipt(digest), thread=THREAD.replace("1", "0"))]:
        refused(ValueError, box.reconcile, digest, bad)
    queued = box.reconcile(digest, receipt(digest, "queued"))
    assert queued["queue"] == "queued" and queued["resume"] == "unknown"
    after = box.reconcile(digest, receipt(digest))
    assert after == dict(queue="queued", resume="confirmed", reviewed=False, outstanding=1)
    assert box.reconcile(digest, receipt(digest)) == after
    box.review(BATCH, "J01", outcome(1)["revision"], "return", "lead")
    assert box.deliver(digest, **opts)["reviewed"] and len(calls) == 1
    trace = [r["kind"] for r in box.timeline()]
    assert trace.count("attempted") == trace.count("queued") == trace.count("resumed") == 1
    assert HOSTILE not in json.dumps(box.timeline())
    if mode == "success":
        box.record(**outcome(2, batch="next"))
        other = box.flush("next")
        box.deliver(other, **opts)
        refused(ValueError, box.reconcile, other, dict(receipt(other), id=receipt(digest)["id"]))
        assert box.delivery(other)["resume"] == "unknown"
    return trace


def redaction(root):
    box = Inbox(root / "safe.db")
    for name in ("job", "revision", "batch", "kind", "reason"):
        refused(ValueError, box.record, **dict(outcome(1), **{name: HOSTILE}))
    for marker in ["sk-example", "PLAYER_SPEECH", "hidden_cases", "--resume", "x" * 65]:
        refused(ValueError, box.record, **outcome(1, batch=marker))
    assert not box.timeline()
    box.record(**outcome(1))
    digest = box.flush(BATCH)
    for edit in (dict(batch=HOSTILE), dict(counts=dict(digest["counts"], report=HOSTILE)),
                 dict(reason=HOSTILE), dict(command=HOSTILE), dict(reference=HOSTILE)):
        refused(ValueError, queue_args, THREAD, dict(digest, **edit))
    calls = []
    refused(ValueError, box.deliver, dict(digest, reason="drain"), sender=calls.append,
            approved_thread=THREAD)
    box.review(BATCH, "J01", outcome(1)["revision"], "accept", "lead")
    assert box.deliver(digest, sender=calls.append, approved_thread=THREAD)["reviewed"]
    assert not calls


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        redaction(root)
        print(json.dumps(dict(mixed=mixed(root), partial=partial(root),
                              transport={m: transport(root, m) for m in ("success", "crash", "timeout")},
                              real_messages=0, polls=0)))
