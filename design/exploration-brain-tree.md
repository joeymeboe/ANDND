# Stage 4 · Exploration and world

[Roadmap](../ROADMAP.md) · [Stage 3 evidence](../TESTING.md) · Brain Tree 6×2 · Revision 5 · ANDND 0.14

**First playable trip · W14** — Walk from Bell Lane into the bakery. Open the door, climb the stairs and look out of the loft shutter. Spot a landmark near the mill. Go back outside, close the app and come back. The shutter should be where you left it, the journal should contain one clue and your companion should be beside you.

**Full journey · W35** — Find a missing brass tally in the loft. Choose a route to the tower, avoid or confront the wolves and see whether the merchant is still there. Deliver the tally at the cart or leave it with Mara afterward. Revisit the bakery and see what changed. The search for Mara’s son stays playable even if you never enter the bakery.

**Scope** — Build the offline Bell Lane playtest. Six branches cover persistent places, playable interiors, travel and time, ownership and shops, quest consequences and verification. Each has six testable deliverables. All 36 tasks and seven integration checks are expanded, 43 nodes in total. This is the authoritative execution record. Joey approved controlling both characters and requested the earlier wolf duel’s 3D presentation for every combat.

## What the stage must prove

| Requirement | Observable result | Evidence to collect |
| --- | --- | --- |
| Places and discovery · 1, 2 | A visit, departure and return preserve floors, doors, actor positions and discoveries. Unseen content stays out of the view and controls. | Floor screenshots, round-trip saves and visibility assertions |
| Travel, hazards and rest · 3 | Waiting or changing route changes the encounter with the merchant. A failed skill check leaves a path forward. Pausing costs no game time. | Boundary cases, roll receipts and elapsed time comparisons |
| Inventory, shops and loot · 4 | Each object has one owner. Taking, trading, using and returning goods conserve quantities and money under retries. | Before and after ledgers, including consumed and returned items |
| Combat and exploration · 5 | The party starts battle where it stood. Victory leaves survivors on their cells. Withdrawal uses a known exit. Re-entry retains surviving opponents and wounds. | Per-actor position comparisons and interrupted handoffs |
| Quests and relationships · 5 | Finding the boy requires reaching the tower. The tally changes a later reply only when the speaker knows the outcome. Rewards settle once. | Journal, fact sources, replies and award snapshots |
| Continuity and delivery · 6, root | All 24 journey cases finish, recorded choices replay, older saves continue and an offline Android upgrade preserves the next decision. | Replay matrix, browser and emulator logs, build hashes and transfer outcome |

## Playtest decisions

- **One connected quest.** Keep Bell Lane, the 0.10 party, 2014 5e character and encounter rules, both wolf maps and the quiet detour. Add an original ground floor and loft behind the existing bakery exterior. Use nearby actions and the existing sheet. No extra test launcher. The shutter reveals a useful landmark for the safe path around the crossing. It never gates the main quest.
- **Time.** Start the merchant's departure timer once, at acceptance. Show the player the deadline in game time. Outbound costs are 10 minutes by the gate, 20 by the yard and 30 by the quiet route. A washed-out crossing before the gate adds 10 minutes on a cautious detour or failed assessment. Charge the combat time separately. At 30 minutes the merchant has left, including an arrival exactly on the bell. Compare a fast trip, an exact-boundary trip and a 30-minute wait. All must allow a return to Mara.
- **The economy.** One cart at the tower sells a replacement potion and a mundane trade good. Test a finite purse, finite stock and buyback of that good. The brass tally is a unique, unsellable delivery. The owner must be present to hand it over. A fallen carrier leaves it recoverable. With the cart gone, Mara accepts it. Neither delivery grants another level. Start with 50 copper, plus 25 in the chest. The merchant has 50 copper, two cloth rolls and one replacement potion. Buying cloth for 25 and selling it for 12 costs 13. The remaining 62 from both sources covers the 50 copper potion and leaves 12.
- **Bounded knowledge.** Let a character respond to a directly witnessed event or a deliberate report. Keep scripted facts for this quest. Defer campaign loading to stage 5 and the interactive DM to stage 6. No private campaign data, new ruleset, real-time background simulation or general economy in this build. The chat campaign stays paused.
- **3D acceptance.** Use the earlier wolf duel’s meshes on both maps. Keep a five-foot overlay for picking. In 2.2, 5.1, 5.2, 6.4 and 6.6 check camera controls, terrain, depth and projected input against saved cells. The mill yard needs its own wheel, river, bridge and obstacles. Reuse both classes and the original terrain rules.
- **Committed travel.** Choosing a route pays its full travel time. A gate retry after the first crossing costs 10 minutes. Returning by the yard costs 20. The shutter reveals the ten-minute safe path. A DC 12 Survival check can find it on the first trip. A miss costs 20 minutes in total. Room steps, previews, the walk home and revisits after discovery are free. A new round costs six seconds. The final round settles once. Quiet travel includes its board movement.

## Interfaces and inputs

Only the **Needs** column describes blocking dependencies. This brief and the links below are reference inputs available to every task. Integration windows include execution of the parent's own checks.

- **Address and view.** Use a versioned area ID, floor, local coordinate type, position and facing per actor. Keep continuous street coordinates in [navigation](../game/navigation.js) and axial cells on the [gate and yard](../game/tactics-map.js). Room and stair sockets define conversions. Preserve travel progress, pending interaction and approach. [Rendering](../game/renderer.js) starts from a street without interiors. Keep interior geometry and sight caches specific to map revision and floor. The retired [world exercise](../game/world.js) is a reference for filtered views only. Leave it outside the app.
- **Writer.** [BellQuest](../game/bell-quest.js) remains the command boundary. [BellSave](../game/bell-save.js) and [BellDisk](../android/src/io/joey/briarwick/BellDisk.java) preserve the same two generations and revision checks. Use v4 with a v5 refusal fixture. Read v1–v3 safely, including v3 battles that already have an initiative order, route, pending reaction or death save. Commit a migration on the next successful action at a safe boundary. Never restore rooms from the old street cache. An imported active search gets the full proposed timer once at migration. A completed report stays complete.
- **Clock and custody.** Project existing [party](../game/party.js) hours, cooldowns and rest history into integer seconds with one source of truth. Charge committed route legs and elapsed rounds, independent of the walking checkpoint frequency. Preserve [derived equipment](../game/characters.js) separately from portable stock. Import exactly the actor's saved zero or one potion, including a waiting member. The [battle engine](../game/tactics.js) reads and writes that same balance through a checked projection.
- **Consequences.** Record event ID, source action, actor, location, game time, witnesses and explicit recipients. Keep physical changes separate from facts learned. A cleared approach is distinct from reaching the tower in new saves. The original report flag and eligible roster retain their existing meanings. Existing 0.10 results must not replay the search.
- **Resources.** Use the [build guide](../game/BUILD.md), [encounter record](encounters-brain-tree.md), [rule exceptions](encounter-rules.md), [offline suite](../tests/independent.sh), [Android lifecycle checks](../tests/android-tactics.cjs) and [release guide](../android/README.md). The original owner labels describe responsibilities. Rendering, exploration controls, the engine and device checks were developed in parallel and verified together. Code belongs in `game/`, fixtures and checks in `tests/`, synthetic results under `evidence/exploration/`. Link actual files, commands, results or blockers to their schedule rows. Keep test fixtures and private files out of shipped content.

