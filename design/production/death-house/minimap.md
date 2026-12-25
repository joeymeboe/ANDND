# M · Find your way through Death House

[Coordination](README.md) · Chat 2, World · Brain Tree 3×2 · Revision 1 · Local implementation

**Player goal** — See where the selected adventurer is, which way they face when known, how the current floor fits together and how to return along a discovered route. Switching characters, reloading or entering combat must never reveal another character’s discoveries or move the party. The map changes scale and floor emphasis independently of the main camera.

**Scope** — The three branches cover measured spaces, phone controls and the join to the actual dungeon. Two levels allow separate work on the public example while room evidence is pending. This expands the local parts of [#20](../20.md), [#26](../26.md) and [#18](../18.md). Keep their original evidence and IDs. Exclude outward travel, other regions, new character models and phone delivery.

**Baseline** — The [room reader](../../../evidence/production/20/session40.md) supports 15 of 16 staged locations and 30 of 32 directions. Those counts describe the prototype. H.1.1 defines the full local inventory. The [personal Trail](../../../evidence/production/20/observation40.md) records visits. Its labels and staged poses cannot establish measured positions. The [encounter board](../../../evidence/production/20/board40.md) uses a separate coordinate system. Reuse the [public tower controls](../../../evidence/production/31/chart38.log) and [phone controls](../../../evidence/production/26/room40.md) where unchanged.

**Owners and boundaries** — Chat 2 owns the restricted map package, `campaign/room-*`, [ContextMap](../../../game/minimap.js), [its styles](../../../game/minimap.css) and focused World tests. Chat 3 decides what each actor may traverse and see. Chat 1 owns shared runtime edits, saves, signing and delivery. Work on disposable sessions offline. Keep source coordinates, private maps, screenshots and histories in private storage. Record only safe counts, checksums, version pairs, defects and test commands in the schedule and [World handoff](../map-handoff.md). No player saves, API, device transfer or human acceptance are needed for this plan.

**Handoffs** — The table lists local prerequisites. Apply the following cross-chat prerequisites as well. Window numbers describe one proposed order. When waiting on evidence, run an independent window first.

- H.1.1 supplies a versioned private roster of local location IDs and candidate directional links for M.1.3, including gaps in the original sixteen. M.1.1 and M.2.1 can begin from existing material.
- M.1 publishes a private geometry revision for H.2.3. Each location and direction carries its source reference, floor frame, scale, supported cells and heights, landing alternatives, occupancy results and explicit holds. An unsupported return stays closed. A geometry result never authorizes travel.
- H.2 supplies M.3.1 with the matching permission graph, witnessed locations and cells per actor, current action IDs and legal transitions. Reuse the [observation interface](../../../campaign/room-observation40.cjs) with the selected actor and current committed head. Provisional extensions must be confirmed with Chat 3 before integration. Keep the revision match on the desktop. Only a filtered display packet reaches Android.

## Execution schedule

All nine SMART tasks and four integration checks are expanded. Planned active effort is **31–73 hours**, including **6–14 hours** of integration. Work through W8 accounts for **20–48 hours** in the listed order. Estimates are provisional for one World implementer sharing time with the creator. Reprice W3 after H.1.1, especially if the full roster requires new surveys. Count survey and handoff waits separately. Elapsed time remains uncertain until those inputs arrive. The reset is a scope checkpoint. At that point record remaining work without extending the map beyond Death House.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Inventory existing floor measurements | — | W1 | 2–4 | complete | [Review](../../../evidence/production/death-house/geometry43.md) |
| 1.2 | 1 | 2 | Check the withheld landing and return | 1.1 | W2 | 3–7 | complete | [Review](../../../evidence/production/death-house/geometry43.md) |
| 1.3 | 1 | 2 | Fit the full local roster | — | W3 | 5–15 | complete | [Review](../../../evidence/production/death-house/geometry43.md) |
| 1 | root | 1 | Deliver the geometry review | 1.1 1.2 1.3 | W4 | 2–4 | complete | [Review](../../../evidence/production/death-house/geometry43.md) |
| 2.1 | 2 | 2 | Limit the map to personal discovery | — | W5 | 2–4 | complete | [Review](../../../evidence/production/death-house/map-ui.md) |
| 2.2 | 2 | 2 | Make position, floors and scale legible | 2.1 | W6 | 3–6 | complete | [Review](../../../evidence/production/death-house/map-ui.md) |
| 2.3 | 2 | 2 | Make map controls accessible and reversible | 2.2 | W7 | 2–5 | complete | [Review](../../../evidence/production/death-house/map-ui.md) |
| 2 | root | 1 | Prove the phone controls on the tower | 2.1 2.2 2.3 | W8 | 1–3 | complete | [Review](../../../evidence/production/death-house/map-ui.md) |
| 3.1 | 3 | 2 | Build actor-specific dungeon views | 1 2 | W9 | 3–7 | complete | [Reader 5 replay](../../../evidence/production/death-house/world43-replay.md) |
| 3.2 | 3 | 2 | Keep navigation and combat in sync | 3.1 | W10 | 3–6 | complete | [Reader 5 replay](../../../evidence/production/death-house/world43-replay.md) |
| 3.3 | 3 | 2 | Restore discoveries without leaking state | 3.1 3.2 | W11 | 2–5 | complete | [Reader 5 replay](../../../evidence/production/death-house/world43-replay.md) |
| 3 | root | 1 | Verify the real interior at phone sizes | 3.1 3.2 3.3 | W12 | 2–4 | complete | [Reader 5 replay](../../../evidence/production/death-house/world43-replay.md) |
| root | — | 0 | Hand off a complete local map | 1 2 3 | W13 | 1–3 | complete | [Reader 5 replay](../../../evidence/production/death-house/world43-replay.md) |

## Work records

### 1.1 · Inventory existing floor measurements

- **Specific** — Build a private comparison of staged models, existing map fits, floor axes, cell scale, height ranges, measured centers and named transitions for the landing review.
- **Measurable** — Compare the 16 staged locations and 32 directions against the pinned model revision. Record totals for supported, inconsistent and missing measurements with no unclassified entry.
- **Achievable** — Chat 2 using the [opening survey](../../../evidence/production/20/intro35.md), room reader and local map package. No prerequisites.
- **Relevant** — The geometry review must distinguish real floor positions from display-only staging.
- **Time-bound** — Start at implementation start. Finish in W1, provisionally 2–4 active hours.
- **Execution** — Pin the package, compare registrations, mark unsupported dimensions and publish the aggregate inventory.

### 1.2 · Check the withheld landing and return

- **Specific** — Give the geometry review a two-direction placement test for the missing connection, covering solo travel, party arrivals, a separated companion and blocked target cells.
- **Measurable** — Replay both approaches and inverse paths under each occupancy case. Require distinct legal adjacent positions or explicit denial without moving anyone. Record each decision and retain the exact unsupported return condition if one remains.
- **Achievable** — Chat 2 using the W1 register and [return evidence](../../../evidence/production/25/return40.md). Requires 1.1. Provisional placement depends on measured support. Compare both thresholds and document missing evidence.
- **Relevant** — Chat 3 needs a safe destination and a way back before opening the passage.
- **Time-bound** — Start after prerequisites clear. Finish in W2, provisionally 3–7 active hours.
- **Execution** — Reconstruct both ends, test occupied alternatives, check immediate reverse travel and classify any unresolved placement for Chat 3.

### 1.3 · Fit the full local roster

- **Specific** — Reconcile every H.1.1 location and local connection against the private source floors. Supply supported geometry for gaps beyond the staged set, including stairs, vertical offsets and independent landing frames.
- **Measurable** — Join by stable ID and revision. Check common scale, orientation and shared boundaries against source controls. Record missing, ambiguous and verified fits. Require one disposition for each roster entry and no inferred playable coordinates.
- **Achievable** — Chat 2 using the source floor plans and local calibration tools. Within M — No prerequisites. The external H.1.1 roster is mandatory. Provisional sizing depends on counting rooms without usable measurements.
- **Relevant** — The final map must cover the whole local dungeon. The original sample cannot define that boundary.
- **Time-bound** — Start at implementation start if H.1.1 is available, otherwise on receipt. Finish in W3, provisionally 5–15 active hours.
- **Execution** — Count uncovered entries, revise the estimate, register the missing floor surfaces and compare each placement against an independent source mark or hold it for review.

## 1 · Deliver the geometry review

**Integration** — Chat 2 in W4, 2–4 active hours. Requires 1.1, 1.2, 1.3. Join the inventories and return checks by source revision. Give H.2.3 a restricted package of verified placements and reasoned exclusions, including a specific action to resolve each hold.

**Acceptance** — Pass when every roster ID and direction has one review result, stale references fail and no unsupported landing is offered. Record coverage and the package revision. A completed review may retain holds. Any missing required placement keeps full acceptance open.

### 2.1 · Limit the map to personal discovery

- **Specific** — Extend the [tower fixture](../../../tests/minimap-fixture.cjs) with two actors, partial observations, locked and hidden paths, an unvisited floor and stale revisions for map controls.
- **Measurable** — Vary only unseen spaces and the other actor’s history. Require identical selected-actor display data, labels and hit targets. Record paired digests and verify that a locked visible route has no travel action.
- **Achievable** — Chat 2 using the public fixture, [observation examples](../../../tests/world-observation40.cjs) and existing filtering rules. No prerequisites.
- **Relevant** — A contextual view must preserve discovery without relying on a fully visible public floor.
- **Time-bound** — Start at implementation start. Finish in W5, provisionally 2–4 active hours. Bring this forward during a survey wait.
- **Execution** — Build contrasting histories, filter them before painting, compare outputs, then carry the cases into W6.

### 2.2 · Make position, floors and scale legible

- **Specific** — Adapt the 3D view to mark the selected adventurer, observed facing and current floor. Fade obstructing walls and other witnessed floors, retain known stair links and automatically fit the view to tight passages or broader rooms.
- **Measurable** — Compare a narrow corridor, open room and two-floor return. Require a visible active marker, larger scale in the narrow view, legible known stairs, no guessed facing and no movement of fixed scenery in the main view. Capture public frames and scale readings.
- **Achievable** — Chat 2 using ContextMap, the [public example](../../../tests/minimap-demo.cjs) and the W5 observation pairs. Requires 2.1.
- **Relevant** — The player can locate their floor and recover the route without working the main camera.
- **Time-bound** — Start after prerequisites clear. Finish in W6, provisionally 3–6 active hours.
- **Execution** — Use known cells to select the visible extent, center on the active pose, adjust depth and wall visibility, then compare the same journey in reverse.

### 2.3 · Make map controls accessible and reversible

- **Specific** — Preserve compact and expanded modes, current-floor labels, passive prior floors, text Trail, Back and focus return. Supply an accessible position summary and leave room for Stop.
- **Measurable** — At 320×568 and 390×844 with regular and large text, tap each control, navigate with focus and use reduced motion. Require readable labels, no overlapping controls, Back to the opener, no writer calls from browsing and no accidental steps. Record the control matrix.
- **Achievable** — Chat 2 using the [room controls test](../../../tests/minimap-room40.cjs), existing map styles and local browser fixtures. Requires 2.2.
- **Relevant** — A usable phone map must remain operable during character switches and after a walk is interrupted.
- **Time-bound** — Start after prerequisites clear. Finish in W7, provisionally 2–5 active hours.
- **Execution** — Toggle map size and floors, attempt opening during motion, stop, reopen, close and inspect active focus and layout.

## 2 · Prove the phone controls on the tower

**Integration** — Chat 2 in W8, 1–3 active hours. Requires 2.1, 2.2, 2.3. Run the partial-observation tower journey with an actor switch, a crossing, a cold reopen and a return at both sizes. Recheck [fixed scenery](../../../tests/square-steady-ui.cjs) and [interior controls](../../../tests/interior-controls.cjs) for changed movement behavior.

**Acceptance** — Pass when both actors recover their own known floors, zoom follows visible context, the main camera stays steady on a floor, focus returns and no marker reveals an unknown destination. Save the public comparison for the dungeon adapter.

### 3.1 · Build actor-specific dungeon views

- **Specific** — Join the H.2 reader and W4 geometry in [room-session40](../../../campaign/room-session40.cjs). Supply ContextMap with verified positions, personal observed cells and witnessed passage labels for the same play, actor and revision.
- **Measurable** — Compare two actors with different histories. Reject mismatches in actor, revision and selected state. Require unknown cells and labels to be absent from the phone payload and a missing position to yield the personal Trail only. Record safe counts of emitted and rejected views.
- **Achievable** — Chat 2 using the W4 package, W8 view and matching H.2 permissions. Requires 1, 2. Resolve any missing visibility fields with Chat 3 before accepting the join.
- **Relevant** — The metric map must reflect the character’s actual knowledge in the dungeon.
- **Time-bound** — Start after prerequisites clear, including H.2. Finish in W9, provisionally 3–7 active hours.
- **Execution** — Validate the committed head, intersect personal observations and measured cells, convert to local coordinates, clear stale views and recheck generated packets.

### 3.2 · Keep navigation and combat in sync

- **Specific** — Bind any actionable visible map passage to the same current reader choice as the room marker and label. Keep the encounter chart separate. Hide unavailable transitions and return to the personal room map when the reader allows it.
- **Measurable** — Exercise direct taps, labels, both ends of a two-way passage, manual approach, Stop, rotation, stale taps and a tactical transition. Require a single commit for each legal crossing, none for a preview or cancellation, no automatic reverse crossing and no cross-board coordinates. Record decision counts and rejected requests.
- **Achievable** — Chat 2 using the [desktop traversal](../../../tests/world-session40.cjs) and [touch fixture](../../../tests/world-room-touch40.cjs). Requires 3.1.
- **Relevant** — A map gesture cannot bypass permission checks or send the party through twice.
- **Time-bound** — Start after prerequisites clear. Finish in W10, provisionally 3–6 active hours.
- **Execution** — Match each action to its live offer, keep prior floors passive, test locks and one-way cases, cancel mid-approach and switch between room and combat maps.

### 3.3 · Restore discoveries without leaking state

- **Specific** — Recover the correct chart or Trail from committed observations after interrupted replies, actor changes, re-entry and a cold restart. Clear previous views on disconnect, confirmation or conclusion as required by the reader.
- **Measurable** — Compare a disposable uninterrupted visit against a reopened copy on each floor and after separating the party. Require identical active pose, witnessed links, available labels and next decision, no duplicate travel and no residual map from a different play. Save redacted comparison results.
- **Achievable** — Chat 2 using the room adapter and [current client recovery cases](../../../evidence/production/31/client42.log). Requires 3.1, 3.2.
- **Relevant** — Finding the way back should survive a lost connection and preserve private discoveries.
- **Time-bound** — Start after prerequisites clear. Finish in W11, provisionally 2–5 active hours.
- **Execution** — Dispose the old view, restore from the authorized reader, compare reopened and uninterrupted histories, then switch characters and plays.

## 3 · Verify the real interior at phone sizes

**Integration** — Chat 2 in W12, 2–4 active hours. Requires 3.1, 3.2, 3.3. Cover each approved interior floor, the recovered connection, a separated party and an encounter return using the actual private projections at both phone sizes. Trace from the visible room to a discovered stair and back.

**Acceptance** — Pass when the authorized position and return are legible, unsupported observations stay hidden, focus and tap behavior hold through resume and the old connection works in both legal directions. Record per-floor and return counts. Keep physical phone testing separate.

## root · Hand off a complete local map

**Integration** — Chat 2 in W13, 1–3 active hours. Requires 1, 2, 3. Reconcile the complete H.1.1 roster with H.2 permissions and W12 coverage on matching revisions. Hand Chat 1 the adapter, scoped assets, any required shared-runtime patch and focused tests.

**Acceptance** — Pass when every required local space has verified geometry, each permitted traversal and return has supporting observations and the contextual map works across all required interior floors. Trail-only fallback protects a transient missing observation but cannot replace a missing floor. Record the release inputs and unresolved count, which must be zero for required placements. Reopen dependent checks when a source, permission or interface changes.
