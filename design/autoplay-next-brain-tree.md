# Automated tactical campaigns · Brain Tree 3 × 2

## Project brief

Revision 1 extends the [automated story player](autoplay-brain-tree.md) into public linked campaigns. Planning and execution are authorized. The delegated 3 × 2 choice assigns three tasks each to the pilot, linked journey and verification. All nine SMART tasks and four integrations are expanded for thirteen nodes. This record owns this milestone.

- R1 · Drive a public synthetic quest through real story and tactical actions using disposable saves.
- R2 · Complete The Floodgate, including party travel, two encounters, a quest item and a meaningful ending. Exercise withdrawals, interrupted walks, backtracking and at least eight seeds.
- R3 · Validate cold restarts against uninterrupted play, test negative controls and record reproducible aggregate evidence.

Reference inputs are campaign/game-runtime.cjs, campaign/square.json, game/area-store.js and game/square.js. The QA implementer owns campaign/autoplay-linked.cjs, tests/autoplay-next*, this record and evidence/autoplay-next/. The engine and content teams supply Square.complete, the public lockhouse-map.json and lockhouse-story.json for 2.1. If those inputs are pending, continue the synthetic run and prepare reusable restart controls. Validate the actual files before completing 2.1. No private data, release, API or phone is required.

## Execution schedule

Needs lists blocking inputs. Windows are proposed in sequence for one implementer with no supplied deadline or budget. Estimated active effort is **13–26 hours**, including **4–8 hours** for integration. The first playable linked journey accounts for **8–16 hours**. These are provisional human estimates. Elapsed time depends on capacity and the handoff of the engine and both public fixtures. The external wait for 2.1 ends with those handoffs. The table holds execution status and evidence for all records.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Validate the story and map binding | — | W1 | 1–2 | complete | report.json · invalid binding |
| 1.2 | 1 | 2 | Pilot legal turns | 1.1 | W2 | 1–2 | complete | report.json · Shield and both actors |
| 1.3 | 1 | 2 | Connect the ending | 1.2 | W3 | 1–2 | complete | report.json · home ending |
| 1 | root | 1 | Play the synthetic quest | 1.1 1.2 1.3 | W4 | 1–2 | complete | report.json · seed 3 |
| 2.1 | 2 | 2 | Traverse the linked campaign | 1 | W5 | 1–2 | complete | route.md · seed 7 |
| 2.2 | 2 | 2 | Exercise return trips and withdrawal | 2.1 | W6 | 1–2 | complete | report.json · detour and carrier cases |
| 2.3 | 2 | 2 | Check multiple seeds | 2.1 | W7 | 1–2 | complete | report.json · seeds 0–15 |
| 2 | root | 1 | Prove the linked journey | 1 2.1 2.2 2.3 | W8 | 1–2 | complete | report.json · all three endings |
| 3.1 | 3 | 2 | Reconstruct interrupted saves | 2 | W9 | 1–2 | complete | report.json · 351 linked restarts |
| 3.2 | 3 | 2 | Detect false completions | 2 3.1 | W10 | 1–2 | complete | report.json · 13 fault controls |
| 3.3 | 3 | 2 | Save reproducible evidence | 3.2 | W11 | 1–2 | complete | route.md and report.json |
| 3 | root | 1 | Verify recovery and diagnostics | 2 3.1 3.2 3.3 | W12 | 1–2 | complete | Repeated byte comparison passed |
| root | — | 0 | Play a linked tactical campaign | 1 2 3 | W13 | 1–2 | complete | Validation and replay below |

## Work records

### 1.1 · Validate the story and map binding

- **Specific** — Load a synthetic public quest and prepare the same pack and read interface for The Floodgate.
- **Measurable** — Pack and decode a valid binding and reject a missing encounter fact. Record the validation result.
- **Achievable** — QA implementer using Area, Square and the public square fixture. No prerequisites.
- **Relevant** — R1 starts every run with a verified world.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours.
- **Execution** — Choose a fixed play identity, use a seeded wizard and companion, and isolate both save generations.

### 1.2 · Pilot legal turns

- **Specific** — Drive Square requests for the active hero, companion, enemies and pending reaction owners.
- **Measurable** — Clear the synthetic engagement using both player characters and observe at least one reaction or tie. Record action counts.
- **Achievable** — QA implementer using Square.step and measured floor geometry. Requires 1.1.
- **Relevant** — R1 gives the pilot replayable decisions without editing combat state.
- **Time-bound** — W2, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Choose a visible target, approach if necessary, aim and confirm, then advance to the next actor. Limit decisions per phase.