## Execution schedule

Read down for execution order and use IDs to find the corresponding record. Depth 2 is a task. Depths 1 and 0 are integrations. Windows include verification and finish before the next window starts. W14 connects the bakery, W21 adds time and route choices, W28 checks trade, W35 connects the complete quest and W42 verifies the candidate. W43 owns the finished release.

**Original planning estimates** — For one implementer working serially, active effort is **160–305 hours** including **22–44 hours** for integration. The first playable trip accounts for **53–99 hours** of the total. At six active hours per working day, allow roughly 27–51 working days for the stage before external delays. No deadline or budget was supplied. All ranges have low confidence. The estimates describe serial effort and do not measure the implementation time. Parallel development and reuse of the street renderer reduced the work.

**Dependency order** — Each window becomes eligible when its inputs pass. Independent implementation and fixture preparation may overlap. Aim to finish in the stated active hours. Assume no external wait for local tasks. Track any unavailable source, archive, emulator, signing or paired-phone access separately. Calendar time also depends on working days and access delays. While blocked, advance eligible independent work and update the order before resuming. No player feedback is required to run automated checks.

| ID | Parent | Depth | Outcome | Needs | Window | Active hours | Status | Evidence or blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Define areas, floors and paired exits | — | W1 | 3–5 | complete | [world](../game/explore.js) |
| 2.1 | 2 | 2 | Lay out a bakery with two usable floors | — | W2 | 3–6 | complete | [interiors](../game/interiors.js) |
| 1.2 | 1 | 2 | Define one durable world snapshot | 1.1 | W3 | 4–7 | complete | [save](../game/bell-save.js) |
| 1.3 | 1 | 2 | Commit a world interaction once | 1.2 | W4 | 4–8 | complete | [commands](../game/bell-quest.js) |
| 1.4 | 1 | 2 | Move the party between coordinate systems | 1.1 1.2 1.3 | W5 | 5–9 | complete | [floors](../evidence/exploration/floors.json) |
| 1.5 | 1 | 2 | Limit views to observed information | 1.1 1.2 | W6 | 3–6 | complete | [floors](../evidence/exploration/floors.json) |
| 1.6 | 1 | 2 | Import existing saves without relocating the party | 1.2 1.3 1.4 | W7 | 5–10 | complete | [import](../evidence/exploration/import.log) |
| 1 | root | 1 | A world that survives a restart | 1.1 1.2 1.3 1.4 1.5 1.6 | W8 | 3–6 | complete | [worldtest](../evidence/exploration/world.log) |
| 2.2 | 2 | 2 | Render an explorable interior on mobile | 1 2.1 | W9 | 5–9 | complete | [bakery](../evidence/exploration/android-bakery.png) |
| 2.3 | 2 | 2 | Open a door and cross its threshold | 2.2 1.3 1.4 | W10 | 4–7 | complete | [worldtest](../evidence/exploration/world.log) |
| 2.4 | 2 | 2 | Navigate the loft and return downstairs | 2.3 | W11 | 4–7 | complete | [loft](../evidence/exploration/android-loft.png) |
| 2.5 | 2 | 2 | Remember the open shutter and a discovered landmark | 2.4 1.5 | W12 | 3–6 | complete | [floors](../evidence/exploration/floors.json) |
| 2.6 | 2 | 2 | Resume a walk at the intended interaction | 2.3 2.4 2.5 | W13 | 4–7 | complete | [worldtest](../evidence/exploration/world.log) |
| 2 | root | 1 | First playable bakery round trip | 2.1 2.2 2.3 2.4 2.5 2.6 1 | W14 | 3–6 | complete | [floors](../evidence/exploration/floors.json) |
| 3.1 | 3 | 2 | Put elapsed time on one clock | 1 | W15 | 4–7 | complete | [world](../game/explore.js) |
| 3.2 | 3 | 2 | Schedule a departure the player can anticipate | 3.1 | W16 | 3–6 | complete | [boundary](../evidence/exploration/boundary.json) |
| 3.3 | 3 | 2 | Let waiting and rests change the world | 3.2 2 | W17 | 4–7 | complete | [worldtest](../evidence/exploration/world.log) |
| 3.4 | 3 | 2 | Offer routes with different costs | 2 3.2 | W18 | 4–8 | complete | [journeys](../evidence/exploration/journeys.json) |
| 3.5 | 3 | 2 | Save an exploration check with its actor | 1.3 3.1 | W19 | 3–6 | complete | [crossings](../evidence/exploration/crossings.json) |
| 3.6 | 3 | 2 | Resolve a risky crossing without a dead end | 3.4 3.5 | W20 | 3–6 | complete | [crossings](../evidence/exploration/crossings.json) |
| 3 | root | 1 | A journey with real time costs | 3.1 3.2 3.3 3.4 3.5 3.6 2 | W21 | 3–6 | complete | [journeys](../evidence/exploration/journeys.json) |
| 4.1 | 4 | 2 | Give objects and money a single owner | 1 | W22 | 4–7 | complete | [merchant](../evidence/exploration/merchant.json) |
| 4.2 | 4 | 2 | Reconcile consumables with combat | 4.1 | W23 | 4–7 | complete | [custody](../evidence/exploration/custody.json) |
| 4.3 | 4 | 2 | Collect a unique find and ordinary loot | 2.5 4.1 | W24 | 3–6 | complete | [worldtest](../evidence/exploration/world.log) |
| 4.4 | 4 | 2 | Transfer items without losing a quest object | 4.1 4.2 4.3 | W25 | 3–6 | complete | [custody](../evidence/exploration/custody.json) |
| 4.5 | 4 | 2 | Trade with a merchant before the bell | 3.2 4.1 4.2 | W26 | 4–8 | complete | [merchant](../evidence/exploration/merchant.json) |
| 4.6 | 4 | 2 | Expose inventory and trades in context | 2.2 4.3 4.4 4.5 | W27 | 4–7 | complete | [trade](../evidence/exploration/android-trade.png) |
| 4 | root | 1 | A persistent inventory and working shop | 4.1 4.2 4.3 4.4 4.5 4.6 3 | W28 | 3–6 | complete | [merchant](../evidence/exploration/merchant.json) |
| 5.1 | 5 | 2 | Start combat on the occupied hexes | 1.4 3 4.2 | W29 | 5–9 | complete | [boundary](../evidence/exploration/boundary.json) |
| 5.2 | 5 | 2 | Return from combat without a position reset | 5.1 4.4 | W30 | 5–9 | complete | [worldtest](../evidence/exploration/world.log) |
| 5.3 | 5 | 2 | Reach the watchtower on foot or by detour | 3.4 5.2 | W31 | 4–7 | complete | [journeys](../evidence/exploration/journeys.json) |
| 5.4 | 5 | 2 | Resolve the missing tally by two routes | 4 5.3 | W32 | 3–6 | complete | [journeys](../evidence/exploration/journeys.json) |
| 5.5 | 5 | 2 | Keep knowledge and trust specific to each person | 5.4 1.5 | W33 | 4–8 | complete | [merchant](../evidence/exploration/merchant.json) |
| 5.6 | 5 | 2 | Show the next objective and settle the report | 5.3 5.4 5.5 | W34 | 3–6 | complete | [boundary](../evidence/exploration/boundary.json) |
| 5 | root | 1 | An exploration quest with lasting consequences | 5.1 5.2 5.3 5.4 5.5 5.6 3 4 | W35 | 4–8 | complete | [replay](../evidence/exploration/replay.json) |
| 6.1 | 6 | 2 | Test upgrades and interrupted writes | 1.6 5 | W36 | 4–8 | complete | [import](../evidence/exploration/import.log) |
| 6.2 | 6 | 2 | Replay decisions across the whole journey | 2 3 4 5 | W37 | 4–8 | complete | [replay](../evidence/exploration/replay.json) |
| 6.3 | 6 | 2 | Exercise routes, timing and relationships together | 6.2 | W38 | 4–8 | complete | [journeys](../evidence/exploration/journeys.json) |
| 6.4 | 6 | 2 | Check phone navigation and hidden information | 2 3 4 5 | W39 | 4–8 | complete | [checks](../evidence/exploration/checks.log) |
| 6.5 | 6 | 2 | Verify one offline release candidate | 6.1 6.3 6.4 | W40 | 3–6 | complete | [checks](../evidence/exploration/checks.log) |
| 6.6 | 6 | 2 | Verify Android installation and reopening | 6.5 | W41 | 5–10 | complete | [android](../evidence/exploration/android.log) |
| 6 | root | 1 | A verified Android world update | 6.1 6.2 6.3 6.4 6.5 6.6 5 | W42 | 3–6 | complete | [android](../evidence/exploration/android.log) |
| root | — | 0 | Stage 4 exploration release for Bell Lane | 1 2 3 4 5 6 | W43 | 3–6 | complete | [delivery](../evidence/exploration/delivery.log) |

