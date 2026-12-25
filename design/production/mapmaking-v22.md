# Mapmaking V2.2 · Brain Tree XX

December 15, 2026 · Revision 2 · Integrated · [V2.1](mapmaking-v21.md) · [Operator guide](../../campaign/mapmaking/v2/generate/README.md)

## Scope

Reduce repeated agent work from a local source map to a playable scene. Implement extraction of architecture, generation of room contents and verification through real gameplay. Finish necessary shared integration and try the entire unbuilt group before Joey's Friday flight. Friday December 18 is a target, with no departure time or usage budget given. Keep verification focused and offline. Reuse approved V2.1 inputs and protect current saves, deployment, action and visibility authority. No account calls to game providers. Separate renderable approximations from approved geometry. Do not publish a draft or treat withheld content as a complete interior.

Three different interfaces justify N = 3. M = 2 gives each one three concrete outputs. Shape helper verified nine leaves plus four integrations, 13 nodes fully expanded. Root depth zero owns 1, 2, 3 at depth one. Drop the final dot and number from each leaf to get its parent. Plan and status here are authoritative. Associated receipts contain verification detail.

### Inputs, dependencies and acceptance

The frozen V2 authoring inputs and register, current 65-room assessment, authored inventories, map evidence and released catalog are local inputs. The existing V2 compiler, catalog contract and playtest fixture are references available at kickoff. The independent branches can develop against them in parallel. 1 returns a registration, holds and evidence via derive(input, register, context). 2 takes that registration through populate(input, register, geometry, context), returning a compiler entry, fixed selections and evidence. 3 offers open({previous,snapshot}) and visit(id) with paired runtime frames or a stage failure. Root owns integration, rendering, counters and exceptions. The interfaces reference existing formats and allow isolated checks without waiting on sibling implementation.

Freeze every unbuilt input in the starting assessment without inspecting results or replacing difficult rooms. Count original and assisted outcomes separately, including skips and refusals. A technical pass needs a candidate seen on a real test journey, current actions, restore, return, reentry and interactive WebGL captures at both widths. A release must also have approved geometry, contents and visual review. These are separate metrics. Verify all IDs and baseline hashes, avoid repeat runs on unchanged results, and retain a private per-room log, token deltas and shared usage reading. Lack of source evidence, safe routes or rendering must have an explicit disposition. No minimum pass count assumed.

All windows are **uncorrected estimates** in minutes from kickoff, with one active worker per branch. Each window budgets the named role's work, no external waits assumed. Allow 30 minutes elapsed including integration, with substantial uncertainty in unusual source features, route lengths and rendering. This is a workload forecast, separate from the Friday target. The coordinator prepares integration while the three branches run.

## Schedule and leaf checks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution and status |
|---|---|---|---|---|---|---|
| 1.1 | Locate calibrated map and registered room inputs | Pin IDs and evidence, reject a mismatched input in branch check | architecture22, local maps and register, start | Retain source fidelity | 0–5 | Inspect dossier and resolve source · complete |
| 1.2 | Convert measured or sampled areas into loops and wall proposals | Validate footprint and distinguish measured area from approximation in receipt | architecture22 after 1.1, existing grid compiler | Remove repeated tracing | 5–10 | Extract mask and trace perimeter · complete |
| 1.3 | Resolve reciprocal openings and landing evidence | Check contact identity, preserve unresolved transfer or aperture in evidence | architecture22 after 1.2, survey contacts | Preserve navigation | 10–13 | Verify paired geometry · complete |
| 2.1 | Read local inventories and structured descriptions | Show known targets and explicit unsupported items in receipt | population22, authored inventories, start | Avoid marker transcription | 0–5 | Normalize requests and roles · complete |
| 2.2 | Translate counts, supports and locations to compiler input | Validate generated packet and parent associations on a scoped example | population22 after 2.1, existing asset and schema contracts | Replace manual poses | 5–10 | Select models and emit markers · complete |
| 2.3 | Fit compatible groups and report unmet intent | Record resolved placement or explicit failure, reject unsafe bindings | population22 after 2.2, solver | Keep inventory and action meaning | 10–13 | Apply constraints and count misses · complete |
| 3.1 | Reuse validated fresh and earned test journeys | Restore checkpoints only from replayed test decisions with verified state | play22, prior fixtures, start | Avoid repeating advancement manually | 0–5 | Prepare isolated starting states · complete |
| 3.2 | Find reachable approaches and returns | Every transition uses a current offer, a failed search reports its stage | play22 after 3.1, existing reader | Reach other rooms without warping | 5–10 | Search actions and verify destinations · complete |
| 3.3 | Verify interactions and restored views | Require real reentry and two captured frames or a recorded failure | play22 after 3.2, disposable campaigns | Hand off checkable game evidence | 10–13 | Pair views with metrics · complete |

