# #63 · A furnished room with a measured outline

Brain Tree XX revision 1 covers planning and execution under [autonomous mapmaking](autonomous-mapmaking63.md), using [counted interiors](map63-interiors.md) and [ordered choices](map63-actions.md). Three branches separate authoring, presentation and gameplay. Two levels allow three independently testable results within each branch. The tree helper confirms N = 3, M = 2, nine leaves, four integrations and 13 nodes, fully expanded. Root is depth zero. Integer IDs belong to root. Each dotted leaf belongs to its integer at depth two. Needs lists blocking dependencies only.

## What the player should see

Enter with a companion at the surveyed door. See a furnished L in the same 3D game. A wall follows the recess and the missing corner stays empty. Tap a chest, choose the earned clues in either order and reach the wardrobe only when both have succeeded. Resume after leaving one clue, walk through the same exit, and return with the correct party and remaining choices. Require actual phone-sized views at 320 and 390, the shared session journey, and unchanged rectangular output before offering the patch.

## Contract and boundaries

* Use an original, measured cell survey as input. The optional `outline` is a record with equal-width `rows` of dots for measured floor and hashes for absent squares, and an explicit zero-based `door` pair in x,y order on the south edge. Each cell is five feet, like the existing grid. Derive dimensions from the rows. A declared size must agree. A registered south frontage matches the current threshold and apron. Hold other orientations, mismatched landings and invalid shapes. Existing rectangular rooms retain their dimensions and behavior.
* Use the same mask for counted inventory, placement, approaches and the salon. Keep absences distinct from furniture even though both block movement. Require one connected route from the door to every open cell and offer. Close every exposed side of the measured perimeter, except the registered opening. Never let an automatic carpet bridge a void. Renderer changes must stay within the existing geometry module.
* Use Node, the existing planner, model library, catalog, journey scripts, local 0.170 client and offline Chromium with a disposable synthetic party. Confirm the client replacement by matching the original geometry source exactly. No imported source art, protected material, private play, live provider, new reader member, release change or publication. Artwork extraction, diagonal walls, arbitrary door orientation and new campaign content stay outside this measured-grid trial.
* Chat 2 (map63) owns the isolated implementation and verification under `private/windfall/map63/outline/`. This file is the authoritative schedule. Chat 1 handles independent acceptance and any later integration. The staged documentation and redacted evidence live under `campaign/mapmaking/autonomous63/interiors/` and `evidence/production/map63-outline/`. Log repetition under windfall by task. No additional workers.

## Work and order

Times are low-confidence **uncorrected** active minutes, starting as each Needs column clears. A dash means ready at start. One author works serially in table order with parent checks after each group. These windows exclude machine waits and review. Elapsed time includes those waits, which are uncertain until observed. No separate deadline or budget was supplied. Pause at a safe point on the coordinator's hold or weekly reset. Defer browser runs during release timing.

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 1.1 | – | Normalize measured rows and a south door in the existing fit module. | Node controls recover exact dimensions and missing squares for two different outlines and reject bad rows, size and entrance. Record counts. | Chat 2 uses existing grid bounds and authored survey. | A measured footprint keeps the corner absent. | 2–5 | Compare input to normalized rows, reject conflicts and bind the threshold. | complete |
| 1.2 | 1.1 | Pass the mask and door to the counted solver and final planner. | Repeated plans match. All measured groups and distinct approaches lie on the footprint. Impossible fits and disconnected walks stop. Record digest and refusals. | Chat 2 uses measured meshes, paths and current search. | Furniture cannot invent a route. | 3–7 | Seed both grids, reserve access and compare planned groups against the measured cells. | complete |
| 1.3 | 1.2 | Register the measured site with inverse links and ordered targets. | Compare link endpoints and every earned action prerequisite, reject invalid access and recheck old layout digests. Save report. | Chat 2 uses annex compilation, street anchor and validation. | Preserve normal entry and authority. | 2–5 | Compile the control, check doors, alias and inspection bindings, compare prior counts. | complete |
| 2.1 | 1 | Separate absent cells and solid fittings through the standard art projection. | Independent sets for floor, reserved and absent cells reconcile exactly. A changed grid or fitting fails. Record counts. | Chat 2 uses the planner, current art library and environment builder. | Keep the 3D floor faithful. | 2–5 | Project the room, check mask ownership and reject contradictions. | complete |
| 2.2 | 2.1 | Draw only measured planks, safe textiles and outward wall runs in the existing salon. | Compare real mesh planks and wall segments with the independent cell perimeter. Exactly the registered gap remains. Record edge counts and recess probes. | Chat 2 uses the existing geometry and mesh readers. | The recess must look and behave like a boundary. | 4–9 | Enumerate sides, trim furnishings at the edge and inspect unit seams at corners. | complete |
| 2.3 | 2.2 | Challenge the geometry with another footprint and old rooms. | A distinct shape has correct floor and wall closure at every detail level. An unchanged rectangular control matches prior mesh bytes. Save hashes. | Chat 2 uses deterministic chunks and independent expected masks. | Show the method extends beyond one L. | 2–5 | Compare detail levels, missing cells, rugs and inverse door edge against controls. | complete |
| 3.1 | 1 2 | Run a complete generated-room journey in the shared registered game. | Both orders, restoration of a partially consumed menu, party exit and reentry pass with no step off the mask. Record counts and revision. | Chat 2 reuses actual shared session and existing journal fixtures. | Link the authored room to player decisions. | 2–6 | Walk to each target, pay, reload and reverse through the same door. | complete |
| 3.2 | 3.1 | Inspect actual gameplay on both phone widths with the candidate geometry. | Capture and inspect the recess, entry, object menu, action and earned result at 320 and 390. Retain private frames and report their hashes. | Chat 2 uses the checksum-verified client and disposable local transport after preflight. | Verify phone visibility and touch behavior. | 3–8 | Confirm geometry substitution, capture views and tap active objects in opposite orders. | complete |
| 3.3 | 3.2 | Package the author example, receipts and isolated patch. | Repeat critical checks after fixes, verify clean patch application and current content digest, record limitations and automation. | Chat 2 uses prior checks, private hashes and dry run. | Make the improvement usable and reviewable. | 2–5 | Freeze the diff, map evidence to tasks and record next action. | complete |