## 1 · A world that survives a restart

**Integration** — Proposed save integrator in W8 after all inputs pass. Allow 3–6 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4, 1.5, 1.6.

Combine linked areas, the save adapter, actor positions, filtered views and atomic commands. Move a synthetic party across a threshold on a fresh run and an imported run. Interrupt the transition at readback.

**Acceptance** — Pass when both runs preserve their exact next decision, actor IDs and legal locations, failed writes leave the prior generation usable and the next floor remains hidden. Archive the validated snapshot and transition traces.

### 1.1 · Define areas, floors and paired exits

- **Specific** — Produce a small area manifest and validator for the loader. Identify each map revision, floor, coordinate system, entry socket, return socket and encounter footprint.
- **Measurable** — Walk the directed graph from the lane and back. Require a valid landing and return path for every advertised exit. Reject missing floors, blocked landings and duplicate IDs. Record the diagram and rejected examples.
- **Achievable** — Proposed world designer using the roadmap, street bounds, gate and yard cells and the existing quest diagram. No prerequisites.
- **Relevant** — World state needs a stable address for every place a player can revisit.
- **Time-bound** — W1, at implementation start. Allow 3–5 active hours through verification.
- **Execution** — Sketch the loop, label coordinate types and author valid and broken links. Check reachability with each optional route disabled in turn.

### 1.2 · Define one durable world snapshot

- **Specific** — Extend the current quest schema with versioned locations, per-actor positions, time, object changes, explored IDs, ledgers, event flags and a suspended decision. Hand the agreed defaults to every system.
- **Measurable** — Round-trip a solo exterior and a joined loft state. Reject an unknown map, an absent owner, a cross-floor prompt and an illegal position. Save a field table and before and after comparisons.
- **Achievable** — Proposed save developer using BellSave, Party.validate and the area manifest. Requires 1.1.
- **Relevant** — Doors, clocks and inventories must agree on which visit and party the player is continuing.
- **Time-bound** — W3, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Specify the minimal saved differences from static content, define invariants, make invalid fixtures and verify that derived presentation data stays out of storage.

### 1.3 · Commit a world interaction once

- **Specific** — Add a validated interaction command carrying run, revision, actor, source location, object, action and pending choice ID. Commit world changes, costs, draws and journal effects together. Return a verified next decision to the view.
- **Measurable** — Repeat a door command, reuse its ID with a changed object, retry beyond 32 receipts and deny a write. Require exactly one effect, stale input rejected and the old state byte-identical on failure. Record receipts and both generations.
- **Achievable** — Proposed engine developer using BellQuest.step, generation readback, duplicate receipts and storage fault fixtures. Requires 1.2.
- **Relevant** — World actions must remain safe after rapid taps, interruptions and retries.
- **Time-bound** — W4, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Copy affected branches before mutation, keep unrelated walks and prompts intact, check availability before rolling and publish only after readback.

### 1.4 · Move the party between coordinate systems

- **Specific** — Implement a position adapter for continuous street coordinates, room cells and encounter hexes. Give each enrolled character an explicit legal landing, keep waiting members at their location and supply a deterministic formation for constrained doorways.
- **Measurable** — Move a solo hero and each class pair through matching exits. Block the second landing and reverse direction. Require distinct reachable placements or a refused move with both actors unchanged. Capture position traces including a waiting companion.
- **Achievable** — Proposed navigation developer using street paths, the axial grid and actor membership. Requires 1.1, 1.2, 1.3.
- **Relevant** — A stable formation prevents lost allies and unexplained jumps at transitions.
- **Time-bound** — W5, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Convert only at defined sockets, reserve destinations before moving, persist each character's address and verify inverse crossings and failure handling.

### 1.5 · Limit views to observed information

- **Specific** — Build a projection for the active floor with visible geometry, remembered landmarks, allowed interactions and accessible labels. Supply it to rendering, touch targeting, journal and navigation.
- **Measurable** — Place an undiscovered room directly above another. Inspect rendered data, action IDs, labels, hints and paths before and after discovery. Require zero early disclosures and no remote interaction after leaving. Archive redacted views and comparison cases.
- **Achievable** — Proposed view developer using existing visibility tests, discovery flags and synthetic two-floor layouts. Requires 1.1, 1.2.
- **Relevant** — Exploration needs a meaningful distinction between a place that exists and one the party has seen.
- **Time-bound** — W6, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Separate visibility now from memory, filter by floor and actor access, test a concealed exit and check that revisiting shows only entitled information.

