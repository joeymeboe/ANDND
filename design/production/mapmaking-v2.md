# Mapmaking Engine 2 · Brain Tree XX

December 15, 2026 · Revision 1 · Integrated and deployed. [Original desktop engine](mapmaking.md) · [Live Den](../../evidence/production/room-camera/v1/den/receipt.md) · [Room Builder](room-builder.md)

## Outcome

Given an authored room and its registered measurements, produce a fitted candidate, tell the owner what remains uncertain, and make a reviewed room playable without custom code per room. Preserve the approved Den, campaign choices, current saves, sight and the 0.53 client. Use local programs and existing evidence. No providers, player journal inspection, new travel rights or automatic approval of unresolved art. The 64 unfinished room decisions remain in Room Builder. Empty-room benchmark briefs are experiments. Compare with 49/75 on first fit and 74/75 after four agent edits. Report program retries separately from interventions. A higher success rate is a target, never grounds to relax a clearance.

This is a new tree after v1. Its 4 × 2 shape gives 16 leaves, four lane integrations and the root, 21 nodes. IDs below belong to v2 only. V1's survey feeds 1, stock and solver feed 2, studio and personal observer feed 3, runner and deployment feed 4. Parent of X.Y is X at depth 1. All X.Y leaves are depth 2. Branches are children of root at depth 0. The leaf order in each lane is its blocking order unless noted. Cross-lane specifications are references. Run the four lanes concurrently, join branches after their leaves and join root after all four branches. One executor per lane. Time windows are **uncorrected** provisional active minutes within the lane. No deadline. External waits, review time and elapsed work are separate and unmeasured.

## Interfaces and checks

Use CommonJS in campaign/mapmaking/v2. The space lane takes a v1 input and register and reports measurements, proposals and visibility. Dress takes buildBatch inputs, options and provider revisions and returns v1 rows plus repair metrics. Runtime receives a trusted lookup of scene, registered and review by room ID. The host supplies all live state and choices. Release packages contain reviewed data alone. The automation log uses tree name mapmaking-v2 and task IDs. Branch receipts under evidence/production/mapmaking/v2 use the directory names below. Scope changes or failing observations reopen only the impacted work.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Infer candidate measurements from grid and room evidence | Check proposals against cell masks and record unresolved widths | Geometry owner, v1 register, start | Reduce hand measurement | 0–5 | Compare outlines and collect ambiguities | [Passed](../../evidence/production/mapmaking/v2/space/receipt.md) |
| 1.2 | Match reverse contacts and stair endpoints | Prove travel records unchanged and flag incompatible ends | Geometry, 1.1, registered contacts | Preserve crossings | 5–10 | Pair, classify, compare | [Passed](../../evidence/production/mapmaking/v2/space/receipt.md) |
| 1.3 | Compute permitted partial observations | Verify a concealed branch cannot expose its props or lights | Geometry, 1.2, sight routines | Handle bends safely | 10–19 | Precompute sight, crop, reject ambiguity | [Passed](../../evidence/production/mapmaking/v2/space/receipt.md) |
| 1.4 | Expose batch diagnostics | Count every input once across 65 without editing originals | Geometry, 1.3, frozen inputs | Group source decisions | 19–23 | Aggregate by cause and report | [Passed](../../evidence/production/mapmaking/v2/space/receipt.md) |
| 2.1 | Preserve object meaning in the candidate list | Distinguish shelving functions in a focused case | Furnishing owner, v1 library, start | Avoid inappropriate substitutions | 0–5 | Filter by allowed purpose | [Passed](../../evidence/production/mapmaking/v2/dress/receipt.md) |
| 2.2 | Repair explicitly flexible decorative relationships | Keep hard bindings, protected areas and required roles intact | Furnishing, 2.1, solver | Replace brief edits | 5–12 | Find alternate supports and zones | [Passed](../../evidence/production/mapmaking/v2/dress/receipt.md) |
| 2.3 | Retry only applicable failures | Trace program retries, no manual placement or repeated successful fits | Furnishing, 2.2, runner | Control work per change | 12–19 | Rank, retry, retain evidence | [Passed](../../evidence/production/mapmaking/v2/dress/receipt.md) |
| 2.4 | Repeat the original first-brief benchmark | Report matched roles, controls, holds and conflicts for ten cases | Furnishing, 2.3, local cases-first | Separate autonomous fits from manual correction | 19–25 | Fit the original sample and compare | [Passed](../../evidence/production/mapmaking/v2/dress/receipt.md) |
| 3.1 | Resolve current offers and object conditions | No spent inspection offered, no invented action | Runtime owner, v1 observer, start | Keep actions current | 0–6 | Reconcile bindings with actor | [Passed](../../evidence/production/mapmaking/v2/runtime/receipt.md) |
| 3.2 | Project trusted records with one reader | Den and independent case work without room-specific branches | Runtime, 3.1, lookup spec | Eliminate custom adapters | 6–12 | Select by room, project, preserve fallback | [Passed](../../evidence/production/mapmaking/v2/runtime/receipt.md) |
| 3.3 | Select opening angle and cut wall art | Check focus and consistent transformed points and cuts | Runtime, 3.2, reviewed surfaces | Reduce manual camera work | 12–20 | Evaluate bearings and wall attachments | [Passed](../../evidence/production/mapmaking/v2/runtime/receipt.md) |
| 3.4 | Integrate partial observation and state | Show only allowed markers after changes, safe fallback on rejection | Runtime, 3.3 and 1.3 | Protect changing rooms | 20–25 | Compare projections on two states | [Passed](../../evidence/production/mapmaking/v2/runtime/receipt.md) |
| 4.1 | Collect automation opportunities for any agent | Merge duplicate findings and preserve separate task IDs | Lead, project instructions, start | Reduce coordinator copying | 0–4 | Record notes and join handoffs | [Passed](../../evidence/production/mapmaking/v2/root/receipt.md) |
| 4.2 | Build a versioned room catalog | Verify room and review fingerprints, reject drift and skip identical records | Lead, 4.1, approved data | Incremental publication | 4–13 | Stage records and an atomic index | [Passed](../../evidence/production/mapmaking/v2/root/receipt.md) |
| 4.3 | Generate disposable visits | Match old actions, interact, restore and return with no player data | Lead, 4.2, visit and session interfaces | Avoid duplicate tests | 13–21 | Derive routes from current offers | [Passed](../../evidence/production/mapmaking/v2/root/receipt.md) |
| 4.4 | Connect host, publisher and change detection | Unchanged publication is a no-op and rollback restores the prior index | Lead, 4.3, 3.2 | Deliver updates without editing live game rules | 21–26 | Rehearse, activate and restore in isolation | [Passed](../../evidence/production/mapmaking/v2/root/receipt.md) |

