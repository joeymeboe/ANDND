# 70 · Automatic playtesting

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13 accepted

Explore a data-only campaign through the offers actually available to a player. Produce reproducible success, failure and interrupted-save evidence. Retain unsolved paths and distinguish them from confirmed softlocks.

## What other games do

[ChoiceScript](https://www.choiceofgames.com/make-your-own-games/testing-choicescript-games-automatically/) pairs fast branch checks with repeated randomized play and hit counts. Its documentation identifies false alarms from shortcuts. [Factorio’s testing account](https://www.factorio.com/blog/post/fff-186) describes regularly running regressions to catch surprising cross-system breakage. Use cheap graph checks to guide actual play and promote only reproducible failures to regression cases.

## Inputs and decisions

[Journey checker](../../campaign/mapmaking/autonomous63/README.md), tests/expedition65.cjs, disposable pack saves and the [prior touch run](../../evidence/production/expedition65/audit/receipt.md). No player data, provider or live device required. Budgeted search cannot demonstrate that unvisited branches are impossible.

**Contract.** Use reader start, view, act, save and restore with explicit seeds. Emit seed, sequence of legal IDs, observable checkpoints, coverage by objective and trigger, and the shortest reproduced failure for #71. #69 geometry is an additional input when available.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. The work proceeds in table order, integrating each branch before starting the next. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Start when authorized with the #66 reader. Use reviewed fixtures for rule and map coverage until #67–69 provide new records. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 111 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Enumerate desired areas, triggers and endings from a validated pack. | Compare inventory with a hand-checked two-ending case. Require distinct outcomes and no missing mandatory gate. | Test author using the listed inputs after authorization | Define meaningful coverage. | After authorization, 7 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 1.2 | Create state keys for position, resources, world facts and pending effects. | Demonstrate identical cosmetic histories merge, while a different key or delayed trap stays distinct. | Test author using the listed inputs after 1.1 | Keep search tractable without masking failures. | After 1.1, 11 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 1.3 | Build deterministic exploration from only reader-issued actions. | Confirm the trace replays from its seed and reject a fabricated action. Record frontier and stopping reason. | Test author using the listed inputs after 1.2 | Keep the benchmark representative. | After 1.2, 12 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 2.1 | Choose next actions by uncovered goals and legal preconditions. | Produce both endings from the two-route control without injecting state or using a supplied walkthrough. | Simulation author using the listed inputs after 1 | Reduce authored play scripts. | After 1, 13 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 2.2 | Run seeded party and combat variations with explicit budgets. | Record sample and action counts, turn outcomes and uncovered branches. Classify a losing battle as defeat and exhaustion as unknown. | Simulation author using the listed inputs after 2.1 | Expose balance and tactics gaps. | After 2.1, 11 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 2.3 | Detect cycles, empty menus, stranded actors and invalid reloads. | Plant a real lock, a deliberate ending and an escapable loop. Require the lock alone to reproduce as a blocking fault. | Simulation author using the listed inputs after 2.2 | Avoid false softlocks. | After 2.2, 12 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 3.1 | Reduce a failure to the shortest reproducible trace found by replay. | Delete redundant commands and require the same fault code and checkpoint on fresh replay. | QA owner using the listed inputs after 2 | Make issues cheap to reproduce. | After 2, 8 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 3.2 | Replay selected routes with touch input and restore on phone-sized layouts. | Test 320 and 390 CSS pixels, including a marker behind a prop and a mid-turn reload. Require the intended single command and equal progress. | QA owner using the listed inputs after 3.1 | Catch inaccessible controls and save regressions. | After 3.1, 13 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 3.3 | Write a coverage report and persist changed regressions only. | Rerun the same pack and retain stable counts and failure IDs. Display unresolved and untested obligations alongside successes. | QA owner using the listed inputs after 3.2 | Avoid high-cost repetitive review. | After 3.2, 8 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Search model | 1.1–1.3 | Test author | Compare static possibilities to legal runtime choices. Preserve mutually exclusive states and bound repeated exploration. | 4 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 2 | Dynamic campaigns | 2.1–2.3 | Simulation author | Combine directed and sampled play. Report per-seed successes, defeats, unresolved paths and reproducible stalls separately. | 4 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| 3 | Player evidence | 3.1–3.3 | QA owner | Reconcile simulated results with rendered play and serialized state. Produce one trace per failure class for #71. | 4 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |
| root | Automatic playtesting | 1, 2, 3 | Coordinator | Demonstrate hands-off discovery of both known endings and a planted fault. Supply reproducible traces and unanswered cases rather than a single success verdict. | 4 min | complete · [evidence](../../evidence/production/automatic-playtesting70/receipt.md) |

## Evidence and continuation

The #66 reader and #67 packs produced both Reed outcomes and a reproducible two-command lock without walkthroughs. Both phone widths matched replay. Unexplored branches remain unknown. [Checks and boundaries](../../evidence/production/automatic-playtesting70/receipt.md) · [Intervention](../../evidence/production/automatic-playtesting70/interventions.json) · [Token counters](../../evidence/production/automatic-playtesting70/usage.json) · [Automation](../../evidence/production/automatic-playtesting70/automation.md)