### 1.6 · Import existing saves without relocating the party

- **Specific** — Add an in-memory migration for safe legacy states. Keep old fights, detours, active recovery and unresolved results under their saved contract until a safe boundary. Preserve coordinates, inventory balances, hours, awards, pending walks and route history.
- **Measurable** — Compare street, mid-walk, wounded yard, empty potion, pending reaction, rest and completed saves against 0.10. Require no write on read, no new award or replenishment and identical next legacy decision. Record conversions and refusal of an unsupported future schema.
- **Achievable** — Proposed migration developer using Party.upgrade, archived readers and the 0.10 checksum file. Provisional fixture gaps require a verified archive or a documented synthetic substitute. Requires 1.2, 1.3, 1.4.
- **Relevant** — A player testing stage three must be able to update without abandoning a run.
- **Time-bound** — W7, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Chain existing importers, define defaults for absent fields, move future-version tests beyond the new version and compare the first verified write with its original generation.

## 2 · First playable bakery round trip

**Integration** — Proposed playtest integrator in W14 after all inputs pass. Allow 3–6 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 1.

Build the bakery trip inside the existing offline quest. Enter from the lane, climb to the loft, open the shutter, leave and return. Repeat with a companion and after a cold start on each floor.

**Acceptance** — Pass when both runs return through the correct exits with the shutter and clue remembered once, party positions intact and no disconnected screen. Capture the initial and return views plus the interrupted route trace.

### 2.1 · Lay out a bakery with two usable floors

- **Specific** — Draft the counter, loft, stairs, street threshold and shutter as an original playable floor plan. Give the map author a named interaction and landing for each end of the route.
- **Measurable** — Trace entry, ascent, shutter, descent and exit on a narrow phone layout with two markers. Require an unambiguous reachable control at every step and enough free landing space for both members. Save annotated floor sketches.
- **Achievable** — Proposed level designer using the visible street facade, current camera framing and phone viewport fixtures. Provisional room dimensions are settled with a touch mockup. No prerequisites.
- **Relevant** — The first playable trip needs one small place with a recognizable purpose.
- **Time-bound** — W2, at implementation start. Allow 3–6 active hours through verification.
- **Execution** — Inspect the facade, sketch both floors to a consistent local scale, reserve stairs and companion cells and test the route without exposing hidden spaces.

### 2.2 · Render an explorable interior on mobile

- **Specific** — Create separate bakery and loft scenes using original local art. Load the active floor from the filtered view. Show current place, exit and nearby action while preserving pause, sheet and recovery controls. Use actual 3D cutaways, visible characters and projected interaction points.
- **Measurable** — Render both floors at two portrait widths and in landscape. Require no upstairs leakage, stale street controls or overlapping action targets and correct picking on every interactive cell. Capture frames and hit-test results.
- **Achievable** — Proposed interface developer using the renderer, current touch system and offline build script. Provisional rendering cost is checked in a disposable phone-sized build. Requires 1, 2.1.
- **Relevant** — Rooms must be usable on the same screen as the existing outdoor quest.
- **Time-bound** — W9, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Wire assets into the offline builder, adapt the camera and input mapping, mask inactive floors and compare touches with the intended coordinates.

### 2.3 · Open a door and cross its threshold

- **Specific** — Add contextual door controls. Let the player approach, open, cross, close and return from either side. Store one shared door state and the destination of any pending approach.
- **Measurable** — Test out of reach, occupied threshold, double tap, cancel and restart immediately before and after crossing. Require the same door state from both sides and exactly one transition with no trapped party. Record paths and saved states.
- **Achievable** — Proposed interaction developer using the facade, pathfinder, paired exits and quest writer. Requires 2.2, 1.3, 1.4.
- **Relevant** — An interior only connects to Bell Lane if entering and leaving are reliable.
- **Time-bound** — W10, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Bind the interaction to a specific door and revision, walk to its approach cell, revalidate occupancy, commit both landings together and discard stale callbacks.

### 2.4 · Navigate the loft and return downstairs

- **Specific** — Support walkable interior cells and stairs with an explicit destination floor. Preserve facing and party placement on landings. Make the way back clear from either floor.
- **Measurable** — Reverse a route midway, use the stairs twice, rotate, quit on the landing and reopen. Require the correct floor, unchanged doorway state, valid companion position and no old navigation callback. Archive the round trip and next choices.
- **Achievable** — Proposed movement developer using the floor plan, actor adapter and saved approach protocol. Requires 2.3.
- **Relevant** — Vertical movement must remain understandable when the same horizontal position exists on two floors.
- **Time-bound** — W11, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Place stair affordances, isolate floor-local paths, cancel the old walk when crossing and compare continuous and cold-start journeys.

### 2.5 · Remember the open shutter and a discovered landmark

- **Specific** — Let the party open the loft shutter to discover a landmark on the way to the mill. Persist its physical state and one journal clue. Leave the onward route available to players who skip the building.
- **Measurable** — Inspect before opening, after opening, after closing and after revisiting. Require the clue only after observation, no duplicate entry, remembered knowledge after closing and no live view through a closed shutter. Record snapshots and journal counts.
- **Achievable** — Proposed quest designer using the loft view, journal and object-change store. Requires 2.4, 1.5.
- **Relevant** — A visible change on returning makes persistent exploration tangible in the first playable check.
- **Time-bound** — W12, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Bind the shutter to sight and discovery independently, append the clue on first observation and test the skipped and repeated paths.

### 2.6 · Resume a walk at the intended interaction

- **Specific** — Restore a pending route with area, floor, actor, destination, next step and intended door, stairs or shutter interaction. Keep the legacy street cache from overwriting a room position.
- **Measurable** — Stop during approach, at the threshold and on the way back downstairs. Restore each save and compare to uninterrupted play. Require one intended interaction and no accidental conversation, time charge or return to the street. Save paired traces.
- **Achievable** — Proposed save and UI tester using the existing walk checkpoint, two generations and browser restart harness. Requires 2.3, 2.4, 2.5.
- **Relevant** — A player should be able to put the phone away anywhere in the first trip.
- **Time-bound** — W13, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Replace the street-only callback assumption, recheck the current floor before continuing and test stale target removal, cancellation and refused writes.

## 3 · A journey with real time costs

**Integration** — Proposed world rules integrator in W21 after all inputs pass. Allow 3–6 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 2.

Combine travel, waiting, crossing checks, rests and the merchant's departure on controlled routes. Compare moving immediately, delaying deliberately and taking a different path. Stub the encounter outcome only in these development fixtures.

