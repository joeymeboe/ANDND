# Campaign compiler and unified runtime

Brain Tree XX · Revision 2 · Tree name campaign-runtime64 · All nine leaves and four integrations complete for desktop play

Deliver two working systems together. Turn source notes and map evidence into a validated, versioned adventure, then play it through the ANDND interface with one persistent party, map, inventory, clock, consequences and combat history. Test a previously unused published adventure after the generic systems work. Count interventions, retries and session tokens separately. A passing scenario tests the supported slice only.

**Boundaries.** Work from [map preparation](../../campaign/mapmaking/autonomous63/README.md), [the encounter engine](../../campaign/consequences/README.md), existing game and reader modules, and disposable isolated saves. Use no player data, live game services, paid provider, trained vision or learned OCR. No changes to previous benchmarks. Do not distribute third-party content. Preserve the current campaign and signing identity. Follow Android delivery instructions for any finished playable phone update. Distinguish desktop in-game results from installation. No deadline or numeric budget supplied. Keep calls and testing focused.

## Tree and agreements

The helper confirms 3 × 2, nine leaves and four integrations, 13 nodes, fully expanded. Root has depth 0. Compiler (1), runtime (2), and client and benchmark (3) are its children at depth 1. Each row at depth 2 belongs to its integer parent. The shape separates two products and the end-to-end measurement, with a single writer per interface. All implementation and benchmark roles use Astra 6.3 Low. Coordinator owns plan, selection constraints, independent acceptance and combined reporting.

W is private/campaign-runtime64 and E is evidence/production/campaign-runtime64. Each role uses its own subdirectory for working data and evidence. Only redacted counts, freely distributable fixtures and public references go in public artifacts. Store only thread IDs privately in W/ROLE/thread.txt for the local token meter. Include task-keyed automation.json per branch. Original public control authored independently of the held-out scenario.

1 owns the pinned pack specification, CLI and fixture in campaign/compiler64. Share a minimal versioned JSON interface immediately with 2 and 3, covering stable IDs, source grid or survey, locations, links, costs, items, events, NPCs, combat definitions and objectives. Validate references and fail with precise unresolved records. No executable scenario scripts.
The prior desktop runtime is superseded as an integration target. Define open, restore, safe view, legal action and commit interfaces with 3 at dispatch. Bind the compiled pack revision and seed. Mutations pass through the writer. Save, replay, reject incompatible commands and support interrupted combat. Preserve identity and consequences across modes. No second combat minigame.
3 owns normal reader and packaging integration, test harness and launch instructions. Use the game interface with map taps, actions and existing combat presentation. Require the actual packaged game for acceptance. No preview-only or terminal substitution. The operator (3.3) starts with fresh context once 1–2 and 3.1–3.2 work. Select a legally reusable, unfamiliar keyed adventure with traversable map, combat and a persistent goal. Pin original and scope before measuring, no swapping out failures. Capture the unassisted result before any interpretation. Separate reused rules, new content decisions, source changes, infrastructure retries and engine repairs.

## SMART leaves