| ID | Owner | Blocking dependencies | Integration method and evidence | Window | Status |
|---|---|---|---|---|---|
| 1 | architecture22 | 1.1–1.3 | Derive one scoped case, check immutable authority and preview boundary, save source receipt | 13–15 | complete |
| 2 | population22 | 2.1–2.3 | Exercise reusable generator through source and compiler with a focused case, record coverage | 13–15 | complete |
| 3 | play22 | 3.1–3.3 | Confirm legitimate journey or safe refusal with stage accounting, retain runner receipt | 13–15 | complete |
| root | coordinator | 1, 2, 3 | Integrate real candidate records, rehearsal, WebGL, material parity and scoring. Reconcile frozen roster, interventions, usage, publication boundary and next work | 15–30 | complete |

Dependency check follows each ordered three-leaf chain, then its parent, then root. No back edges. Early coordinator work includes scoped generator, comparison, counters and capture handling. The root run is the only full benchmark. Log setup separately from shared fixes, per-room changes, retries and visual judgments. Store identities, sources, token snapshots and captures privately. Record branch automation observations against the same IDs.

## Checkpoints

- Started 3:07 PM MST. Three dedicated workers assigned. Baseline 18 unbuilt records, 15 without registered outlines and three previously deployed rooms outside the cohort. Cohort and working source hashes frozen in the private V2 benchmark22 directory.

- 1.1–1.3 and 1 · [Architecture evidence](../../evidence/production/mapmaking/v22/architecture/receipt.md). Dense survey retained 58 samples and six scenic exclusions, including a correctly withheld off-perimeter contact. Task 1 used ordinal 11 as a development case.
- 2.1–2.3 and 2 · [Population evidence](../../evidence/production/mapmaking/v22/population/receipt.md). Development case 10 fit 20 placements and kept five unmatched actions unresolved. These two ordinals remain previously unbuilt at baseline but are not unseen holdouts.
- At 3:15 PM MST the desktop changed from 0.53c to 0.54 during development. Before any full run the coordinator retained the old manifest and updated only the host and stage pins. Verified the same three deployed records, same input, same registered assessment and same 18 identities. No study was added or removed.

- 3.1–3.3 and 3 · [Gameplay evidence](../../evidence/production/mapmaking/v22/play/receipt.md). Tested fresh and earned starts, current offers, route refusals, inspection, save, return and reentry. The focused fixture came from V2.1.
- Root · First pass on 18 unbuilt spaces yielded 17 scenes and 14 successful visits but no observed furniture. Four shared fixes and 11 targeted revisits yielded 18 scenes, 62 furniture placements, 15 successful visits and six with pieces in view. The candidate-to-release comparison on the original reader admitted one to both catalogs. The queue grouped remaining cases for content production. [Benchmark and publication](../../evidence/production/mapmaking/v22/root/receipt.md) · [Combined automation report](../../evidence/production/mapmaking/v22/root/automation.md).
- Integrated at 3:32 PM MST. Actual elapsed from 3:07 PM MST was approximately 25 minutes against the **uncorrected estimate** of 30 minutes. Workers ran concurrently. No separate measurement of active effort. The engine iteration and evaluation are complete. Remaining room authoring and withheld approvals are separate.