### 1.3 · Connect the ending

- **Specific** — Return an encounter result to the story through AreaStore and choose an offered finish action.
- **Measurable** — Complete the synthetic quest and check exactly one witnessed victory and one ending. Record the IDs or counts.
- **Achievable** — QA implementer using AreaPlay.options, AreaPlay.request and AreaStore. Requires 1.2.
- **Relevant** — R1 verifies that combat affects the story.
- **Time-bound** — W3, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check the reader options before and after the engagement and send a confirmed conclusion.

## 1 · Play the synthetic quest

**Integration** — QA implementer in W4, after prerequisites clear. Allow 1–2 active hours. Requires 1.1, 1.2, 1.3. Join the fixture, tactical pilot and ending into a complete in-memory play with deterministic history.

**Acceptance** — Pass when the synthetic quest goes from start to confirmed ending with both party members involved. Record the tested seed.

### 2.1 · Traverse the linked campaign

- **Specific** — Use the public lockhouse map and story, fight on two floors, secure the crank and return to the quay.
- **Measurable** — Verify both encounter outcomes, the item, required return and confirmed ending. Record a repeatable sequence for browser testing.
- **Achievable** — QA implementer using public Floodgate input files and Square.complete once provided by the integration team. Requires 1.
- **Relevant** — R2 validates the actual campaign rules.
- **Time-bound** — W5, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check that every earlier phase lacks the completion reward. Traverse active passages and take the item through Square.

### 2.2 · Exercise return trips and withdrawal

- **Specific** — Test one interrupted approach, a companion-led return trip and a withdrawal with re-entry.
- **Measurable** — Verify Stop avoids an extra arrival, both leaders cross and re-entry preserves damage or resources. Capture outcomes and crossing counts.
- **Achievable** — QA implementer using the linked pilot and control variants. Requires 2.1.
- **Relevant** — R2 catches regressions in multi-floor travel and combat.
- **Time-bound** — W6, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Stop an approach, retry, reverse one passage and interrupt one engagement. Compare actor and foe resources.

### 2.3 · Check multiple seeds

- **Specific** — Run a fixed range of at least eight seeds using the same public rules.
- **Measurable** — Record wins, defeats and command counts. Pass with at least one confirmed ending and no invalid actions, hangs or unclassified results.
- **Achievable** — QA implementer using Node and the deterministic pilot. Requires 2.1.
- **Relevant** — R2 distinguishes a repeatable path from a single lucky roll.
- **Time-bound** — W7, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Bound each play and classify every seed by its actual ending or defeat.

## 2 · Prove the linked journey

**Integration** — QA implementer in W8, after prerequisites clear. Allow 1–2 active hours. Requires 1, 2.1, 2.2, 2.3. Combine baseline, interrupted and repeated plays in a single report.

**Acceptance** — Pass when the public adventure finishes, a withdrawal and a return trip are observed, and all seeds are classified. Record the totals.

### 3.1 · Reconstruct interrupted saves

- **Specific** — Compare persisted generations with fresh reconstructions at decisions and route boundaries.
- **Measurable** — Reload while aiming, moving and confirming. Record equal states across restarts and exactly one final reward after resumption.
- **Achievable** — QA implementer using AreaStore.open, AreaStore.inspect and Square validation. Requires 2.
- **Relevant** — R3 checks that interruption never invents progress.
- **Time-bound** — W9, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Reopen without cached object identity, validate played history and compare with the same uninterrupted decisions.

### 3.2 · Detect false completions

- **Specific** — Challenge the runner with invalid turns, unavailable options and false or repeated completion attempts.
- **Measurable** — Assert rejection or idempotence as appropriate and verify the valid checkpoint remains intact. Record controls and outcomes.
- **Achievable** — QA implementer using cloned public fixtures and disposable storage. Requires 2, 3.1.
- **Relevant** — R3 establishes that checks detect invalid results.
- **Time-bound** — W10, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Attempt a premature reward, invalid movement and an out-of-turn action, then compare the unchanged save with a valid final result.

### 3.3 · Save reproducible evidence

- **Specific** — Provide local commands, a documented play sequence and aggregate results under evidence/autoplay-next.
- **Measurable** — Run the suite twice and compare output bytes. Record matching reports free of player data.
- **Achievable** — QA implementer using the Node tests and public fixtures. Requires 3.2.
- **Relevant** — R3 lets reviewers repeat the checks from source.
- **Time-bound** — W11, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Run all fixtures, compare outputs and explain how to reproduce the selected journey.

