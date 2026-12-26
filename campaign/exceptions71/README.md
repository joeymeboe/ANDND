# Reusing the offline exception ledger

From the project root, run Python with `-B`. The [receipt](../../evidence/production/exception-management71/receipt.md) covers the fixed examples and the review queue. For new adventures call the Python API with authorized input snapshots. Keep the ledger directory private and under the caller's control. Observations do not select a directory, subprocess, script, or filename.

## Recover a measured report

Use a registered campaign ID, independently trusted report SHA-256, current content revision, action budget and ordered seed and party pairs. Pass the original #70 regression file bytes for **every** recorded regression in `traces`. The order of those byte strings does not matter. Preserve whitespace in files, including the final newline. Reports made before per-run witnesses existed require a fresh reviewed reference. An unchanged coverage digest needs no repair.

```python
from campaign.exceptions71 import Coverage, run

case = Coverage.registered(
    "mine", revision=approved_revision, expected=approved_report_sha256,
    seeds=[13, 37], parties=["standard", "reverse"], budget=2,
    traces=original_regression_files, current=damaged_report_bytes,
)
result = run([case], private_ledger_directory)
```

Omit `current` for a missing report. For a damaged report, automatic recovery accepts one stale clock in one otherwise matching witness. It replays the shortest prefix that reaches the changed observation. Other differences, including an altered action, second changed checkpoint, lost regression or changed revision, stay held. Only newly issued commands are executed. The [driver](../playtesting70/README.md) restores each regenerated path and checks every regression in an empty stage. The ledger independently checks the stage, report digest and original trace set. Unregistered pack bytes supplied through `Coverage.measured` remain historical and cannot trigger a replay.

A verified candidate may still document incomplete exploration or a gameplay failure. Retrieve it with a parameterized lookup on `artifacts.pin` using the issue's `key`. No report is promoted automatically. Repeating an identical case reuses the entry and verifies the candidate bytes. The [offline contract](../../tests/play-v2/contracts.py) runs a complete disposable example with `python3 -I -B tests/play-v2/contracts.py`.

## Revalidate a prior author decision

Use the original source text, decoded sheet and decoded prior approval together with the independently trusted approved pack revision. Preserve the original sheet key order. The owning #68 interpreter checks the source and pack again each time.

```python
from campaign.exceptions71 import Review68, run

prior = Review68.approved(source, sheet, review, pack_revision)
report = run([prior], private_ledger_directory)
```

The same call may include several reviews, measurements and [redacted observations](../../evidence/production/exception-management71/batch/receipt.md). A stale approval leaves an open packet. The ledger cannot grant an initial approval or install a pack.
