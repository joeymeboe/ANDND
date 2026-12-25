# Reusing the offline exception ledger

From the project root, run Python with `-B`. The [receipt](../../evidence/production/exception-management71/receipt.md) covers the fixed examples and the review queue. For new adventures call the Python API with authorized input snapshots. Keep the ledger directory private and under the caller's control. Observations do not select a directory, subprocess, script, or filename.

## Recover a measured report

Use a previously trusted SHA-256 of the exact #70 coverage file, including whitespace. Supply the same compiled pack bytes, budget and ordered seeds used to produce it. Pass the original #70 regression file bytes for **every** recorded regression in `traces`. The order of those byte strings does not matter. Pass `current` as the stale coverage bytes or leave it absent for a missing report. An already matching current digest yields no repair request. This API does not establish the initial reference or approve new game behavior.

The following scoped check uses Reed and a fresh disposable ledger. It also verifies that a wrong reference cannot create another saved candidate.

```python
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
from campaign.exceptions71 import Coverage, run

pack = Path("tests/fixtures/gameplay67/reed.json").read_bytes()
gold = "84c5d0408970b5f10d3cf0dd1cb1778b4f339dd106409a06030443539ebaa0f8"
reference = Path("private/priority-pipeline/70/play70/reed/coverage.json").read_bytes()

def measurement(pin):
    return Coverage.measured(pack, budget=40, seeds=[13, 37], expected=pin, traces=())

with TemporaryDirectory() as ledger:
    first = run([measurement(gold)], ledger)
    issue, = first["issues"]
    assert issue["status"] == "verified" and issue["replayed"] == 0
    assert run([measurement(gold)], ledger)["counts"]["reused"] == 1
    rejected = run([measurement("0" * 64)], ledger)
    assert rejected["counts"]["held"] == 1
    assert rejected["issues"][0]["after"]["exact-report"] is False
    with sqlite3.connect(Path(ledger) / "history.sqlite") as db:
        assert db.execute("SELECT report FROM artifacts").fetchall() == [(reference,)]
```

For routine work pass a persistent private directory to `run`. The tool verifies the pack through #70, generates the report in an isolated directory and requires exact output, a matching trace set, and successful replay of each original failure code and checkpoint. A new or lost regression invalidates the candidate. With no regressions the tool verifies the empty set and runs zero replays. A verified report can still document incomplete exploration or a gameplay failure. Retrieve the candidate bytes with a parameterized lookup on `artifacts.pin` using the issue's `key`. No report is promoted automatically.

## Revalidate a prior author decision

Use the original source text, decoded sheet and decoded prior approval together with the independently trusted approved pack revision. Preserve the original sheet key order. The owning #68 interpreter checks the source and pack again each time.

```python
from campaign.exceptions71 import Review68, run

prior = Review68.approved(source, sheet, review, pack_revision)
report = run([prior], private_ledger_directory)
```

The same call may include several reviews, measurements and [redacted observations](../../evidence/production/exception-management71/batch/receipt.md). A stale approval leaves an open packet. The ledger cannot grant an initial approval or install a pack.
