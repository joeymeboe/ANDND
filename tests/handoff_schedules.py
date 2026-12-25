"""Exercise imported work and review end to end, entirely in a disposable project."""
from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path
import subprocess
import sys
from tempfile import TemporaryDirectory

TESTS = Path(__file__).resolve().parent
CLI = TESTS.parent / "tools" / "handoff.py"
# Same document validator invoked by production-trees and death-house-trees.
validate = run_path(str(TESTS / "production-trees.py"))["validate"]

PLAIN = "roadmap/35"
SPECIALIST = "death-house/creator/1.1"
LEAF = "production/26/1.1"
BRANCH = "production/26/1"
ALIAS = "phone/routes"
CORRECTION = "Record the vertical route as well"


def plan(proof):
    """A public 3×2 fixture with two previously verified siblings."""
    rows = ["""## Execution schedule
The active effort is **13–26 hours**, including **4–8 hours**.
The first milestone accounts for **8–16 hours**.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |"""]
    records = []

    def add(node, parent, depth, needs, state, evidence="—"):
        title = f"Public case {node}"
        window = f"W{len(rows)}"
        rows.append(f"| {node} | {parent} | {depth} | {title} | {needs} | {window} | 1–2 | {state} | {evidence} |")
        if depth == 2:
            records.append(f"""### {node} · {title}
- **Specific** — Check both routes.
- **Measurable** — Save both observations.
- **Achievable** — Chat 1 using a local fixture. No prerequisites.
- **Relevant** — Avoid a missing route.
- **Time-bound** — {window}, at implementation start. Allow 1–2 active hours.
- **Execution** — Compare both route names.""")
        else:
            records.append(f"""## {node} · {title}
**Integration** — Chat 1 in {window}, 1–2 active hours. Requires {', '.join(needs.split())}.
**Acceptance** — Pass when all inputs agree. Record the combined output.""")

    for branch in ("1", "2", "3"):
        leaves = [branch + "." + n for n in "123"]
        for leaf in leaves:
            if leaf in ("1.2", "1.3"):
                add(leaf, branch, 2, "—", "complete", f"[Prior checks]({proof})")
            else:
                add(leaf, branch, 2, "—", "ready")
        add(branch, "root", 1, " ".join(leaves), "planned")
    add("root", "—", 0, "1 2 3", "planned")
    doc = "\n".join(rows) + "\n\n## Work records\n\n" + "\n\n".join(records) + "\n"
    validate(doc, branches=3)
    return doc