## Integration schedule

All integration allowances below are **uncorrected** active minutes after the listed children. Inputs are the outputs identified above. Record real checks in the linked receipts. The integration opportunities report covers every lane.

| ID | Owner and blocking children | Integration method and acceptance | Allowance | Status |
|---|---|---|---|---|
| 1 | Geometry 1.1–1.4 | Join survey, sight and contact results in space. Validate source invariants and one partial case. | 3 | Passed |
| 2 | Furnishing 2.1–2.4 | Join role selection and retry in dress. Compare original cases, report any unsolved. | 3 | Passed |
| 3 | Runtime 3.1–3.4 | Join reader, camera and conditions in runtime. Refuse stale observations and keep choices. | 3 | Passed |
| 4 | Lead 4.1–4.4 | Check a prepared change, stable redo and rollback with the release and reporting tools. | 3 | Passed |
| root | Lead 1, 2, 3, 4 | Exercise the combined staged host on the approved Den, an independent projection and the batch pipeline. Check unchanged saves, selective updates, reported exceptions and combined automation report. | 5 | Passed |

## Execution record

All 16 tasks, four branch integrations and the root passed. Earlier estimates above are the original **uncorrected** forecasts. No active-effort timer was recorded. [Combined result and scoped checks](../../evidence/production/mapmaking/v2/root/receipt.md) · [Automation report](../../evidence/production/mapmaking/v2/root/automation.md) · [Operator guide](../../campaign/mapmaking/v2/README.md).

The four owners worked in parallel. The runtime consumes the space projection directly, keeping the offline authoring tools off the service. The root connected all four branches in an offline compiler and promoted the already approved reference to the new host. Desktop 0.53c reported ready on December 15 at 2:02 PM MST. The 0.53 client is installed. No Android update was needed.

The ten-case benchmark improved from 49 to 74 required placements on the original briefs with pre-fit repairs enabled. Six test cases retain holds. In the separate production inventory 64 rooms still need decisions under [Room Builder](room-builder.md). The foyer rehearsal succeeded in isolation and is first in the private visit queue. Reuse that evidence when resolving its outstanding source decision.
