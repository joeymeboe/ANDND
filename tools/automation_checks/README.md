# ANDND automation checks

The normal automation report now runs relevant local checks. These tools cannot approve a release or a plan. Keep the original review and delivery workflow.

Successful reports also [refresh the engine registry](../engine_registry/README.md). The private report's `engines` field identifies the directly affected systems, downstream consumers, unassigned candidates and changed files with explicit disabled paths. These are review hints. Test selection still uses the rules in `selection.py`.

## Run a development batch

Use a fresh name for each batch. The coordinator begins once before edits. Other contributors use their own role name in their own session. Run from the root of a trusted full Git checkout with Python 3, Node 22 and Linux process groups. The [original rules](selection.py) and [reviewed engine examples](parity.py) define the allowed checks. The runner does not install hooks, run commands found in handoffs, start a background service or invoke the publisher.

```sh
python3 -B tools/automation.py TREE begin --agent chat1
python3 -B tools/automation.py TREE begin --agent contributor
python3 -B tools/automation.py TREE note --task 1.1 --agent contributor --repeat "Repeated work" --solution "Reusable check" --status implemented
python3 -B tools/automation.py TREE finish --agent contributor
python3 -B tools/automation.py TREE report --agent chat1 --brief
```

- The first begin captures public input hashes. Repeating it leaves the first snapshot intact. Each participant starts their own meter. Report without `--agent` for an intermediate check. The final report with `--agent` closes that role's meter on a successful run. Counters remain provisional and missing intervals stay unavailable. A later survey can read the recorded pairs directly.
- The report detects edits, additions, deletions and new untracked sources relative to the snapshot. Without a baseline it uses staged, unstaged and untracked changes relative to Git HEAD, which may include earlier work. Pass `--also PATH ...` to include public sources edited before the baseline. Git-ignored paths and player data are outside the source scan.
- Current rules cover history fields, journey observers, scene indexing, field spells, gear generation and loadout, automation utilities and explicit schedules. A changed design table with `N = 4, M = 2` or other declared dimensions and an ID plus Depends or Needs header is checked automatically. Use repeated `--plan ID:N:M:design/path.md` for other labels and cross-plan prerequisites. Unmatched paths remain visible. Choose targeted checks for these, including visual review when applicable.
- The run folder and named private handoff directories passed with `--include` are checked for stage bundles and pairs named `frames-before.json` and `frames-after.json` directly inside each folder. Stages are checked against the live base and each other. A protected path still needs separate review. The runner compares supplied frame indexes without replaying a game. These evidence checks always run fresh. Provide only authorized input folders. Historical effect and release comparisons still need their explicitly chosen cases and versions.
- Content, command, tool environment and relevant dependencies determine reuse. A new gear baseline invalidates prior gear results. Changes during checks invalidate the batch. Only successful results enter the shared private cache. Damaged entries stay intact and force fresh checks. A PAUSE or TIMING marker in `private/TREE` defers launch. During a fixture TIMING suspends its group and PAUSE stops it. The guard limits each fixture to 90 active seconds. Exit 75 indicates incomplete execution. A failed check returns a nonzero status. The report never approves its own exceptions.
- Each invocation writes a new JSON file under `private/TREE/automation-checks/reports/` with changed paths, commands, receipt keys, outcomes, review flags, task observations and per-role readings. An unresolved proposal creates a matching draft under `drafts/` bound to that exact JSON file. Use that report as the inventory for triage below. Omit `--brief` for the combined notes. For read-only inspection of past notes use `report --notes-only`.

## Engine examples and playable checks

The report combines direct path triggers with examples for the [registered systems](../engine_registry/README.md) affected by source changes and their downstream consumers. Commands come from local code only. Documentation changes can update the index without launching gameplay. A registry edit alone cannot launch a new command. Use `--also` on a representative source when reviewing a changed association. Review `automation.examples`, `reasons`, `holds`, `gaps` and `findings` in the private JSON. These are examples of specific behavior. They cannot certify a whole system.