def rehearse(root):
    def put(name, text):
        path = root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(text, encoding="utf-8")
        return path

    put("ROADMAP.md", """## Backlog
### Priority 2
- [ ] **35 · Map effects.** Compare directions.
### Priority 3
- [ ] **5 · Character creation.** Use the creator schedule.
""")
    put("design/production/README.md", "| [26 · Mobile](26.md) | World chat | — | Controls |\n")
    put("design/production/handoff-map.json", json.dumps({"aliases": {ALIAS: LEAF}}))
    put("evidence/prior.md", "Two previous cases\n")
    original = plan("../../evidence/prior.md")
    schedule = put("design/production/26.md", original)
    creator = put("design/production/death-house/creator.md", plan("../../../evidence/prior.md"))
    source_bytes = creator.read_bytes()
    paths = {PLAIN: "evidence/plain.txt", SPECIALIST: "evidence/specialist.txt",
             LEAF: "evidence/numbered.txt", BRANCH: "evidence/integration.txt"}
    for path in paths.values():
        put(path, "pending\n")

    def cli(actor, operation, command, *args, refuse=False):
        op = sha256(f"{actor}/{operation}".encode()).hexdigest()[:32]
        run = subprocess.run([sys.executable, "-B", str(CLI), "--root", str(root),
                              "--agent", actor, "--op", op, command, *map(str, args)],
                             cwd=root, text=True, capture_output=True, timeout=15)
        assert run.stdout, (operation, "missing CLI response", run.returncode)
        response = json.loads(run.stdout)
        assert bool(run.returncode) == refuse == ("error" in response), (
            operation, run.returncode, sorted(response))
        return response

    def auth(receipt):
        return "--claim", receipt["claim"], "--head", receipt["head"]

    def file(receipt):
        folder = Path(receipt["stage"]).resolve()
        assert folder.is_relative_to(root) and folder != root
        return folder / paths[receipt["key"]]

    cli("lead", "start", "init")
    imported = cli("lead", "initial", "sync")
    assert imported["units"] == 28 and not imported["issues"]
    cli("lead", "reviewer", "grant", "owner", "--role", "world")
    assert not cli("writer", "discovery", "next")["eligible"]
    for key, name in paths.items():
        source = cli("lead", "source/" + key, "status", ALIAS if key == LEAF else key)["source"]
        assert source["key"] == key
        if key == LEAF:
            assert source["reviewer"] == "world"
        cli("lead", "adopt/" + key, "adopt", key, "--version", source["version"],
            "--write", name, "--next", "Check horizontal", "--reason", "Prior writer released fixture")

    resumed = []
    for key in (PLAIN, SPECIALIST, LEAF):
        first = cli("writer", "claim/" + key, "claim-next")
        assert first["key"] == key
        file(first).write_text("horizontal\n")
        offer = cli("writer", "pass/" + key, "pause", "--offer", "--done", "Checked horizontal",
                    "--next", "Check vertical", *auth(first))
        assert offer["state"] == "offered" and (root / paths[key]).read_text() == "pending\n"
        successor = cli("other", "take/" + key, "claim-next")
        assert successor["key"] == key and successor["claim"] != first["claim"]
        assert successor["brief"]["next"] == "Check vertical"
        assert file(successor).read_text() == "horizontal\n"
        resumed.append(key)
        if key != LEAF:
            saved = cli("other", "block/" + key, "pause", "--blocked", "Missing example",
                        "--condition", "Example received", "--next", "Check vertical", *auth(successor))
            assert saved["state"] == "blocked"

    partial = cli("other", "partial", "publish", "--partial", "--next", "Route review", *auth(successor))
    assert partial["partial"] and partial["state"] == "review"
    rejected = cli("owner", "premature", "review", LEAF, "--head", partial["head"],
                   "--accept", "--reason", "Incomplete routes", refuse=True)
    assert "partial" in rejected["error"].lower()
    returned = cli("owner", "return", "review", LEAF, "--head", partial["head"],
                   "--return", "--reason", CORRECTION)
    assert returned["state"] == "offered" and not returned["verdict"]["accepted"]
    repair = cli("writer", "rework", "claim-next")
    assert repair["key"] == LEAF and repair["brief"]["next"] == CORRECTION
    assert file(repair).read_text() == "horizontal\n"
    with file(repair).open("a") as output:
        output.write("vertical\n")
    observed = file(repair).read_text().splitlines()
    assert observed == ["horizontal", "vertical"]
    proof = json.dumps({"name": "directions", "command": "read_text().splitlines()", "version": "v1",
                        "environment": "fixture", "expected": "horizontal vertical",
                        "observed": " ".join(observed), "paths": [paths[LEAF]], "passed": True})
    fixed = cli("writer", "fixed", "publish", "--next", "Verify both routes", "--check", proof, *auth(repair))
    decision = ("accept", "review", LEAF, "--head", fixed["head"], "--accept", "--reason", "Both recorded")
    accepted = cli("owner", *decision)
    assert accepted["state"] == "schedule" and accepted["verdict"]["checks"] == ["directions"]
    assert cli("owner", *decision) == accepted
    assert not cli("writer", "awaiting-source", "next")["eligible"]
    assert schedule.read_text() == original and creator.read_bytes() == source_bytes

    # Only the schedule owner closes the leaf. Keep the integration row open.
    amended = original.replace("| ready | — |", "| complete | [Directions](../../evidence/numbered.txt) |", 1)
    changes = [a for a, b in zip(original.splitlines(), amended.splitlines(), strict=True) if a != b]
    assert len(changes) == 1 and changes[0].startswith("| 1.1 |")
    schedule.write_text(amended)
    counts, _ = validate(schedule.read_text(), branches=3)
    assert counts["complete"] == 3
    refreshed = cli("lead", "reconcile", "sync")
    assert refreshed["changes"]["updated"] == 1 and not refreshed["issues"]
    assert cli("lead", "status", "status", ALIAS)["state"] == "accepted"
    ready = cli("writer", "dependent", "next")
    assert [item["key"] for item in ready["items"]] == [BRANCH]
    assert ready["items"][0]["state"] == "available"
    return {"imported": imported["units"], "resumed": resumed, "return": CORRECTION,
            "replayedVerdict": True, "changedScheduleRows": 1, "acceptedSiblings": 2,
            "nextIntegration": BRANCH, "parentClosed": False}


if __name__ == "__main__":
    with TemporaryDirectory(prefix="andnd-schedules-") as folder:
        print(json.dumps(rehearse(Path(folder).resolve()), sort_keys=True))