All planning allowances are **uncorrected** low-confidence active minutes. W1 begins at dispatch, W2 after shared interface availability, W3 after passing control, W4 after benchmark. Prepare in parallel using the above specifications. Blocking dependencies below apply to completion checks. External waiting for source access, browser startup or prerequisite completion is additional. No cyclic dependency on the held-out material.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Normalize source material and map evidence into typed author records | Control yields traceable IDs, unsupported input reports holds | Compiler Low, existing #63 conventions, no blocker | Transfer raw or assisted work | W1, 6 min | Complete. Authored notes and V2 survey pass. Revised scan separates list entries, see [rescan](../../evidence/production/campaign-runtime64/intake.json). |
| 1.2 | Bind actors, items, terrain, encounters and goals | Valid references resolve, invalid locations or targets fail specifically | Compiler Low after 1.1 | Avoid custom map code | W2, 6 min | Complete. Reference, terrain, gate and per-path reachability checks pass on controls. Custom timed logic needs simulation. |
| 1.3 | Emit pinned inert pack and operator instructions | Identical compilation matches, changed input is detected, control loads | Compiler Low after 1.2 | Repeatable handoff | W2, 4 min | Complete. Stable compiled bytes and source pins verified. [Guide](../../campaign/compiler64/README.md). |
| 2.1 | One writer for party, inventory, map, time and actions | Travel and pickup update legal state once, stale input refused | Runtime Low, spec then 1.1 | Shared progression | W1–2, 7 min | Complete. Single writer checks choices and prevents repeated commits. |
| 2.2 | Integrate combat and world consequences | Prior changes survive combat, actual attack resolves, return retains HP, objective and map | Runtime Low with 2.1 and 1.2 | Consistent play | W2, 9 min | Complete. Real grouped combat returns to exploration with HP and one advancing clock. Two alternate outcomes verified. |
| 2.3 | Persist and resume using validated pack and history | Restore mid-encounter and afterwards, detect corruption, reject double reward | Runtime Low after 2.2 and 1 | Campaign continuity | W2, 5 min | Complete. Interrupted fight, delayed event, reward and rejection checks pass. |
| 3.1 | Load a compiled pack in ANDND using the game client | Phone-width player opens and navigates the control by taps | Client Low, provisional interface then 2.1 | In-game play | W1–2, 8 min | The desktop test used an injected panel with RoomOrbit, CombatTracker and visible choices. Packaged gameplay remains unverified. |
| 3.2 | Exercise integrated interaction and recovery via game controls | Real browser actions start and resolve combat, reload and display persistent outcome | Client Low after 3.1 and 2 | Verify user pathway | W2, 7 min | Complete. Control at 320 pixels, 11 commands and two fresh loads. This is a desktop-only result. |
| 3.3 | Run a new adventure through frozen tools and actual interface | Preserve first attempt, source, coverage, verified actions, corrections, counter deltas and limits even on a hold | Fresh operator Low after 3.2 with separate workspace | Honest benchmark | W3, 10 min | Complete. Preserved unassisted hold, two assisted journeys and [decisions](../../evidence/production/campaign-runtime64/operator/decisions.json). |

## Integration schedule

| ID | Method, owner and acceptance | Window and status |
|---|---|---|
| 1 | Compiler joins 1.1–1.3. Pass reproducible public control and negative cases, publish handoff in E/compiler | W2, 2 min, complete. [Compiler acceptance](../../evidence/production/campaign-runtime64/compiler/receipt.md) and isolated rescan. |
| 2 | Runtime joins 2.1–2.3 with 1. Verify actual state, history and restoration on the same compiled control in E/runtime | W2, 3 min, complete. [Runtime acceptance](../../evidence/production/campaign-runtime64/runtime/receipt.md). |
| 3 | Client and operator join 3.1–3.3 with 2. Verify normal UI actions and frozen benchmark outcome, per-intervention records and independent counter evidence under E | W3, 3 min, complete. [Client](../../evidence/production/campaign-runtime64/client/receipt.md) and [operator](../../evidence/production/campaign-runtime64/operator/receipt.md) agree with saved histories. |
| root | Coordinator reconciles 1–3, tool and source fingerprints, negative controls, intervention and usage ledgers. Require genuine in-game receipt to claim playability. Document any follow-up and combine automation findings | W4, 3 min, complete. [Independent acceptance](../../evidence/production/campaign-runtime64/receipt.md) reconciles counts and scope. |

Reference interfaces allow all three implementers to start in parallel. Completion order is 1, 2, 3, root. Uncorrected elapsed allowance 35–65 minutes with overlap, excluding external waits. Most uncertain are source availability and normal reader compatibility. Record actual evidence here. No real save or production result follows from the shape or a control passing.

## Decisions and continuation

Revision 1 froze 18 inputs after the public control. The external adventure was held at intake. The operator kept the opening run and added a six-area adaptation from the same source. Both played through the normal desktop interface using isolated saves. Browser measurements use a phone-sized viewport. Neither a production phone build nor a faithful recreation of the complete published rules was attempted.

Revision 2 reopened only 1.1 and its review after the first benchmark. Numbered lists in prose generated false rooms. The new triage passed its independent synthetic check and the source-only rescan. The pack and runtime inputs for both journeys are equivalent, so the original browser evidence still applies. No task IDs changed. Next, automate reusable map and interaction proposals and check conditional reachability before author review. See [integrated automation findings](../../evidence/production/campaign-runtime64/automation.md).
