"""Exercise the worker startup instructions using only the CLI and a disposable root."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4


CLI = Path(__file__).resolve().parents[1] / "tools" / "handoff.py"


def exercise(root):
    def run(command, *args, agent="reader", mutate=False):
        argv = [sys.executable, "-B", str(CLI), "--root", str(root), "--agent", agent]
        if mutate:
            argv += ["--op", uuid4().hex]
        result = subprocess.run([*argv, command, *args], capture_output=True, text=True)
        if result.returncode:
            raise AssertionError(f"{command} failed with exit code {result.returncode}")
        return json.loads(result.stdout)

    def lead(*args):
        return run(*args, agent="lead", mutate=True)

    def change(*args):
        return run(*args, mutate=True)

    lead("init")
    lead("add", "A", "--write", "second.txt", "--title", "Independent draft",
         "--next", "Write second.txt", "--priority", "2")
    lead("add", "B", "--write", "first.txt", "--title", "Urgent draft",
         "--next", "Write first.txt", "--priority", "1")
    mine = run("mine")
    assert not mine["holds"] and not mine["items"]
    queue = run("next")
    assert [item["key"] for item in queue["items"]] == ["B", "A"]
    status = run("status", queue["items"][0]["key"])
    assert status["write"] == ["first.txt"] and status["next"] == "Write first.txt"
    first = change("claim-next")
    assert first["key"] == "B" and first["brief"]["head"] == first["head"]
    print("Fresh reader selected B at priority 1 before A at priority 2.")

    def draft(claim, filename):
        path = (root / claim["stage"] / filename).resolve()
        assert root in path.parents and path != root / filename
        return path

    def owner(claim):
        return ("--claim", claim["claim"], "--head", str(claim["head"]))

    draft(first, "first.txt").write_text("First draft\n", encoding="utf-8")
    saved = change("checkpoint", *owner(first), "--done", "Wrote first.txt",
                   "--next", "Confirm final wording")
    assert saved["head"] > first["head"] and saved["brief"]["changes"] == ["first.txt"]
    first["head"] = saved["head"]
    condition = "Lead approves the exact line 'First draft' in writing."
    blocked = change("pause", "--blocked", "Wording awaiting approval",
                     "--condition", condition, *owner(first), "--next", "Check approval")
    record = run("status", "B")
    assert record["state"] == blocked["state"] == "blocked"
    assert record["condition"] == condition
    print("Checkpointed first.txt and blocked B until the lead approves its wording.")

    assert [item["key"] for item in run("next")["items"]] == ["A"]
    assert run("status", "A")["write"] == ["second.txt"]
    second = change("claim-next")
    assert second["key"] == "A"
    draft(second, "second.txt").write_text("Independent draft\n", encoding="utf-8")
    change("hold", "*", "--reason", "Simulated user stop")
    parked = change("pause", "--offer", *owner(second), "--next", "Finish second.txt")
    stopped = run("next", "--all")
    assert parked["state"] == "offered"
    assert "*" in stopped["holds"] and stopped["eligible"] == 0
    refused = change("claim-next")
    assert refused["key"] is None
    print("Switched to A and parked it. The global hold prevented another claim.")

    lead("release-hold", "*", "--reason", "Simulated explicit user approval to resume")
    restart = run("mine")
    assert not restart["holds"] and not restart["items"]
    assert [item["key"] for item in run("next")["items"]] == ["A"]
    assert run("status", "A")["next"] == "Finish second.txt"
    active = change("claim-next")
    assert active["key"] == "A"
    file = draft(active, "second.txt")
    assert file.read_text(encoding="utf-8") == "Independent draft\n"
    text = "Independent draft\nRecovered edit\n"
    file.write_text(text, encoding="utf-8")
    del active, file

    # Simulate restarting the same worker before its lease expires.
    mine = run("mine")
    assert not mine["holds"] and [item["key"] for item in mine["items"]] == ["A"]
    resumed = run("resume", mine["items"][0]["key"])
    assert resumed["brief"]["next"] == "Finish second.txt"
    assert resumed["uncheckpointed"] == ["second.txt"]
    assert draft(resumed, "second.txt").read_text(encoding="utf-8") == text
    print("After the lead released the hold, restart restored A and its uncheckpointed edit.")

    offered = change("pause", "--offer", *owner(resumed), "--done", "Finished second.txt",
                     "--next", "Review second.txt")
    assert offered["state"] == "offered" and offered["brief"]["changes"] == ["second.txt"]
    assert not run("mine")["items"]
    assert run("status", "B")["condition"] == condition
    assert not (root / "first.txt").exists() and not (root / "second.txt").exists()
    print("Offered A with no claim left. B remains blocked. Neither file was published.")


if __name__ == "__main__":
    with TemporaryDirectory() as directory:
        exercise(Path(directory).resolve())