| ID | Needs | Integration by Chat 2 | Active minutes | Status |
|---|---|---|---|---|
| 1 | 1.1 1.2 1.3 | Reconcile one measured site with its generated objects, clear cells, earned routes and inverse links. Require matching placement and compiled grid. Save planner checks. | 1–2 | complete |
| 2 | 2.1 2.2 2.3 | Compare projected floor, fitting and wall sets to the registered room. Require closed runs at corners, a single supported door and unchanged regular rooms. Save geometry checks. | 1–3 | complete |
| 3 | 3.1 3.2 3.3 | Match generated revision to restored journals and inspected client results, with a reproducible package. Save redacted receipt. | 1–2 | complete |
| root | 1 2 3 | Reconcile the complete playable example, unchanged content, held cases and automation. Send the checked isolated patch to Chat 1 for independent review. | 1–2 | complete |

## Checkpoint

The rectangular baseline generates a full grid twice and draws chambers and textile across every cell in the envelope. The current presentation supplies a south-facing entrance. Existing controls already exercise parallel choices and return trips. First action is to verify the outline contract and the baseline hashes. The staged result will require independent review. The broader unattended mapmaking goal remains open.

Branch 1 passed in staged `tests/map63-outline.cjs`. The two surveys contained 68 and 23 measured cells. The L retained 20 absent, 59 open and nine solid squares. Six groups supplied all 13 pieces. The doorway stayed at (7, 7) in each direction. Nineteen invalid inputs failed. The original inventory digest still begins `66114dc7`. See the private planner log. The measured case supports one ground floor and an inward landing. A paired upper survey remains open. Next, separate measured floor from solids in the 3D projection.

Branch 2 passed in staged `tests/map63-outline-art.cjs`. An independent check compared real mesh triangles for the L and an enclosed court at all three detail levels. Each perimeter had 38 unit boundaries with 37 solid segments and exactly one passage. Five damaged projections failed. The original five rooms matched their prior mesh, environment and annex hashes. Next, verify the generated journey in the shared session.

3.1 passed in staged `tests/map63-outline-play.cjs`. The 136-decision registered session covered both clue orders and return through the facade. A separate cold resume had exactly one remaining clue. The alternate walk covered both arms and spent 13 steps getting around the recess. The revision begins `4d3cb457`. A release timing marker currently defers 3.2. Recheck the final mesh identity assertions after it clears, then run the serial phone proof.

The timing marker cleared. The final shared mesh reader controls, comparison with the prior room planner and original registered revision `e2b30a3c` passed. The serial offline rehearsal is underway.

## Author handoff

All nine leaves and three branch checks passed. Chat 1 reviewed the combined outline and cardinal entrances. Both local Chromium widths displayed the missing corner, walls and threshold in overview and after rotation. The party kept its earned actions. The two choices worked in both orders and the separate wardrobe target showed the result. Its back faces the default camera and the doors appear after rotation. The stock model has no custom crest. All 24 private captures were inspected. The altered geometry was the only client substitution. The original production world and five old room outputs matched the baseline.

The 13-file isolated patch dry-ran without fuzz. Its SHA-256 starts with `2521b4d094f9`. The [staged receipt](../../evidence/production/map63-outline/receipt.md) and [author example](../../campaign/mapmaking/autonomous63/interiors/README.md) accompany it. The three windfall task notes cover the automatic comparison of survey masks and furniture, rendered geometry and door gaps, and shared actions and projected route steps. More generated footprint variants could use these checks before visual review. Individual token counts and comparable savings were unavailable.

The outline review covered the staged patch, captures and changed geometry digest. Automatic measurement of unfamiliar sources remains open.

## Independent acceptance

Chat 1 accepted this scope in [Android 0.172](../../evidence/production/release172/receipt.md). The release includes the reviewed changes in both the game and offline reader. Earlier handoff notes describe the development stages.