Use [Playtesting V2](../../tests/play-v2/README.md) for journey details. Missing prerequisites, blocked observations, partial journeys and failed checks stay distinct. Missing controls are reported explicitly. Only fully passing evidence is reusable. The browser path and registered reader inputs participate in the cache key. The report rechecks the recorded files before reuse. A failed scenario keeps its successful siblings and returns a nonzero result. The registry refresh still requires a clean run.

An authorized diagnostic summary can suggest a fixed regression family. Add the suggested flags to the usual report, for example `report --brief --incident arrival --incident save`. Supported categories are `input`, `resume`, `arrival`, `combat`, `save` and `sync`. This selection uses no private phone messages or user saves and cannot establish that an actual device fault has been reproduced. Session, browser, device and manual review remain separate.

## Audit a work session

Run from the project root. Every audit uses a new private output name. The default window covers four hours through invocation. To freeze the interval, add `--end` with an ISO date-time and explicit offset, such as `2026-12-25T16:45:00-07:00`. Output times use America/Denver.

```sh
python3 -B tools/automation_checks/recent.py --hours 4 --save latest
python3 -B tools/automation_checks/triage.py private/automation-audits/latest/audit.json private/automation-audits/latest/draft
```

- The first command scans the central ledger automatically. For branch-only records add `--include RUN_A RUN_B` naming the authorized handoff folders under `private/`. This includes the selected runs’ supplemental automation.json files, repeated helper filenames and the existing whole-run usage summaries. Exclude player and account folders. The tool does not inspect messages, save contents or stage snapshots. Date filtering uses the last surviving file modification, including for whole supplemental arrays.
- `audit.json` preserves the source file, row, task and attribution for each solution. Implicit branch names are labeled as inferred when they match the run roster or known agents. `review.md` summarizes unresolved proposals, missing contributor notes and repeated filenames. A task prefix or filename alone does not prove work was repeated. The solution ID includes the tree, normalized activity key and solution. Only identical solutions in the same group get implementation precedence.
- The second command prepares `draft/review-input.json`. The reviewing agent fills each area as `[tree, taskPrefixes, topic, referenceFiles, scope]`. Separate multiple prefixes or repository-relative references with spaces. Check the actual implementation or evidence, then record each decision as `[id, state, title, evidenceFile, reason]`. Choose `existing`, `added`, `partial` or `held`. Include what would unblock a hold. Keep empty-source work such as coordination visible as an additional area. Leave the ledger intact.

```sh
python3 -B tools/automation_checks/triage.py private/automation-audits/latest/audit.json private/automation-audits/latest/draft/review-input.json private/automation-audits/latest/findings
```

The join refuses stale, missing or duplicate decisions, unassigned task prefixes, missing files and linked references. Leave the draft's auditSha256 intact. The reviewed output pins the exact inventory, decisions and evidence. Historical reviews without those pins remain readable. To recheck them, prepare a fresh draft, review it and export to a new folder. Compare only within the same recorded window. No savings are inferred.

## Choose the smallest applicable check

