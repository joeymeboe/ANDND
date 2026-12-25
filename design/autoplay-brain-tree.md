# Automated story playtesting · Brain Tree 3 × 2

## Project brief

Revision 1 covers planning and execution of the first automated player milestone for ANDND 0.16. The delegated XX choice gives search, diagnosis and reproducibility three tasks apiece. All nine SMART tasks and four integrations are expanded, for thirteen nodes. This is the authoritative work record.

- R1 · Explore story choices in the public Last Ferry adventure and synthetic areas using the same rules as the app. Find both Ferry endings deterministically.
- R2 · Identify missing or broken passage controls, unwitnessed clues, unreachable endings and states with no route to any ending. Require independent, failing examples.
- R3 · Recover after each command in representative paths, test retries, and save repeatable checks and aggregate evidence.

Reference inputs are the existing campaign/game-runtime.cjs, game/area-ui.js and game/ferry.json. The QA implementer owns campaign/autoplay.cjs, tests/autoplay*, this plan and evidence/autoplay/. No live save, private campaign, API, Android build or release is involved. Treat each ending as terminal, use one seed per search and distinguish limits from conclusive results. Tactical play, free text and phone gestures remain outside this milestone.

## Execution schedule

Needs lists blocking inputs. Windows are proposed in sequence for one implementer with no external waits, supplied deadline or budget. Estimated active effort is **13–26 hours**, including **4–8 hours** for integration. The first playable search with diagnostics accounts for **8–16 hours**. These are provisional human estimates. Elapsed time depends on available capacity and graph size. The table holds execution status and evidence for all records.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Load disposable adventures | — | W1 | 1–2 | complete | checks.log · seeded plays and source |
| 1.2 | 1 | 2 | List offered story actions | 1.1 | W2 | 1–2 | complete | checks.log · controls and signals |
| 1.3 | 1 | 2 | Bound the search | 1.2 | W3 | 1–2 | complete | checks.log · limits and cycles |
| 1 | root | 1 | Explore player decisions | 1.1 1.2 1.3 | W4 | 1–2 | complete | report.json · 444 states |
| 2.1 | 2 | 2 | Check routes in both directions | 1 | W5 | 1–2 | complete | checks.log · route faults |
| 2.2 | 2 | 2 | Check clue visibility | 1 | W6 | 1–2 | complete | checks.log · clue leak |
| 2.3 | 2 | 2 | Trace stranded states | 1 | W7 | 1–2 | complete | checks.log · softlock and unreachable |
| 2 | root | 1 | Diagnose story failures | 1 2.1 2.2 2.3 | W8 | 1–2 | complete | checks.log · five story fault classes |
| 3.1 | 3 | 2 | Replay across restarts | 2 | W9 | 1–2 | complete | report.json · 12 restarts and retries |
| 3.2 | 3 | 2 | Challenge the checks | 2 3.1 | W10 | 1–2 | complete | checks.log · injected divergence |
| 3.3 | 3 | 2 | Publish aggregate results | 3.2 | W11 | 1–2 | complete | report.json · byte comparison passed |
| 3 | root | 1 | Verify reproducibility | 2 3.1 3.2 3.3 | W12 | 1–2 | complete | checks.log and report.json |
| root | — | 0 | Automate story playtesting | 1 2 3 | W13 | 1–2 | complete | Tree, suite and CLI checks below |

## Work records

### 1.1 · Load disposable adventures

- **Specific** — Decode the public Ferry file and generated fixtures into fresh seeded plays for the runner.
- **Measurable** — Create twice with the same seed and compare every initial field. Record equal states and unchanged source bytes.
- **Achievable** — QA implementer using Node, Area.read and AreaPlay.create. No prerequisites.
- **Relevant** — R1 provides repeatable inputs to search.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours.
- **Execution** — Read the fixture, fix the play ID and seed, compare independent instances.

### 1.2 · List offered story actions