**Acceptance** — Pass when each displayed cost equals the elapsed time, the crossing rolls once, the bell changes availability exactly once and every route remains viable. Save matched clock traces, warnings and actor rolls.

### 3.1 · Put elapsed time on one clock

- **Specific** — Create a single integer game clock in seconds with conversions for old hours, chargeable travel segments, rounds, checks, recovery and rest. Expose elapsed cost previews and a deterministic crossing function.
- **Measurable** — Replay the same path with fast and slow animation, repeated checkpoints, an app closure and a cancelled step. Require identical game time, no offline aging and exactly one charge per completed segment. Record the clock trace and old-hour conversions.
- **Achievable** — Proposed rules developer using camp history, scheduled recovery and the migration contract. Requires 1.
- **Relevant** — Waiting and travel can only change the world fairly if every system agrees on elapsed time.
- **Time-bound** — W15, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Audit all time writes, centralize advancement, preserve old cooldown offsets and separate player decisions from presentation frames.

### 3.2 · Schedule a departure the player can anticipate

- **Specific** — Start a visible 30-minute departure window when Mara's quest is accepted. Update the cart's presence once at the bell, including across waits and other time advances. Provide an event ID to trade and dialogue.
- **Measurable** — Advance from one second before departure to equality, jump beyond it, repeat the same command and reopen. Require one departure, the correct cart state at the boundary and no change before acceptance. Capture the event log and countdown.
- **Achievable** — Proposed event developer using the new clock, scripted quest acceptance and one synthetic merchant schedule. Requires 3.1.
- **Relevant** — A deadline gives waiting a consequence without making the main quest unwinnable.
- **Time-bound** — W16, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Define ordering for simultaneous arrival and departure, save the due time and processed flag and verify loaded and uninterrupted timelines.

### 3.3 · Let waiting and rests change the world

- **Specific** — Allow deliberate waiting at safe locations and preserve short and long rest rules. Show time cost and known departures before committing. Carry healing prompts, eligibility and recovery through the same clock.
- **Measurable** — Run a wait and each rest across the bell. Check one second either side of the long-rest boundary, waiting companions and reload mid-healing. Require the correct cooldown, eligible balances and single event. Archive the before and after ledgers.
- **Achievable** — Proposed party developer using safe-location checks, camp commands and the existing rest and advancement tests. Requires 3.2, 2.
- **Relevant** — Rest should restore only what the party earned while the world keeps moving.
- **Time-bound** — W17, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Replace the blanket street test with safe zones, block travel during unfinished healing, apply the clock once and compare migrated rest history.

### 3.4 · Offer routes with different costs

- **Specific** — Connect the gate, yard and quiet detour to the tower approach. Preview known travel durations, route risks and return options. Store committed legs so turning back or resuming cannot duplicate time.
- **Measurable** — Take each route with the same starting clock. Interrupt a leg, change plans before committing and return after withdrawal. Require the displayed base costs, no cost on preview and one charge per completed leg. Record entrance IDs and elapsed times.
- **Achievable** — Proposed navigation designer using trail choices, connected exits and the gate and yard maps. Requires 2, 3.2.
- **Relevant** — Choosing an approach should matter even when the party ultimately reaches the same destination.
- **Time-bound** — W18, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Attach priced edges to actual exits, preserve the existing approach lock after withdrawal and test route completion with simulated encounter outcomes until branch 5 connects combat.

### 3.5 · Save an exploration check with its actor

- **Specific** — Create a check request with actor, location, object, attempt ID, skill, frozen modifier, difficulty and possible outcomes. Present the result and legal follow-up to the world view.
- **Measurable** — Force failure, exact success and success above threshold for both classes. Reject an absent actor, a repeated attempt and a stale confirmation. Require one saved roll and the original modifier after advancement. Record all breakdowns.
- **Achievable** — Proposed rules developer using the existing character skill profile, seeded dice and Insight tests. Provisional skill choices are verified against the project's 2014 rules before content is enabled. Requires 1.3, 3.1.
- **Relevant** — A companion's skills should give the player a reason to choose who investigates.
- **Time-bound** — W19, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Define eligibility and retry policy, capture the sheet at decision time, reuse the seeded command writer and test before and after a cold launch.

### 3.6 · Resolve a risky crossing without a dead end

- **Specific** — Add a washed-out crossing before the gate. Offer a safe detour or have an active character assess the footing. Failure forces the longer way around. Show the resulting time and keep the search available.
- **Measurable** — Choose caution, pass, fail and reload on both sides of the check. Require the disclosed delay once, no extra roll on re-entry and a path forward in every case. Record route, actor and cart status for each branch.
- **Achievable** — Proposed scenario designer using the gate approach, route costs, saved ability checks and clock events. Requires 3.4, 3.5.
- **Relevant** — The crossing gives the player a genuine trade between time and risk.
- **Time-bound** — W20, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Place a warning before commitment, save the chosen route and outcome, apply the delay to its leg and replay a boundary-crossing failure.

## 4 · A persistent inventory and working shop

**Integration** — Proposed economy integrator in W28 after all inputs pass. Allow 3–6 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 3.

Connect the loft box, party ledger, sheet, cart and potion action. Use a test arrival at the shop, transfer a find, spend a potion, buy a replacement and revisit after closing. Check totals against a manual balance sheet.

**Acceptance** — Pass when every item and coin is accounted for, the replacement works on the board, no stock reappears after a restart and stale transactions fail without charge. Record the transactions, receipts and final balances.

### 4.1 · Give objects and money a single owner

- **Specific** — Define a separate ledger for portable items and coin in integer copper units. Identify actor, container, shop and spent or returned destinations. Keep derived equipment tied to its kit.
- **Measurable** — Round-trip balances, equip another kit and reject negative quantities, duplicate unique IDs, fractional prices and missing owners. Require unchanged portable inventory after equipment changes. Save the ownership table and invariant results.
- **Achievable** — Proposed inventory developer using the saved actor IDs, Characters.inventory, equipment validation and migration defaults. Requires 1.
- **Relevant** — Trade and loot need a durable source of truth outside the kit that gets rebuilt.
- **Time-bound** — W22, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Define identifiers and allowed transfers, implement balance checks, seed only new scenario goods and verify old spent stock stays spent.

### 4.2 · Reconcile consumables with combat

- **Specific** — Make the ledger authoritative for one potion per actor. Derive the existing combat count and reconcile the actual consumer on the same command, including use on an ally. Reject a second dose at capacity.
- **Measurable** — Import zero and one doses, use one on a different recipient, retry, change kit, rest, withdraw and reload. Require exactly one debit to the owner and no free refill. Record party, encounter and ledger comparisons.
- **Achievable** — Proposed combat developer using the current potion counter, Tactics.create, Party.validate and quest settlement. Requires 4.1.
- **Relevant** — A purchased replacement must work on the board without duplicating a resource.
- **Time-bound** — W23, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Replace missing-stock defaults for the new schema, validate projections on entry and settlement and exercise all transitions with the current battle fixtures.

