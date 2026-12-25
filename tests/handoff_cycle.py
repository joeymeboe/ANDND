"""End-to-end handoff rehearsal. Only the CLI is read from the real project."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Barrier


CLI = Path(__file__).resolve().parents[1] / "tools" / "handoff.py"
PROJECT, OTHER = "roadmap/35", "roadmap/26"
ANGLE = "data/angle.txt"
FIRST, SECOND = "game/adapter.py", "game/alternate.py"
NEXT = "Implement and verify the second angle"
READ = b'x, y = map(int, open("data/angle.txt").read().split())\n'
REFERENCE = {FIRST: READ + b"print(x, y)\n", SECOND: READ + b"print(-y, x)\n"}


def digest(files):
    manifest = {path: sha256(data).hexdigest() for path, data in files.items()}
    return sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()


def rehearse(root):
    def cli(agent, operation, command, *args, refuse=False):
        # Every step is a cold start. Never print the claim or its working path.
        key = sha256(f"{agent}/{operation}".encode()).hexdigest()[:32]
        run = subprocess.run(
            [sys.executable, "-B", str(CLI), "--root", str(root),
             "--agent", agent, "--op", key, command, *map(str, args)],
            cwd=root, capture_output=True, text=True, timeout=20,
        )
        assert run.stdout, (operation, "no JSON response", run.returncode)
        receipt = json.loads(run.stdout)
        assert isinstance(receipt, dict)
        assert bool(run.returncode) == refuse == ("error" in receipt), (
            operation, run.returncode, sorted(receipt)
        )
        return receipt

    def auth(receipt):
        return "--claim", receipt["claim"], "--head", receipt["head"]

    def stage(receipt):
        path = Path(receipt["stage"]).resolve()
        assert path.is_relative_to(root) and path != root and path.is_dir()
        return path

    counts = Counter()

    def check(folder, name, file, expected):
        counts[name] += 1
        result = subprocess.run([sys.executable, "-B", file], cwd=folder,
                                capture_output=True, text=True, timeout=5, check=True)
        observed = result.stdout.strip()
        assert observed == expected
        return json.dumps(dict(name=name, command=f"python3 -B {file}", version="v1",
                               environment="fixture", expected=expected, observed=observed,
                               paths=[ANGLE, file], passed=True))

    (root / "game").mkdir()
    (root / "data").mkdir()
    (root / ANGLE).write_text("7 3\n")
    original = b"# projection pending\n"
    (root / FIRST).write_bytes(original)
    cli("lead", "initialize", "init")
    cli("lead", "projection", "add", PROJECT, "--title", "Projection",
        "--write", FIRST, "--write", SECOND, "--input", ANGLE,
        "--next", "Implement the first angle", "--priority", 2, "--order", 1)
    cli("lead", "fallback", "add", OTHER, "--title", "Independent dice",
        "--write", "game/dice.py", "--next", "Review dice", "--priority", 3, "--order", 2)
    a = cli("agent-a", "pickup", "claim-next")
    assert a["key"] == PROJECT
    draft = stage(a)
    assert (draft / FIRST).read_bytes() == original
    (draft / FIRST).write_bytes(REFERENCE[FIRST])
    proof = check(draft, "first", FIRST, "7 3")
    offer = cli("agent-a", "offer", "pause", "--offer", "--next", NEXT,
                "--done", "First angle", "--check", proof, *auth(a))
    assert offer["state"] == "offered"

    # Whichever worker acquires the transaction first becomes the successor.
    barrier = Barrier(2, timeout=10)

    def race(agent):
        barrier.wait()
        return agent, cli(agent, "pickup", "claim-next")

    with ThreadPoolExecutor(max_workers=2) as pool:
        arrivals = list(pool.map(race, ("agent-b", "agent-c")))
    assert {r["key"] for _, r in arrivals} == {PROJECT, OTHER}
    owner, b = next(pair for pair in arrivals if pair[1]["key"] == PROJECT)
    successor = stage(b)
    assert successor != draft and b["claim"] != a["claim"]
    assert b["brief"]["next"] == NEXT
    assert b["brief"]["done"] == ["First angle"]
    assert [(r["name"], r["valid"]) for r in b["brief"]["checks"]] == [("first", True)]
    if draft.is_dir():
        (draft / FIRST).write_bytes(b"# late edit\n")
    denied = cli("agent-a", "late-submit", "publish", "--next", "Review", "--check", proof,
                 *auth(a), refuse=True)
    assert "stale" in denied["error"].lower()
    assert (successor / FIRST).read_bytes() == REFERENCE[FIRST]
    assert (root / FIRST).read_bytes() == original
    assert not (root / SECOND).exists()

    # Reuse the valid first receipt. The successor runs only the unfinished check.
    (successor / SECOND).write_bytes(REFERENCE[SECOND])
    second = check(successor, "second", SECOND, "-3 7")
    submit = (owner, "submit", "publish", "--next", "Review", "--check", second, *auth(b))

    def revisions():
        versions = [(root / f).stat() for f in REFERENCE]
        return [(v.st_ino, v.st_mtime_ns) for v in versions]

    published = cli(*submit)
    before_retry = revisions()
    # Simulate a missing reply. A new client retries with the original operation ID.
    retry = cli(*submit)
    assert retry == published
    assert before_retry == revisions()
    assert published["key"] == PROJECT
    verdict = ("accept", "review", PROJECT, "--head", published["head"],
               "--accept", "--reason", "Both angles verified")
    cli(owner, *verdict, refuse=True)
    accepted = cli("lead", *verdict)
    replay = cli("lead", *verdict)
    assert replay == accepted
    status = cli("lead", "inspect", "status", PROJECT)
    assert status["state"] == "accepted"
    actual = digest({f: (root / f).read_bytes() for f in REFERENCE})
    reference = digest(REFERENCE)
    assert actual == reference
    assert counts == {"first": 1, "second": 1}
    heads = {event: step["head"] for event, step in (
        ("claim", a), ("offer", offer), ("take", b), ("publish", published),
        ("accepted", status))}
    assert heads["claim"] < heads["offer"] < heads["take"] < heads["publish"]
    return {"item": PROJECT, "fallback": OTHER, "race": "one successor",
            "stalePublish": "refused", "checks": dict(counts), "receiptReused": True,
            "workerApproval": "refused", "review": status["state"],
            "heads": heads, "reference": reference, "manifest": actual}


if __name__ == "__main__":
    with TemporaryDirectory(prefix="andnd-handoff-cycle-") as directory:
        print(json.dumps(rehearse(Path(directory).resolve()), sort_keys=True))
