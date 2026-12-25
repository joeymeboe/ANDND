# Walk a 3D adventurer through Death House

[Priority 1 · #40](../../ROADMAP.md#playable-3d-adventurer) · [Connected floors · #38](connected-floors.md) · December 15, 2026 · Revision 2 · [0.55 results and limits](../../evidence/production/player-on-map/release55.md)

**First playable result.** In the Hunting Den, tap a reachable spot beside a cabinet. The selected adventurer turns and walks there using the demo gait. The path shortens, Stop stays in reach and the room stays still. Tap a cabinet or its label to use the same available interaction. Walk to the hall doorway and stop there without crossing. Change characters and reopen the save. The correct figure occupies the last committed square.

**Scope.** Brain Tree XX, N = 3, M = 2. Nine tasks and four integrations, thirteen nodes fully expanded. The branches cover the figure, authorized movement and playable controls. Reuse one generic model for both party slots when visible. Selection and identity must be readable without color alone. Keep the existing combat screen, free street controls and [later eight-model work](27.md) separate. No provider, new art, live player data or local development worker is needed.

## Before 0.55

- The original [hero](../../art/actors.py) is packed by [the demo exporter](../../game/export.py) into [scene.bin](../../game/scene.bin). [Mesh metadata](../../game/scene.json) currently gives 28,896 vertices starting at 469,413. Re-read metadata at build time. The [demo renderer](../../game/renderer.js) deforms vertices. [Board3D prepare and pose](../../game/board3d.js#L592) supply distance, heading, gait and stair motion. Preserve these assets and behavior. [Art evidence](../../evidence/production/27/presentation.md).
- The [signed client build](../../game/build.cjs#L28) loads RoomOrbit and RoomView. It omits the large demo scene and board engine. [RoomView](../../game/minimap.js#L563) draws actor dots, approaches, labels and Stop. [RoomOrbit](../../game/room-orbit.js) draws static scenery. A separate dynamic actor draw can reuse the same projection and depth buffer.
- [House choices](../../campaign/dm-house43.cjs#L137) already distinguish ordinary steps, guarded actions and crossings. [Movement](../../campaign/dm-house-crossings43.cjs#L73) knows occupancy, approach paths, facing and legal seats. A drawn floor, visible prop or geometric route grants no action.
- The [paired rehearsal](../../evidence/production/local-agents/v2/den-pair.md) used a temporary fix to the [reference branch](../../campaign/mapmaking/v2/runtime/projection.cjs#L203). Reconcile the actual reader first. The rehearsal alone does not establish a deployed fix.

## Shared contract with connected floors

**A** owns the actor, the room-local movement interface and the single input handler. **F** owns the room-to-floor transforms, discovery views, link pairing and inter-room transitions. Both consume the existing host rules. The IDs below are local to A. A reference such as A2.2 in F means row 2.2 here.

- The frame extension is opt-in. Bind every observation and choice to the current play, actor, revision and head. Send only authorized actor slots, selected status, local anchor or witnessed path points, facing if known, and allowed targets. Preserve absent positions as absent. Never send private placement tables or use a stale choice.
- Use square units, +X right, +Y down, +Z up. A supplies local feet and facing to one transform, initially identity. F substitutes the measured transform. The actor, floor hit test, route, labels and spell anchors use the same camera. Draw the mesh once per visible actor from a shared local asset. No mesh in save files or repeated network replies.
- **Walking and preview differ.** Tap a floor destination to request legal movement. The host commits ordinary steps in order, rebuilding offers after each step. A manual walk to a landing ends there. An existing passage approach remains a reversible preview until its offered action and any confirmation succeed. Stop discards uncommitted motion. Never rewind committed steps or charge a preview. A stale reply requires a fresh view before any further input.
- The lead coordinates the [handoff](../../tools/handoffs/README.md) and independent review. World owns figure and projection work, DM owns state and choice validation, client owns phone input. Chat 2 supplied the figure, Chat 3 the movement rules and Chat 1 the controls and integration. Use one editor at a time per shared file.

## Tree and execution order

The windows and estimates below are the original forecast. Active effort was not separately metered across the four chats. Status tracks the implemented scope. See the release record for observed checks and limits. The SMART rows retain the original proposed checks.

Read rows top to bottom for the serial schedule. Needs lists blocking completions only. The source links above are available inputs. The time column gives **uncorrected** low-confidence active minutes, including verification. Start each window when its prerequisites and owner are available and finish before the next dependent window. No deadline supplied. GPU, build and transfer waits are separate. Record active and elapsed time at handoff. Different owners may overlap disjoint ready work.

| ID | Parent | Depth | Outcome | Needs | Window | Minutes | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Hero-only asset | — | A01 | 10–20 | integrated |
| 1.2 | 1 | 2 | Demo gait and facing | 1.1 | A02 | 15–35 | integrated |
| 1.3 | 1 | 2 | Actor pass in the real camera | 1.2 | A03 | 20–45 | integrated |
| 1 | root | 1 | Miniature on the ground | 1.1 1.2 1.3 | A04 | 5–15 | integrated |
| 2.1 | 2 | 2 | Current observer and visible anchors | — | A05 | 15–30 | integrated |
| 2.2 | 2 | 2 | Host route and interrupted steps | 2.1 | A06 | 25–60 | integrated |
| 2.3 | 2 | 2 | Destination picking and preview | 2.1 2.2 | A07 | 15–35 | integrated |
| 2 | root | 1 | One authorized movement path | 2.1 2.2 2.3 | A08 | 10–20 | integrated |
| 3.1 | 3 | 2 | Playable walk and Stop | 1 2 | A09 | 20–45 | integrated |
| 3.2 | 3 | 2 | Party, interactions and recovery | 3.1 | A10 | 15–35 | integrated |
| 3.3 | 3 | 2 | Phone compatibility and fallback | 3.2 | A11 | 10–25 | integrated |
| 3 | root | 1 | Device-sized room journey | 3.1 3.2 3.3 | A12 | 10–20 | integrated |
| root | — | 0 | Playable single-room milestone | 1 2 3 | A13 | 10–25 | published |

**Uncorrected active effort** totals 180–410 minutes across roles, including all four joins. There is no comparable completed phone integration to calibrate this estimate. The three starting tasks across the plans can overlap if separate editors cover the hero and the room register. With one World editor, do the asset extraction first and alternate with the register while DM checks the live projection.

## SMART task records

The schedule supplies each task's blockers, status, start condition and allowance. Each test below is a proposed acceptance check. Store restricted captures and replay details privately. Record counts, version, result and any first failure against the row before sign-off.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Extract just the demo hero and required colors into the phone build | Compare source and output vertex counts, attributes, bounds and hashes. Record size. Reject unrelated meshes | World uses the exporter and [asset checks](../../tests/production-assets.cjs) | Preserves the requested appearance and avoids bundling the demo | A01 | Find the named range, extract, inspect pack |
| 1.2 | Share or port the demo shader and pose math, including stride, heading and foot contact | Compare idle, half-step, turn and planted-foot samples to demo poses in four headings. Require matching stride phase, facing and grounded support foot. Save the pose sheet and maximum drift | World uses [actor sheet checks](../../tests/production-actor-sheet27.cjs) and Board3D | Prevents sliding, mirrored turns and hovering | A02 | Match scale and Y convention, sample motion, check reduced motion |
| 1.3 | Draw the miniature in RoomOrbit with the terrain camera and depth, using an approved test anchor | Rotate, zoom and pan at 320 and 390 px. Project feet within one CSS pixel of the anchor. Save views with foreground occlusion | World uses the existing orbit renderer and local mesh | Replaces the selected dot without flattening the model | A03 | Allocate a reusable actor buffer, draw with depth, test cutaways and disposal |
| 2.1 | Bind current actor and visible companion anchors to the furnished projection. Check the Den fingerprint variable against the live revision | A real disposable Den visit returns its furnished frame. Tampered fingerprints, absent actors and unwitnessed locations cannot gain a figure. Save positive and refusal results | DM uses [projection](../../campaign/mapmaking/v2/runtime/projection.cjs) and [room visits](../../campaign/mapmaking/v2/release/visit.cjs) | Places the right player in the actual room | A05 | Resolve the alias if still needed, preserve the guard, export only witnessed positions |
| 2.2 | Resolve tapped destinations to safe, same-room steps and revision-bound acknowledgements | Compare a multi-step tap with individual legal steps. Require identical position, consequences and cost. Occupied, hidden, blocked, expired or replayed requests never add a step. Log the first divergence | DM uses the neighbor graph, existing choices, obstacles and action ledger | Keeps movement consistent with rules and saves | A06 | Plan on permitted cells, recheck on commit, stop at hazards, choices, combat or a new obstruction |
| 2.3 | Map screen taps to admitted tiles and live targets after any camera change | Tap projected cell centers before and after rotation. Check the same targets fire once, drags and pinches fire zero times, ambiguous overlaps offer a choice. Save hit counts | Client uses [RoomView](../../game/minimap.js) and orbit projection | Matches demo tap controls without picking through walls | A07 | Share picking with labels, prioritize visible interactions, display the authorized path |
| 3.1 | Animate accepted travel, show path and reserve Stop in a stable panel | On stop mid-walk and at the final frame require zero extra steps, no status text, no scenery drift and no movement from camera gestures. Record frame comparisons | Client combines A1 and A2 with [demo controls](../../game/square-ui.js) | Makes the map playable with one tap | A09 | Interpolate between anchors, cancel remaining steps, settle at acknowledged feet |
| 3.2 | Handle switching actor, a visible companion, staged approach, interaction, combat handoff and resume | Test both slots, split and grouped positions, an inspection via object and label, interruption and cold resume. Compare cost, selections and state hashes, with no duplicated action | DM and client use [interaction rules](../interaction-consistency.md) | Preserves the party and established consequences | A10 | Clear stale paths, restore the latest state, exercise Back and confirmation from both entries |
| 3.3 | Negotiate actor support and preserve existing two-view and text controls | On 320 and 390 px record normal and reduced motion, asset failure, WebGL loss and legacy-reader results. Each offers the same legal actions without two selected markers | Client uses [ZeroTier negotiation](../../game/zero-link44.js), RoomView and signed-client packaging | Keeps old sessions playable during upgrades | A11 | Validate version and bounds, simulate failure, restore fallback and dispose listeners |

## Integration and handoff

| ID | Owner and method | Required result and evidence |
|---|---|---|
| 1 | World joins 1.1–1.3 in A04 | A phone-layout turntable and short walk show the same hero, stable foot placement, correct depth and no other demo assets |
| 2 | DM joins 2.1–2.3 in A08 | One tap-to-step trace matches the manual route. Preserve the observed-position contract for F. Distinguish walked squares from speculative passage steps |
| 3 | Client joins 3.1–3.3 in A12 | Run the first playable journey above at both widths with a disposable save. Reuse [room controls](../../tests/house-room-surface43.cjs) and [live interaction checks](../../tests/house-room-live43.cjs). Check [steady scenery](../../tests/square-steady-ui.cjs) and [interior controls](../../tests/interior-controls.cjs) for shared movement changes |
| root | Lead integrates 1, 2 and 3 in A13 | Verify the journey on the assembled client and matched desktop without a temporary patch. Keep package, signing and save identity. For a finished playable build follow [delivery](../../AGENTS.md#playtest-delivery) once, record actual receipt status and hand the accepted revision to F |

**Checkpoint.** The 0.55 client and desktop reader include the demo hero, current movement offers, tap destinations and Stop. The two-width den pilot passed. The fallback retains the existing controls. [Integration and delivery](../../evidence/production/player-on-map/release55.md). Reopen only rows affected by changed inputs.