## 3 · Verify recovery and diagnostics

**Integration** — QA implementer in W12, after prerequisites clear. Allow 1–2 active hours. Requires 2, 3.1, 3.2, 3.3. Combine the cold checks with the failed controls, repeat the linked suite, and review output for privacy.

**Acceptance** — Pass when restored states equal their originals, controls are caught and the report repeats. Save aggregate evidence.

## root · Play a linked tactical campaign

**Integration** — QA implementer in W13, after prerequisites clear. Allow 1–2 active hours. Requires 1, 2, 3. Reconcile the three branches, rerun the plan validator and compare synthetic and real linked play evidence.

**Acceptance** — Pass when R1–R3 pass together with a verified route, repeatable report and explicit coverage boundaries. Record commands and any remaining limits.

## Decisions and continuation

All 13 records passed. The [linked pilot](../campaign/autoplay-linked.cjs) uses the public map, story and matching binding from the app. See the [regression suite](../tests/autoplay-next.cjs), [aggregate evidence](../evidence/autoplay-next/report.json) and [seed 7 browser route](../evidence/autoplay-next/route.md). Bootstrap and decision saves use isolated two-generation disks in memory. Commands and confirmations pass through the production rules. The route document describes a reproducible input sequence. This suite has no browser or phone dependency.

- The synthetic quest ended with both travelers and 22 checkpoints. The normal linked route took 41 recorded actions. All 16 seeds reached a confirmed ending with four arrivals each.
- Seven linked scenarios covered all three conclusions and a deliberate defeat. Every scenario ran continuously and again with a fresh vault after every action. All 351 restored checkpoints matched. Sixteen additional final restores in the seed sweep are counted separately.
- Withdrawing and re-entering retained resources and enemy damage. Stopping during approach produced no arrival. The companion led a backtrack. A late crank delayed the award, and a waiting companion did not gain a missed fact on rejoining.
- The initial absent-carrier run exposed premature completion when the crank remained with a companion in the works. The engine team corrected the return condition. The regression now crosses back to fetch the carrier and verifies one eventual reward. A seed 13 variant used ordinary end turns and death saves while the companion carried the crank. The hero recovered it, cleared the loft and returned alone.
- Thirteen fault controls include stale movement, repeated commands, premature conclusions and a truncated spell-confirmation save. Recovery restored the aimed spell and charged exactly once. Two separate runs produced identical aggregate output.

Run from the project root with Node and Python. The document validator checks the plan. Compare fresh engine output against the saved evidence after any story, map, rules or storage change.

```sh
python3 -B tests/autoplay-next-tree.py
node tests/autoplay.cjs
set -o pipefail
node tests/autoplay-next.cjs | cmp - evidence/autoplay-next/report.json
```

Coverage is bounded to these public fixtures, inputs and seed ranges. The tactical pilot deliberately follows a fixed strategy. It does not claim exhaustive strategy coverage, device performance or live DM availability. No blocker remains for the linked milestone.

### Follow-up to 3.1 and 3.2 · Writer changes and recovery

The [handoff regression](../tests/autoplay-handoff.cjs) replays the seed 7 journey through the local app and chat writers. The [transcript](../evidence/autoplay-next/handoff.log) records 12 verified ownership changes, 12 interrupted transfers and a race between spell confirmations. The losing process could not commit. A single 3rd level slot was spent.

An initial run showed that a cached survey command could reach a fresh vault during a fight because the board and story have independent revisions. Its pending decision then prevented the last return from granting victory. The engine team added the reader guard. Eleven blocked submissions now leave both generations unchanged, and a new survey succeeds once the reader is available.

The [local scene adapter](../campaign/dm-scene.cjs) previously omitted pending targets and story confirmations on boards and displayed the active enemy during a hero reaction. Version 2 summaries include those decisions and the reaction owner. Version 1 checkpoints are checked against their original format and summarized from the verified state. Tests reject edited summaries for both versions.

The following checks passed on public data. The isolated Node subprocess timed out inside the sandbox and passed outside it. The Python bridge used a temporary pair of journals. No live campaign or provider was opened.

```sh
node tests/autoplay-handoff.cjs
node --test tests/dm-journal.cjs tests/dm-host.cjs tests/dm-tactics-storage.cjs
DM_FRESH=1 node tests/dm-journal.cjs
python3 -B tests/dm-bridge.py
```