- **Specific** — Translate player view choices into typed commands, including the bell, waits and companion controls.
- **Measurable** — Check the opening, loft and confirmation menus. Record all 126 valid signals and ensure no movement while a decision is pending.
- **Achievable** — QA implementer using AreaPlay.view and options. Requires 1.1.
- **Relevant** — R1 restricts exploration to offered moves and player controls.
- **Time-bound** — W2, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check visible indices, expand inputs without reading answers and guard party commands.

### 1.3 · Bound the search

- **Specific** — Build a breadth-first graph of distinct story states, retaining predecessors and shortest paths.
- **Measurable** — Run a capped search and one with cycles. Record explicit incomplete status at the cap and a finite graph for the loop.
- **Achievable** — QA implementer using Node maps and AreaPlay.step. Requires 1.2.
- **Relevant** — R1 makes cycles cheap and supports reproducing findings.
- **Time-bound** — W3, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Key decision fields, retain representative histories, add reverse edges and stop at endings.

## 1 · Explore player decisions

**Integration** — QA implementer in W4, after prerequisites clear. Allow 1–2 active hours. Requires 1.1, 1.2, 1.3. Join the loader, menu adapter and graph traversal in campaign/autoplay.cjs. Run Ferry twice under a fixed state limit.

**Acceptance** — Pass when Ferry reaches both authored outcomes with identical counts and paths across runs. Record graph size and outcome lengths.

### 2.1 · Check routes in both directions

- **Specific** — Audit eligible route choices and compare each arrival with its authored destination.
- **Measurable** — Remove a return option and corrupt an arrival independently. Record a location-specific fault for each and no fault on the clean route.
- **Achievable** — QA implementer using route metadata and the search graph. Requires 1.
- **Relevant** — R2 locates movement regressions among reachable choices.
- **Time-bound** — W5, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check gates, shared access, grouped movement and each visible return before traversing.

### 2.2 · Check clue visibility

- **Specific** — Compare the selected traveler’s rendered text against facts that traveler has yet to learn.
- **Measurable** — Inject an unknown fact into a visible field. Record a finding by ID only, and require no finding for a legitimate report.
- **Achievable** — QA implementer using AreaPlay.view and synthetic controls. Requires 1.
- **Relevant** — R2 catches full clue text escaping into the wrong view.
- **Time-bound** — W6, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Examine rendered strings including journals, vary the witness and withhold hidden text from diagnostics.

### 2.3 · Trace stranded states

- **Specific** — Compute reverse reachability from endings and compare observed endings to the authored targets.
- **Measurable** — Run a loop with no exit and a missing goal. Record both fault categories and suppress proof of absence on an incomplete search.
- **Achievable** — QA implementer using graph predecessors and terminal event IDs. Requires 1.
- **Relevant** — R2 separates an unwinnable branch from a globally missing ending.
- **Time-bound** — W7, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Mark states able to finish, retain a shortest failing path and check expected IDs.

## 2 · Diagnose story failures

**Integration** — QA implementer in W8, after prerequisites clear. Allow 1–2 active hours. Requires 1, 2.1, 2.2, 2.3. Combine graph checks with route and clue findings in one report and run positive and negative fixtures.

**Acceptance** — Pass when the clean adventure passes and each fault reaches the right category with a reproducible location or goal. Capture a count per control.

### 3.1 · Replay across restarts

- **Specific** — Reissue representative commands through disposable AreaStore snapshots and compare resumed plays with uninterrupted runs.
- **Measurable** — For both endings and a pending choice, reopen after each step and retry the command. Record exact equality and no duplicate consequences.
- **Achievable** — QA implementer using AreaStore.open and memory-backed slots. Requires 2.
- **Relevant** — R3 tests save continuity without any live writes.
- **Time-bound** — W9, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Build a temporary disk, commit commands, reopen each time and compare the play and visible view.

### 3.2 · Challenge the checks