### 4.3 · Collect a unique find and ordinary loot

- **Specific** — Place a named brass tally and a small coin find in a discoverable loft box. Let the player choose a carrier or leave an item. Preserve what remains when the party returns.
- **Measurable** — Search twice with different actors, take only the coins, reopen and take the tally. Require one unique tally, conserved coin and no duplicate grants on retry. Capture container contents and owner IDs.
- **Achievable** — Proposed content developer using the loft, persistent container IDs and actor eligibility. Requires 2.5, 4.1.
- **Relevant** — The loft needs a persistent discovery that can affect a later quest and purchase.
- **Time-bound** — W24, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Author initial contents, gate the action by proximity and observation, move exactly the selected goods and test a refused write.

### 4.4 · Transfer items without losing a quest object

- **Specific** — Support direct transfers between present members outside combat. Preserve a waiting member's property. Route the tally to a recoverable container if its carrier permanently falls and let a returning owner reclaim ordinary gear.
- **Measurable** — Transfer the tally, send the carrier to wait, rejoin and simulate a fallen carrier. Reject remote exchange and over-capacity potion transfers. Require one traceable owner and a reachable recovery path. Save the transfer history.
- **Achievable** — Proposed party developer using membership, location, death and waiting records. Requires 4.1, 4.2, 4.3.
- **Relevant** — Ownership must survive changes to the party without blocking optional quests.
- **Time-bound** — W25, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Define eligible recipients, make recovery a single transfer, test both class orders and leave the original ledger intact on failure.

### 4.5 · Trade with a merchant before the bell

- **Specific** — Provide one finite shop near the tower. Support buying a replacement potion and buying or selling an ordinary trade good. Check proximity, stock, purse, capacity, price revision and time on confirmation. Protect equipment and the tally from sale.
- **Measurable** — Buy the last unit, sell a good, offer insufficient coin and confirm an old quote after departure. Require exact coin and goods conservation, no negative till and zero mutations after rejection. Record paired receipts and balances.
- **Achievable** — Proposed economy developer using the cart schedule, proposed price sheet and transaction writer. Requires 3.2, 4.1, 4.2.
- **Relevant** — A scheduled shop ties money and inventory to the actual route taken.
- **Time-bound** — W26, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Set explicit scenario prices and starting purses, quote both sides, recheck the whole exchange on commit and replay duplicate and interrupted purchases.

### 4.6 · Expose inventory and trades in context

- **Specific** — Add a compact carried-items section to the sheet and contextual loot, give and trade sheets. Show owner, quantity, recipient, cost, remaining balance and a short reason when blocked.
- **Measurable** — Use touch input on a narrow display to loot, transfer, inspect, cancel and trade. Require agreement with the ledger, no accidental spending and no merchant actions after departure. Capture screen and state pairs.
- **Achievable** — Proposed mobile developer using the existing sheet and drawer, filtered object view and transaction previews. Requires 2.2, 4.3, 4.4, 4.5.
- **Relevant** — Players need to know which character will pay and who can use the item.
- **Time-bound** — W27, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Reuse existing controls, bind every selection to stable IDs, refresh stale quotes and test rotation and Back on both sides of confirmation.

## 5 · An exploration quest with lasting consequences

**Integration** — Proposed quest integrator in W35 after all inputs pass. Allow 4–8 active hours including verification. Requires 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 3, 4.

Run complete journeys with real board entry, movement, combat settlement and tower discovery. Return the tally early and late in different runs. Revisit the bakery with different witnesses and report the main objective once.

**Acceptance** — Pass when encounter boundaries preserve positions, travel changes who is present and only informed characters react to the handover. The main report remains reachable and awards once. Archive before and after maps, dialogues and reward records.

### 5.1 · Start combat on the occupied hexes

- **Specific** — Trigger initiative at an explicit encounter boundary on the gate and yard maps. Pass the actual party and enemy cells, map revision, resources and encounter ID into combat. Stop any unfinished world movement at contact. Render both approaches with WebGL meshes and retain the same camera and coordinate model through initiative.
- **Measurable** — Enter with a moved ally, reversed formation, wounded opponent and one absent member. Require identical cells before and after the transition, one initiative draw per eligible group and no second trigger after reload. Save paired maps and the roll log.
- **Achievable** — Proposed encounter developer using Tactics.create, the trail transitions, map version and saved actor positions. Requires 1.4, 3, 4.2.
- **Relevant** — Combat should begin where the player chose to stand.
- **Time-bound** — W29, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Validate the formation, replace default spawn selection for existing positions, commit entry and suspend exploration until a verified encounter outcome.

### 5.2 · Return from combat without a position reset

- **Specific** — Write survivor cells, defeated IDs, party resources, time and persistent enemy state back before clearing battle. Return control at the final legal cells after victory. Move the party through an explicit safe exit on withdrawal. Keep the 3D board with surviving party members visible when victory is acknowledged.
- **Measurable** — Finish on altered cells, retreat after moving, re-enter and reload during a reaction. Require no respawn, overlap, restored stock or teleport to the tower. Check recovery hours are charged once. Capture each handoff and its resulting positions.
- **Achievable** — Proposed encounter developer using BellQuest.encounterStep, the tactics cursor, camp recovery and map exits. Requires 5.1, 4.4.
- **Relevant** — Winning a fight should clear the route and leave exploration in the player's hands.
- **Time-bound** — W30, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Calculate the return state from the last resolved turn, apply withdrawal and casualty policies, prevent duplicate settlement and compare both approaches with and without a companion.

### 5.3 · Reach the watchtower on foot or by detour

- **Specific** — Make actual arrival at the tower the trigger for finding Mara's son in new runs. Join the gate, yard and detour to that endpoint, preserve guarded routes after sneaking and offer a return to the lane.
- **Measurable** — Win and turn back early, approach quietly, then arrive and revisit. Require no premature discovery or report, one journal finding, correct guarded state and a legal return for all three routes. Record location and quest flags.
- **Achievable** — Proposed quest developer using the existing quiet route, tower objective and story flags. Requires 3.4, 5.2.
- **Relevant** — Exploration needs a destination independent of the combat result.
- **Time-bound** — W31, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Separate route clearance from discovery in validation, map the detour endpoint into the world, retain old completed outcomes and test reporting later.

### 5.4 · Resolve the missing tally by two routes