| Change | Command or helper | What to do with the result |
|---|---|---|
| Markdown Brain Tree with explicit Needs or Depends | `python3 -B tools/automation_checks/tree.py 46:3:2:design/production/enemy-health46.md 47:3:2:design/production/enemy-numbers47.md` | Supply ID, split, depth and path. Check SMART columns, child count, IDs, statuses and cross-plan prerequisites. Plans with prose-only dependencies require their own review. |
| Proposed text edits | `python3 -B tools/automation_checks/stage.py pack private/example --file game/menu.js --new tests/menu.cjs --freeze campaign/session-desktop40.cjs` | Use explicit authorized paths with original content in base/ and proposed content in staged/. Use check instead of pack to reverify. Add `--against private/other` for overlaps. Exit 1 blocks, 3 requests separate review. Exit 0 proves exact reconstruction only. No deletion, binary, mode or live edits. |
| Historical source changes | `python3 -B tools/automation_checks/membership.py 171 172 173` | Compare the candidate against its signed receipt and source records. Review added, removed and modified inputs separately. These are historical records. |
| Reusing an effect check | `python3 -B tools/automation_checks/effect.py RECEIPT EXPECTED --fixture FIXTURE --test TEST --release 171 172` | Use a recorded synthetic example. Independently specify id, cls, seat, level, context, method, coldRestored and staleRefused true, plus observable outcomes. Each candidate must match the recorded source identity. Exit 1 flags a mismatch, 2 invalid input. |
| Equipment update | `node tests/automation-gear.cjs` or add `--webgl --capture` with local Playwright and Chromium | Test real paired actions and slot order. The rendering option includes the base checks, Hide and a front/rear pixel comparison. Inspect flags visually. The capture option writes into the designated private gear evidence directory. |
| Choosing changed equipment views | `node tools/automation_checks/gear-impact.cjs --latest` | Each capture writes a new private run with matching catalog, proof and image when rendered. Use `--run DIRECTORY` for a particular full capture. Use `--before PREVIOUS --proof OLD_CAPTURE` for historical files. A filtered family or pairs-only check cannot serve as a full baseline. |
| A recorded history marker changes | `node tests/automation-history.cjs` | Compares stripped fields at three replay boundaries. Keep the existing reader fixtures for behavior. |
| Encounter supplements | `node tests/overnight-focus-bridge.cjs` or `node tests/overnight-buffs.cjs` | Both use `yardV1` for field or square encounters without live spell authority. |
| Replay or visual test observers | `node tests/automation-journey.cjs` | Checks message envelopes, rejection handling, uniform identity and comparison failures. Use the real `tests/room-hero.cjs` check for pooled rendering changes. |
| An approved disposable APK comparison | `node tools/automation_checks/journey-compare.cjs REFERENCE` | Pipe one extracted fixture entry to stdin under pipefail. Retains mandatory cmp. A failure reports lengths and hashes without contents. Keep both original package and identity gates. |
| Witnessed catalog comparison | `node tools/automation_checks/frames.cjs OLD_JSON NEW_JSON` | On an already authorized catalog run, add `--frame-index` and retain the final report JSON in private evidence. Unlit, changed, missing and no-route results are separate. The comparer cannot detect a shader-only change. An old aggregate lacks the required index. |
| Timing-sensitive work | `python3 -B tools/automation_checks/guard.py RUN -- node tests/automation-history.cjs` | Opt in only for authorized, interruptible local fixtures. PAUSE stops the launched group, TIMING suspends it until clear. A marker present at startup or missing run directory defers with 75. No retries. Do not wrap a release, migration, live job or another agent. |

The tools themselves have focused synthetic checks in `tests/automation-*`. No command here schedules work or requests a player test.


## Recheck and count without replay

Repeat the final triage command with `--check` to compare an existing review with the original decisions and current file digests. A mismatch identifies which inputs need review. Keep the earlier capture and write a new output directory after checking changed paths.

To measure a future development batch, the coordinator and each contributor can use the existing local counter reader in their own authorized session. Use an existing, dedicated private run name and stable distinct role labels. Use a new folder for each batch.

```sh
python3 -B tools/automation_checks/meter.py start RUN --agent ROLE
python3 -B tools/automation_checks/meter.py finish RUN --agent ROLE
python3 -B tools/automation_checks/meter.py collect RUN
```

Run start at the contributor's first checkpoint and finish after their last completed call. The coordinator collects once when all contributors have finished. Collection creates a new implementation-usage.json for the review. Start and finish must be in the same thread. Unchanged, missing and discontinuous counters are unavailable. The meter writes only local counter anchors, hashed identity and counts. These are provisional thread intervals, distinct from weekly account limits. Keep release-only measurement with the publishing tool.
