# Connect the Death House rooms into continuous floors

**0.119 extension** · [Explored floors and visible crossings](../../evidence/production/connected-floors/r119/receipt.md). Angled exploration now includes dimmed personal memory across registered levels. Camera → All floors separates the stack vertically for inspection. The displayed stair shape and spacing are illustrative. Actual travel and same-floor waypoints keep the earlier rules.

[Priority 1 · #38](../../ROADMAP.md#visual-continuity) · [Player on the map · #40](player-on-map.md) · December 15, 2026 · Revision 2 · [0.55 results and limits](../../evidence/production/player-on-map/release55.md)

**What the player sees.** Start in the Main hall with the Hunting Den unexplored. Tap the available door. The adventurer walks up to it, crosses once with the party when allowed and reveals the visible part of the den. The hall stays exactly where it was. Walk back, rotate the view and return. A player can zoom out to the explored floor or deliberately center the party. Stairs change the floor only when traversal succeeds. Returning restores the previous camera and that character’s discoveries.

**Scope.** Brain Tree XX, N = 4, M = 2. Sixteen tasks and five integrations, twenty-one nodes fully expanded. This is the floor portion of visual continuity. Creator tabs stay separate. Use the existing house, its legal routes and the free camera. No new adventure locations, automatic door triggers, new rules, assumed stair geometry or invented passages.

## Starting evidence and ownership before 0.55

- [The active catalog](../../evidence/production/mapmaking/finish/receipt.md) has 65 spaces and 431 placed pieces. [The handoff](map-handoff.md) identifies release54c. Preserve furniture revisions, dynamic interactions and old saves. An individual furnished visit does not prove adjacent rooms align.
- [The survey](../../evidence/production/death-house/geometry43.md) covers six grids. Of 67 location records, 65 are registered, one is a named threshold and one is excluded. There are 452 reviewed centers, 438 unobstructed in the survey. Join on identity and provenance, never on count or roster order.
- There are 144 directed transfers with reverse references. Of those, 140 have measured endpoints and four are named. Twelve of the 144 cross layers. There are 27 receiving ends without a surveyed two-person placement. Use the [journey evidence](../../evidence/production/death-house/world43-replay.md) and current host decisions. A reverse reference alone grants no right of return.
- **F** owns the measured room-to-floor transforms, per-observer discovery, cross-room camera continuity and passage handling. **A** supplies the [selected adventurer, local feet, tap handler and movement contract](player-on-map.md#shared-contract-with-connected-floors). Reuse [minimap](death-house/minimap.md), [house rules](death-house/house.md) and [camera](room-camera.md). The host stays authoritative. Reuse A’s movement path for the approach and the existing guarded action for the crossing.
- Chat 4 covered geometry and route replay, Chat 3 covered authorization and saves, and Chat 1 handled display, gestures, integration and delivery. Serialize changes to shared files through the [handoff procedure](../../tools/handoffs/README.md). Use disposable saves. Keep private layouts, identifiers and journey data outside the app, screenshots shared publicly and evidence logs. No provider or local model work.

**Rendering constraint.** The [Den alone](../../evidence/production/local-agents/v2/den-pair.md) used 17,630 triangles. The current [orbit reader](../../game/room-orbit.js#L22) accepts up to 12,000 vertices and 20,000 triangles per orbit. Keep a shared camera over separately loaded room meshes. Use remembered outlines at overview scale and keep interaction details only where authorized. Never shrink or shift a room to fit a packet. Keep the local hero buffer separate from room geometry.

## Tree and execution order

The windows and estimates below are the original forecast. Active effort was not separately metered across the four chats. Status tracks the implemented scope. See the release record for observed checks and limits. The SMART rows retain the original proposed checks.

IDs are local to F. A-prefixed dependencies are rows of the player plan. Read top to bottom for a serial order assuming A inputs are ready as needed. World can begin 1.1 while A starts. Overlap independent work with different owners. As soon as the first measured pair and the A contract are available, exercise that pair in branches 2 and 3. Resolve other room exceptions alongside it. Only the full coverage check waits for every exception to be classified.

Each window begins once its listed dependencies and owner are available. Finish the row within its **uncorrected**, low-confidence active-minute range before the next dependent window. No deadline supplied. Record actual effort, time waiting for dependencies, builds or transfers, and elapsed time separately. Re-estimate after the first two rooms if seam or device costs differ.

| ID | Parent | Depth | Outcome | Needs | Window | Minutes | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Revision and route crosswalk | — | F01 | 10–25 | integrated |
| 1.2 | 1 | 2 | Surveyed floor transforms | 1.1 | F02 | 25–60 | integrated |
| 1.3 | 1 | 2 | Doors, walls and stair pairs | 1.2 | F03 | 25–60 | integrated |
| 1.4 | 1 | 2 | Automatic seam and loop checks | 1.3 | F04 | 15–40 | integrated |
| 1 | root | 1 | Aligned floor register | 1.1 1.2 1.3 1.4 | F05 | 10–20 | integrated |
| 2.1 | 2 | 2 | Observer-specific floor visibility | 1.2 A2.1 | F06 | 25–55 | integrated |
| 2.2 | 2 | 2 | Bounded floor updates | 2.1 | F07 | 25–60 | integrated |
| 2.3 | 2 | 2 | One persistent floor camera | 2.2 A1 | F08 | 30–70 | integrated |
| 2.4 | 2 | 2 | Save and discovery recovery | 2.3 | F09 | 20–45 | integrated |
| 2 | root | 1 | Explorable personal floor | 2.1 2.2 2.3 2.4 | F10 | 10–25 | integrated |
| 3.1 | 3 | 2 | One passage action from either side | 1.3 A2 | F11 | 15–40 | integrated |
| 3.2 | 3 | 2 | Guarded approach and crossing | 3.1 | F12 | 20–45 | integrated |
| 3.3 | 3 | 2 | Party arrivals and stairs | 3.2 | F13 | 20–50 | integrated |
| 3.4 | 3 | 2 | Interrupted and restricted routes | 3.3 | F14 | 15–35 | integrated |
| 3 | root | 1 | Reversible authorized travel | 3.1 3.2 3.3 3.4 | F15 | 10–20 | integrated |
| 4.1 | 4 | 2 | Hall and den pilot | 2 3 A3 | F16 | 15–35 | integrated |
| 4.2 | 4 | 2 | Full route reconciliation | 1 4.1 | F17 | 25–75 | integrated |
| 4.3 | 4 | 2 | Device and reader recovery | 4.1 | F18 | 15–40 | sampled |
| 4.4 | 4 | 2 | Matched release candidate | 4.2 4.3 | F19 | 10–25 | integrated |
| 4 | root | 1 | Assembled house | 4.1 4.2 4.3 4.4 | F20 | 10–20 | integrated |
| root | — | 0 | Continuous playable floors | 1 2 3 4 Aroot | F21 | 10–25 | published |

**Uncorrected active effort** totals 360–870 minutes across roles including all five joins, excluding A. There is no comparable completed floor integration to calibrate this estimate. The largest uncertainty is how many already approved rooms have incompatible wall cuts. Report that count in 1.4 before revising 4.2.

## SMART task records

Each row uses the schedule’s blockers and window. Retain the input revisions, observed result and first failing case at each handoff. Proposed checks below are acceptance criteria.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Match live scenes to grids, anchors, control IDs and reciprocal endpoints | Reconcile every baseline count above with zero silent drops. Save a count and exception report | World joins [survey loader](../../campaign/room-geometry43.cjs) and [live lookup](../../campaign/mapmaking/v2/runtime/index.cjs) | Prevents stitching the wrong scene | F01 | Pin sources, join by ID, isolate stale or missing records |
| 1.2 | Convert local squares to a common five-foot floor grid with an inverse | Round-trip admitted centers and four headings. Require exact grid addresses and source agreement within existing survey tolerance. Store transform checks | World uses original origins, axes, pitch and north | Keeps figures, walls and floor taps aligned | F02 | Normalize axis direction and offsets, retain unknown heights, separate layers |
| 1.3 | Match both sides of each threshold and reconcile coincident wall faces | For the pilot show a single aperture, no double wall or floor gap, and unchanged collision on both sides. Save the seam view and variant list | World uses [room surfaces](../../campaign/room-surface43.cjs) and measured boundaries | Prevents visible jumps and false openings | F03 | Assign shared face ownership, bind the landing on each layer, retain named-only transitions |
| 1.4 | Generate a deterministic join audit for all directed edges | Check reverse identity, occupied footprints, shared boundaries and every independent closed loop. A displaced endpoint must fail. Record exceptions separately | World adapts [geometry checks](../../tests/house-geometry43.cjs) | Finds drift before hand alignment becomes routine | F04 | Compare world coordinates, flag duplicates, preserve a safe reader path for unresolved joins |
| 2.1 | Separate unknown fog, remembered shell and current details per actor | Compare two observers before and after exploration. Require zero undiscovered detail in payloads, labels, accessibility, picking or collision hints. Save redacted differences | DM reuses [personal discovery](../../tests/house-map-personal.cjs) and [projection](../../campaign/mapmaking/v2/runtime/projection.cjs) | Preserves secrets and each character’s knowledge | F06 | Filter before transmission, retain only witnessed structure, withdraw obsolete live targets |
| 2.2 | Send versioned visible pieces with invalidation and reuse | Measure largest wrapped reply against the [8 MiB limit](../../campaign/reply-limits.cjs) and every mesh against negotiated caps. Save byte and cache counts. Old clients still open rooms | DM and Client use [ZeroTier](../../game/zero-link44.js) and [RoomOrbit](../../game/room-orbit.js) | Keeps a full floor usable on a phone | F07 | Key by observer, floor, visibility and revision. Reuse geometry, bound memory, evict stale pieces and reject mixed revisions |
| 2.3 | Keep a floor camera through walking, Stop and same-floor transitions | With no gesture require identical framing and stationary reference points frame by frame at 320 and 390 px. Verify deliberate overview, pan, rotate, zoom and recenter. Save comparisons | Client composes A’s actor with [furnished orbit](../../campaign/room-orbit-furnished.cjs) and [RoomView](../../game/minimap.js) | The player sees one floor instead of successive pages | F08 | Retain pivot and scale as fog clears. Transform paths, labels, actor feet and effect anchors together |
| 2.4 | Restore the correct discovery and camera for each floor and character | Switch actors, load an older save, interrupt a fetch and return upstairs. Compare known cells and current legal targets with the host. Save mismatch counts | DM and Client reuse [reader checks](../../tests/house-reader-map43.cjs) | Prevents future knowledge leaking into an earlier save | F09 | Invalidate by play and head, rebuild from authorized facts, preserve compatible view preferences |
| 3.1 | Route visible near end, far end and label through the same action | On an authorized two-way door compare both ends, the label and manual approach. Require one action identity and the same cost. Walk past without crossing | Client uses A’s hit test and [existing choices](../../campaign/dm-house43.cjs) | Delivers the established controls | F11 | Bind available targets only, distinguish floor taps, preserve Back and confirmation |
| 3.2 | Commit the approach and crossing through the host exactly once | Compare direct and manual paths. Duplicate delivery, Stop, cancellation and a stale choice produce zero extra moves or charges. Save ledger deltas | DM reuses [crossings](../../campaign/dm-house-crossings43.cjs) | Keeps movement and consequences consistent | F12 | Recheck actor, revision, occupancy and costs. Discard uncommitted preview, settle at latest committed state |
| 3.3 | Place the party beside the matching opening and change layers on successful stairs | Check both leads, solo, grouped, separated, blocked and named endpoints. No stacked actors, invented landing or blocked bypass. Record refusals and reverse journeys | DM uses [transfer evidence](../../tests/house-map-transfers43.cjs) | Keeps both characters together when permitted | F13 | Resolve distinct approved positions, respect the 27 constrained ends, request a legal alternative if available |
| 3.4 | Preserve locks, hidden, directional, hazardous and encounter outcomes | Compare permitted and denied attempts before and after interruption. No leaked destination, unintended reverse, duplicate event or skipped cost. Save outcome differences | DM uses [existing outcome tests](../../tests/house-map-outcomes43.cjs) | Keeps house rules intact | F14 | Interrupt on changed conditions, reopen the appropriate panel, recover through host state |
| 4.1 | Walk Main hall to Hunting Den and back with the real adventurer and free camera | Confirm the source pair first. At both widths capture one approach, reveal, crossing, stop, return and reload with fixed landmarks and legal party positions | Lead combines 2 and 3 with A3 and [interaction checks](../interaction-consistency.md) | Proves the player experience early | F16 | Use a fresh disposable save, compare the manual path and labels, fix the smallest mismatch |
| 4.2 | Generate directed journey cases for every registered grid and scene | Account for 65 scenes and 144 directions, including refusals, four named transfers and twelve layer changes. Require no unexplained seam or outcome. Save totals by category | World and DM extend [paired map checks](../../tests/production-paired-map43.cjs) | Scales the pilot to the house | F17 | Reuse unchanged evidence, resolve measured exceptions, record legitimate limitations, replay affected neighbors |
| 4.3 | Exercise the largest observed payload and recovery paths | Capture peak bytes, resident geometry and frame timing. Require bounded reuse over repeated returns and usable controls after missing data, WebGL loss, reconnect or reader downgrade | Client uses [transport checks](../../tests/zero44.cjs) and legacy views | Protects the phone and existing installs | F18 | Profile a dense route, interrupt one update, recover without stale actions or a repeated crossing |
| 4.4 | Prepare a compatible client and desktop revision plus rollback | With disposable saves check prior reader, new reader and rollback. Record versions, save identity, manifest and recovery result. No lost selections or discoveries | Lead uses [build](../../game/build.cjs) and [delivery procedure](../../AGENTS.md#playtest-delivery) | Avoids stranding the installed game | F19 | Verify package identity, check last receipt, prepare the next unused release only when due |

## Integration and handoff

| ID | Owner and method | Required result and evidence |
|---|---|---|
| 1 | World joins 1.1–1.4 in F05 | Review the pinned register and pilot seam. Keep unresolved geometry visible to implementers and disabled in play until resolved. Route exceptions to 4.2 |
| 2 | Client joins 2.1–2.4 in F10 | With two observers prove personal fog, stable landmarks, authorized taps and recovery at both widths. Keep a bounded payload report |
| 3 | DM joins 3.1–3.4 in F15 | Compare each entry method and reverse with a manual legal journey. Check arrivals and state deltas including interrupted and refused cases |
| 4 | Lead joins 4.1–4.4 in F20 | Compare pilot and full-register results. Check [fixed scenery](../../tests/square-steady-ui.cjs) and [interior controls](../../tests/interior-controls.cjs) for shared movement changes. Preserve the matched rollback pair |
| root | Lead integrates 1–4 with Aroot in F21 | Confirm every surveyed room is accounted for, measured joins work and named limitations remain honest. Review the device-sized return journey and coverage report. Follow normal signed ZeroTier delivery for the finished build once, record the actual receipt, and retain the prior reader |

**Checkpoint.** The 0.55 reader and client share all 65 registered spaces and personal discovery. The host replay exercised all 144 directions. Only 50 have a shared two-sided cut. Preserve other travel presentations until a measured revision supports a change. Device profiling was limited to browser samples. [Integration and delivery](../../evidence/production/player-on-map/release55.md). Reopen only rows affected by changed inputs.