- **Specific** — Offer a small optional delivery after finding the tally. Hand it to the merchant before departure or leave it with Mara afterward. Expose a clear completion reason to the journal and relationship system.
- **Measurable** — Return it on time, arrive late, leave it in the box and try a second handover. Require exactly one recipient when delivered, no lost item on cancellation and no effect on main quest eligibility. Save ownership and final flags.
- **Achievable** — Proposed quest designer using the unique item ledger, departure event, cart location and Mara's dialogue. Requires 4, 5.3.
- **Relevant** — A discovery should give the player a new decision whose outcome depends on the journey.
- **Time-bound** — W32, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Bind the options to custody and location, recheck the deadline, transfer on acceptance and close the objective only with the recorded receipt.

### 5.5 · Keep knowledge and trust specific to each person

- **Specific** — Store witnessed and explicitly reported facts with speaker, recipient and event IDs. Give Mara a distinct response and one trust change for returning the tally directly or telling her about a verified delivery. Keep the son's report separate.
- **Measurable** — Return the tally at the cart with Mara absent and the ally waiting. Talk before and after telling her, repeat the story and compare a direct handover. Require no unwitnessed knowledge, one trust change and no false main report. Archive the fact ledger and replies.
- **Achievable** — Proposed dialogue developer using existing scripted replies, roster visibility and tagged handover events. Requires 5.4, 1.5.
- **Relevant** — Relationships need to reflect what each character has learned.
- **Time-bound** — W33, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Define the small set of allowed fact sources, derive present witnesses from location, add explicit sharing and check that repeated or unverified assertions give no credit.

### 5.6 · Show the next objective and settle the report

- **Specific** — Show the next reachable main action and any known optional delivery in the journal. Keep separate completion states and the existing one-time award for living active members. Allow revisits after reporting.
- **Measurable** — Report before and after handling the tally, change membership, claim in either order and revisit the loft. Require one main award per eligible actor, no leaked location and no repeated completion or stranded objective. Record journal screens and claim IDs.
- **Achievable** — Proposed quest interface developer using the filtered journal, Mara's report, milestone snapshots and party sheet. Requires 5.3, 5.4, 5.5.
- **Relevant** — The player needs a clear way to finish and a reason to return without replaying earned rewards.
- **Time-bound** — W34, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Bind journal text to observed events, preserve the report-time roster, route completed dialogue back to exploration and verify both sequences after restart.

## 6 · A verified Android world update

**Integration** — Proposed verification lead in W42 after all inputs pass. Allow 3–6 active hours including verification. Requires 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 5.

Match archived saves, 24 complete journeys, fault tests, touch captures and Android lifecycle results to the same versioned candidate. Trace each acceptance requirement to a passing example and retest changes.

**Acceptance** — Pass when all required cases agree with their expected results and the emulator runs the same offline game as the browser. Record the version, checksums, exceptions and linked evidence in the verification report.

### 6.1 · Test upgrades and interrupted writes

- **Specific** — Extend the archive harness through 0.10 with active legacy battles, detours, camp recovery, pending choices, claimed levels and new world states. Verify both save generations under interrupted writes.
- **Measurable** — Damage one generation, both generations and a newer-format slot. Deny a purchase write and resume a legacy companion reaction. Require the last valid decision or an explicit stop and no silent reset, duplicate cost or unearned discovery. Archive the compatibility matrix and hashes.
- **Achievable** — Proposed recovery tester using original APK checksums, BellSave fault injection and archived fixtures. Provisional archive availability must be confirmed before claiming historical coverage. Requires 1.6, 5.
- **Relevant** — An installed player must be able to update while an old decision is still pending.
- **Time-bound** — W36, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Verify each source hash, capture the old reader's state, inject storage failures and compare the first successful new write to the preserved reference.

### 6.2 · Replay decisions across the whole journey

- **Specific** — Extend the headless replay fixture to include exploration choices, elapsed seconds, item movements, observed facts, combat entry and resulting locations. Compare the next legal actions at each step.
- **Measurable** — Record a run longer than the receipt window, replay it after repeated cold loads and perturb a roll, item owner and clock separately. Require exact agreement on intact input and a detected first divergence on each changed trace. Save the traces and differences.
- **Achievable** — Proposed test developer using the existing encounter recorder, seeded quest commands and synthetic world snapshots. Requires 2, 3, 4, 5.
- **Relevant** — A long campaign needs precise recovery across changes of mode.
- **Time-bound** — W37, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Capture the starting snapshot and ordered commands, include every draw and externalized choice, ignore presentation timing and compare normalized state after every commit.

### 6.3 · Exercise routes, timing and relationships together

- **Specific** — Run the gate, mill yard and bypass with both hero classes, solo and joined, before and after a deliberate wait. Include extra cases for a waiting companion, failed crossing, missed shop, withdrawal and surviving casualty.
- **Measurable** — Run all 24 base combinations and completion checks. Require every main route to finish, early and late outcomes to differ as predicted, inventory and time to balance and no hidden knowledge. Record seeds, route durations, handovers and award counts.
- **Achievable** — Proposed scenario tester using replay fixtures and the proposed itinerary table. Requires 6.2.
- **Relevant** — Combined runs reveal broken assumptions that individual room and shop tests miss.
- **Time-bound** — W38, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Choose deterministic survival fixtures, calculate expected deadlines independently, run the journeys, then replay the exceptional cases with the same inputs.

### 6.4 · Check phone navigation and hidden information

- **Specific** — Exercise entering, stairs, room targeting, trade, hazard, combat and return on 320 and 390 pixel portrait widths and their landscape counterparts. Include Back, rotation, interruption and accessible labels. Exercise drag, pinch, reset and a rotated tile on the gate and mill yard. Verify a real depth buffer.
- **Measurable** — Tap every required control and inspect the displayed floor, focus order and target bounds. Require reachable controls, no accidental transaction, no concealed labels and restoration to the intended decision. Capture annotated screens and interaction results.
- **Achievable** — Proposed mobile tester using the isolated Chromium touch harness and existing viewport sizes. Provisional browser access is confirmed with a disposable offline launch. Requires 2, 3, 4, 5.
- **Relevant** — Automation should find layout and information leaks before asking the player about comfort.
- **Time-bound** — W39, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Use a fresh profile, assert legal targets against the view projection, rotate during each modal and replay the route by touch.

### 6.5 · Verify one offline release candidate

- **Specific** — For the future release raise both Android version fields, build a single offline quest and update the regression entry points. Check the package identity and absence of retired launchers, private content and test fixtures.
- **Measurable** — Run the world checks and the complete independent browser suite on the same versioned inputs. Require passing results, no unexpected network requests and matching game hashes. Record versions, commands, counts and the candidate digest.
- **Achievable** — Proposed build maintainer using the offline builder, bundle assertions and independent suite. Provisional dependencies are checked by building a disposable copy first. Requires 6.1, 6.3, 6.4.
- **Relevant** — The game sent to Android must be the one that passed all journey checks.
- **Time-bound** — W40, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Check the latest shipped version, update the manifest once, inspect the bundle and repeat affected tests whenever the candidate bytes change.