- **Specific** — Package synthetic controls and public adventures in a repeatable Node regression suite.
- **Measurable** — Run every positive and negative case. Capture assertions for routes, privacy, stalled loops, goals, save divergence and limits.
- **Achievable** — QA implementer using Node assert and test doubles. Requires 2, 3.1.
- **Relevant** — R3 shows the checks detect known defects.
- **Time-bound** — W10, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Isolate mutations from production code, assert specific outcomes and verify unchanged source data.

### 3.3 · Publish aggregate results

- **Specific** — Expose a local runner and save a concise public report plus test transcript under evidence/autoplay.
- **Measurable** — Rerun the CLI and compare output byte for byte. Record its exit status and assert no player text or private paths in the report.
- **Achievable** — QA implementer using Node and the public fixture. Requires 3.2.
- **Relevant** — R3 supplies stable evidence and commands for follow-up.
- **Time-bound** — W11, after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Emit counts, compare two runs and record coverage limits alongside usage.

## 3 · Verify reproducibility

**Integration** — QA implementer in W12, after prerequisites clear. Allow 1–2 active hours. Requires 2, 3.1, 3.2, 3.3. Run the store replay, regression checks and aggregate CLI together from the workspace root.

**Acceptance** — Pass when the report agrees with tested counts, replay survives every restart and intentional regressions fail as expected. Save checks.log and report.json.

## root · Automate story playtesting

**Integration** — QA implementer in W13, after prerequisites clear. Allow 1–2 active hours. Requires 1, 2, 3. Validate this schedule and rerun the full public test suite and CLI. Reconcile coverage with R1 through R3 and link evidence.

**Acceptance** — Pass when all checks pass, both Ferry endings can be repeated, seeded defects are distinguished, and no private resources are required. Record final counts and limitations here.

## Decisions and continuation

The [linked tactical campaign follow-up](autoplay-next-brain-tree.md) covers encounters, quest endings and interrupted journeys. The original Ferry checks below remain the story baseline.

All 13 records passed for the public story milestone. The [automated player](../campaign/autoplay.cjs) loads the 0.16 shared runtime. The [regression suite](../tests/autoplay.cjs) verifies independent seeded starts, all 126 bell inputs, choice gating and both time controls. The [test transcript](../evidence/autoplay/checks.log) records the injected faults and clean checks. The [aggregate report](../evidence/autoplay/report.json) contains no action paths, player text or save data.

The Ferry run visited 444 distinct story states and attempted 14,712 commands. Both endings were reachable, including paths where one traveler shared the discovery with the other. Across four paths the runner reopened a disposable save after each of 12 commands. All matched uninterrupted play and retrying each command caused no second write. Separate fixtures cover confirmation, cancellation and a seeded draw. No stranded state was found on the clean sample. The one-way fixture demonstrates a trap that still permits switching characters.

Run from the project root. The schedule validator checks the document. The suite checks behavior and the CLI exits unsuccessfully for failed or incomplete runs. Compare the saved evidence before relying on it again.

```sh
python3 -B tests/autoplay-tree.py
node tests/autoplay.cjs
node campaign/autoplay.cjs
node campaign/autoplay.cjs | cmp - evidence/autoplay/report.json
```

To test another public story in Node, pass a validated Area.read result to explore(area, {seed, maxStates, maxSteps}). The defaults are 16, 10000 states and 100000 commands. The result keeps paths by ending and the first failing path for each issue in memory. For an unreachable ending the path is empty. Pass the same area, seed and action array to replay to reproduce a path. Use report for aggregate verification including restarts.

This check models the story reader and journal controls. It merges histories that have the same decision state, scans rendered text for complete unknown fact strings, and treats a reached ending as terminal. The shortest path can include a correct guess. The extra shared-clue paths check a run with an actual report between travelers. A single seed cannot cover all random outcomes. The search returns incomplete for encounters, absent ending definitions and exhausted budgets when no independent finding has already failed the run. No claim is made about tactical play, paraphrased spoilers, arbitrary conversation, or phone behavior.

No blocker remains for this milestone. On a rule change, compare the menu adapter with game/area-ui.js, review the state key against AreaPlay.step and rerun the checks. More public fixtures and seed sweeps can extend coverage independently.