### 6.6 · Verify Android installation and reopening

- **Specific** — Run a clean install and an in-place upgrade with disposable test packages. Stop and resume at a doorway, stair landing, pending check, shop purchase, departure, companion reaction and final report. Verify Android WebGL depth and picking on the upgraded game and a clean install.
- **Measurable** — Compare each checkpoint with continuous play. Require matching next choices, balances and positions, preserved slots after cancellation and successful installation, and cleanup limited to the intended files. Archive captures, signatures, hashes and lifecycle results.
- **Achievable** — Proposed Android tester using the existing disposable upgrade workflow. Provisional dependencies include a verified 0.10 payload, SDK, temporary signer and isolated AVDs checked before installation. Requires 6.5.
- **Relevant** — Phone storage and installer behavior must preserve the same world verified in the browser.
- **Time-bound** — W41, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Use offline disposable devices, verify HTML parity, exercise cancel and install, stop each test process at the selected checkpoints and compare the saved generations. Keep test packages local.

## root · Stage 4 exploration release for Bell Lane

**Integration** — Proposed release maintainer in W43 after all inputs pass. Allow 3–6 active hours including verification. Requires 1, 2, 3, 4, 5, 6.

Review the complete quest against the brief, update player directions and supported-rule notes and verify package, origin, certificate, storage keys and tested HTML. When implementing the finished release, check the current transfer status and use the normal Android release script once.

**Acceptance** — Pass when the combined quest meets every final criterion, the signed package matches the candidate and the configured phone delivery is verified or submitted. Record hashes, transfer status and phone confirmation separately. If delivery fails, retain the package and document the cause and safe retry condition.

## Decisions and continuation

- **Revision 1** established the 6×2 plan and 0.10 baseline. The 43 IDs, dependencies and original planning estimates remain intact.
- **Revision 2** implements the original quest and adds the 3D checks requested after the stage 3 phone playtest. Stage 3’s flat playfield has been retired. [Board rendering](../game/board3d.js), [room geometry](../game/interiors.js) and [touch controls](../game/explore-ui.js) share the same released game. Use [the directions](../Demo.md) for the player route.
- **Address and visibility** use the saved street pose, two 5×4 room floors, distinct party landings, axial positions on the gate or yard, and a fixed tower visit. Door and stairs are reciprocal. The box closes when the party moves away. A stopped approach leaves the party on its last committed cells. The clock never reads wall time.
- **Compatibility** preserves earlier controllers until the pending result is acknowledged. Upgrade at a safe boundary. An active imported search starts with a full 30 minutes. Earlier completed saves keep their discovery and award, with the merchant already gone.
- **Verification** uses [the journey runner](../tests/exploration.cjs), [archived saves](../tests/exploration-import.cjs), [touch journeys](../tests/explore-ui.cjs), [3D camera tests](../tests/board3d-camera.cjs) and [Android lifecycle checks](../tests/android-exploration.cjs). The independent tests use chosen victory seeds for completion coverage. They do not measure encounter difficulty or predict graphics performance on the paired phone.
- **Resume** with `python3 -B tests/exploration-tree.py` to check this record and [the testing ledger](../TESTING.md) for actual results. On changes, reopen affected tasks and rerun dependent checks. The plan validator only checks structure.
- **Release** completed the 36 tasks and seven integrations. [The delivery record](../evidence/exploration/delivery.log) records the single submission. Joey played 0.11 and confirmed that combat and both rooms were usable. He found the camera direction, door interaction and transition to grid movement unclear.

## Movement follow-up · 0.12

**Revision 3** keeps the 43 original records. The street and both rooms offer an optional joystick alongside taps. Tapping the bakery door or its label walks the party to the threshold and enters. Each floor shows a square grid. Swiping right turns counterclockwise. The street follows the hero, the rooms follow the selected destination and the tactical camera rotates around the tapped figure or space.

- **1.3, 1.4 and 2.2–2.6** — [Entrance and recovery](../evidence/controls/door.log) and [touch journeys](../evidence/controls/touch.log) cover an interrupted approach, cancellation, duplicate arrival, visible squares, individual floor targets, joystick steps and room changes.
- **5.1, 5.2 and 6.1–6.6** — [Offline tests](../evidence/controls/engine.log), [earlier journeys](../evidence/controls/legacy-ui.log), [camera checks](../evidence/controls/touch.log) and [Android checks](../evidence/controls/android.log) exercise picking, rotation, interrupted movement, unchanged combat costs and existing saves.
- **Root** — [Release verification](../evidence/controls/delivery.log) confirms the signing identity, tested game and one submission to KDE Connect. Receipt and installation on the paired phone are unconfirmed.

Bell Lane retains the original hex encounters and the optional timed delivery. [Stage 5](campaign-loading-brain-tree.md) specifies square exploration and combat for Curse of Strahd, source-checked scale and deadlines only where the story calls for one. Custom hex campaigns can follow later.

## Consistent interactions · 0.13

**Revision 4** keeps all 43 records. The phone review identified an asymmetry in the original round trip. The street door accepted a tap while going outside required a separate button. The [standing rule](interaction-consistency.md) now covers similar interactions and both ends of a passage.

- **1.3–1.4, 2.2–2.6** — [Live object tests](../tests/transitions-ui.cjs) cover direct taps on both staircases and the door, manual approaches, cancellation, saved walks, distinct party positions, counter, chest and shutters. Older Explore entries now exit onto the front steps.
- **3, 4 and 5** — [Mara’s dialogue](../tests/mara-delivery.cjs) and [the full journey](../tests/explore-ui.cjs) exercise direct Trade, explicit confirmation, conversation, the selected character’s bag, the cleared exit and returning through the correct panel.
- **6 and root** — Compare [offline results](../evidence/transitions/engine.log), [direct taps](../evidence/transitions/objects.log), [touch journeys](../evidence/transitions/journeys.log), [earlier scenarios](../evidence/transitions/regression.log) and [Android upgrade evidence](../evidence/transitions/android.log) to the [frozen build](../evidence/transitions/candidate.sha256). See [testing](../TESTING.md) for the release and delivery outcome.

## Visible street party · 0.14

**Revision 5** keeps all 43 records. The street now uses the saved party, the same class models as the bakery and a distinct waiting spot. A tap on the companion or their name opens that character’s sheet.

- **1.3–1.4 and 2.2–2.6** — [Formation checks](../evidence/street-party/follow.log) compare walking and saved positions. [Touch checks](../evidence/street-party/party.log) cover recruitment, dragging across an actor, waiting, rejoining, and the bakery round trip in both orientations.
- **6 and root** — [Android checks](../evidence/street-party/android.log) compare the 0.13 and 0.14 save slots and rendered figures. See the [tested game digest](../evidence/street-party/candidate.sha256) and [test report](../TESTING.md).
