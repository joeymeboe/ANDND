# Continuous walking and persistent character sections

December 15, 2026 · Revision 1 · Brain Tree XX · [Visual continuity #38](../../ROADMAP.md#visual-continuity)

Plan and execute one compatible phone update. A destination tap should carry the adventurer through intermediate waypoints without an idle pose or a network pause at each boundary. Keep Stop, path, per-step host authority and the stationary camera. In the creator, keep the character and navigation in view while only the section scrolls. Spells → Attributes → Spells must retain the draft. The [0.55 floor integration](../../evidence/production/player-on-map/release55.md) is the starting point. Retain the existing desktop rules, saves, surveyed doors, camera controls, creator schema and distribution channel. No live campaign, provider or local worker use.

N = 2 and M = 2. The two independent interfaces each need behavior and presentation. Four leaves, three integrations, seven nodes, all expanded. Dependencies below are completion gates. References to existing code and [interaction rules](../interaction-consistency.md) are available inputs. No deadline supplied. Windows are **uncorrected** low-confidence active minutes per owner, excluding waits for the other branch and phone pickup. Run the two branches concurrently, serialize the final build. Account for variable latency with a delayed local bridge and for narrow viewports with phone layouts. A stalled connection must never grant another step.

| ID | Parent | Depth | Result | Needs | Window | Status |
|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Fresh step handoff | — | W1 | complete |
| 1.2 | 1 | 2 | Continuous gait | 1.1 | W2 | complete |
| 2.1 | 2 | 2 | Stable section controls | — | C1 | complete |
| 2.2 | 2 | 2 | Section and draft continuity | 2.1 | C2 | complete |
| 1 | root | 1 | Playable walk | 1.1 1.2 | W3 | complete |
| 2 | root | 1 | Playable editor | 2.1 2.2 | C3 | complete |
| root | — | 0 | Matched release | 1 2 | R1 | complete |

## SMART leaves

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Coordinate current stamped choice and the visual segment in [RoomTravel](../../game/room-travel.js). | Inject a slow acknowledgement, a changed offer and Stop. Record at most one in-flight choice, zero unoffered steps and the last confirmed position. | Lead uses existing follow and the offline reader. No new command. | Keep the authority and interruption guarantees while overlapping waits. | Start on pickup, W1 5–12 min. | Trace submission, join the motion and reply, check interruption and stale paths. |
| 1.2 | Drive the route through [RoomView](../../game/minimap.js) on one animation timeline. | Record projected poses through multiple squares with delayed responses. No idle pose at an internal waypoint, no skipped corner or drift. | Lead uses 1.1, the existing gait and phone fixtures. | Turn a row of individual animations into one walk. | After 1.1, W2 6–15 min. | Carry remaining frame time into the next segment, preserve reduced motion and manual approaches, inspect samples. |
| 2.1 | Keep character sections in a stable, legible header while the editor scrolls. | At 320 and 390 px record the same control bounds before and after a long scroll, visible active section and no horizontal spill. | Creator owner uses [existing markup](../../game/creator-ui.js) and [theme](../../game/creator.css). | Keeps player controls within reach. | Start on pickup, C1 5–12 min. | Split navigation from scrolling content, style the active section, inspect both layouts. |
| 2.2 | Bring attributes and direct section switching into the same editor while retaining each draft. | Jump from scrolled Spells to Attributes and back. Check the same character, selections, distinct second slot and Back behavior. Record the journey. | Creator owner uses 2.1, existing state and offline browser fixture. | Avoid lost work and trips to the start screen. | After 2.1, C2 8–20 min. | Route tabs and return paths, preserve inputs and verify draft separation. |

## Integration

| ID | Responsibility, window and evidence required |
|---|---|
| 1 | Lead W3 after W1–2, **uncorrected** 3–8 active minutes. Exercise the assembled UI at two widths. Compare predeparture Stop, a delayed walk, return trip and camera with the prior pilot. Record any degradation. |
| 2 | Creator owner C3 after C1–2, **uncorrected** 3–8 active minutes. Exercise the real controls with a disposable party. Require stable tabs and saved selections across both roles. |
| root | Lead R1 after both joins, **uncorrected** 3–8 active minutes. Verify the combined client, reuse unchanged host proofs, build and sign once, record the actual ZeroTier receipt and automation observations. Phone installation is reported separately. |

## Execution evidence

**1.1 and 1.2** · On the 0.55 three-step walk at 320 px, the selected figure dropped into idle four times between moving poses. Each step waited for a full room and then started a new clock. The [client](../../game/room-travel.js) now overlaps one preview segment with its one stamped request. It cannot start the next segment until the receipt matches the move and offers the remaining path. The frame clock carries over fractional progress. A slow response eases motion toward the current destination. A disconnect can still interrupt a walk.

The [transport](../../campaign/session-zero44.cjs) negotiates short replies for intermediate steps. The [reader](../../campaign/session-desktop40.cjs) retains the normal journal commit and [projection](../../campaign/mapmaking/v2/runtime/index.cjs) rechecks sight and available routes. A 0.55 client or reader retains full replies. The final step returns the full room. Stop after a short reply resumes the latest state without another choice. A diagnostic also caught recentering when two different obscured squares were tapped. The double-tap shortcut now checks proximity.

**Join 1** · [Packaged journey](../../tests/room-travel55.cjs) against release56a. Each three-square walk held its camera framing with no idle poses or repeated positions between moving frames. Predeparture Stop added no step. Return travel and manual camera adjustment passed. The offline bridge passes the same raw JSON string as the native bridge. These checks do not measure physical phone frame rates.

| Width | Added delay per walking reply | Moving poses | Idle between poses | Intermediate reply sizes |
|---|---|---|---|---|
| 320 px | 140 ms | 84 | 0 | 2,008 and 1,887 bytes |
| 390 px | 410 ms | 130 | 0 | 2,009 and 1,887 bytes |

[Recovery](../../tests/room-recovery55.cjs) used one submitted step and a separate resume. The short and full positions, choices and route coordinates matched. An absent continuation or stale stamp produced no additional step. Checked reduced motion and graphics fallback. The unchanged legacy street and interior fixtures retain their [previous results](../../evidence/production/player-on-map/release55.md).

**2.1, 2.2 and join 2** · [Creator journey](../../tests/creator-continuity56.cjs) passed in the assembled release with a disposable party at 320 × 568 with large text and 390 × 844 with normal text, including a 320 px height. The member selectors, Back and the same eight section buttons remain mounted as the panel changes. Positions stayed fixed and touch targets measured at least 44 px. Spells → Attributes → Spells restored the list position and choices. Checked separate member drafts, explicit save and reload, an incomplete score repaired from review and Back. Each member’s scroll positions last for the editing session. Noncasters retain a Spells tab with an explanation. This replaces the old assumptions of a hidden tab and a separate Scores screen for this edition.

**Root** · December 15, 2026. All seven nodes integrated. These changes use the existing save schema and all 65 rooms. The [staging command](../../campaign/mapmaking/v2/release/manage.cjs) verified exact client bytes and the previous catalog digest. Desktop release56a was active and listening with zero restarts after the switch. Keep release55 for rollback. The first internal candidate release56 was superseded before publication. Android 0.56, version code 56, passed the campaign bundle, APK signature v2/v3, alignment and embedded asset checks. Published once via ZeroTier. Initial receipt **PUBLISHED**, awaiting phone pickup. Read the latest status with `python3 -B android/publish.py --status`. No provider request, live save test or physical phone playthrough. Active and elapsed effort were not separately metered.

APK SHA-256 `0b445790d50c27102b6dbdfc2c5affe36e3405ee2043ecd3f3ad429497b9b9ca`

## Automation report

The combined `continuity56` observations cover compact step replies, automatic sampling of selected gait and feet through waypoints, tab bounds and hit tests across edits, both character drafts, and byte matching of the creator in the staged reader. A future check could select representative routes with corners and simulated jitter from the registered geometry. No account savings inferred.

## 0.102 · December 16 · Follow-up to 1.1 and 1.2

Joey still experienced pauses on the installed 0.101. The old test accepted even very small position changes. The previous per-square easing could look like a stop. The [walker](../../game/minimap.js) now takes its multi-square pace from the first reply and runs one continuous distance clock. After 60% of each intermediate square the next offered choice can be submitted if the current receipt is valid. There is only one outstanding request. Stop ends further submissions and settles on the acknowledged position. A new decision or changed path ends the walk. A slow first reply can delay departure and a severe later spike can still exhaust this head start.

[Offline play](../../game/house-offline.js) keeps each durable write. Intermediate short steps defer new background upload batches for 750 ms. A full reply or resume lifts that delay. The shared reader matches the original 41 pin. No desktop deployment, provider requests or save changes were needed.

The [focused walk](../../tests/room-travel55.cjs) now compares animation-clock speeds between rendered poses, including turns. With 140 and 1,350 ms simulated reply delays, two three-square routes at widths 320 and 390 produced 63 and 272 moving samples. Each minimum to maximum speed ratio exceeded 0.999, with no idle samples or measured layout shift. Predeparture Stop, return and camera checks passed. These were browser fixtures, not physical Android timing or a new offline sync test. The unrelated retired 0.41 walking checks retain their earlier evidence.

## 0.103 · December 16 · Tap response

0.102 installed. Joey reported smooth waypoints but a delay before departure. The 300 ms early cancellation window and initial reply both preceded visible movement. The [walker](../../game/minimap.js) now draws the first reversible part of the offered path on finger release. It advances only within that square until the first receipt. Early Stop restores the original position without submitting a step. After the first receipt the route uses the previously measured continuous pace. Reduced motion remains supported. The opening preview can slow during a long reply.

One [targeted browser check](../../tests/room-travel55.cjs) recorded 2 ms and 3 ms from pointer release to the first moving pose submitted to WebGL at widths 320 and 390. These timings exclude physical touch and screen scanout. At simulated reply delays of 140 and 1,350 ms respectively, the longest near-still spans were 50 and 167 ms. Both three-step walks retained a steady pace after the initial response with zero idle poses and no measured layout shift. Stop before commit, camera and return also passed. No device timing claim.

## 0.105 · December 16 · Exploration speed

The first step used to ease through a 300 ms cancellation period. The time to the first receipt could then set the pace of the entire walk. This made short walks look slower. The new [clock](../../game/minimap.js) advances at 355 ms per square divided by the selected multiplier from the tap through the last corner, including approaches to exits. An exceptionally late local or hosted decision can still hold the player at the last submitted square. The clock never grants an unoffered step. Stop cancels a preview before its first request, now at 60% of the selected first stride. An accepted request settles at its committed position. The final tap step can use the same authorized 3D projection as a door arrival. Reduced motion still skips the animation.

Optional rules → Exploration speed offers 1×, 2× and 3×. The existing fast-run flag still means 2× unless the player picked 3× for this campaign on this device. Switching between the two fast rates requires no rules write. The exact 3× preference stays local and another device reads the compatible 2× flag. Character Speed, combat, travel distance and game time do not change.

The [controlled clock](../../tests/overnight-fast-run.cjs) at 320 and 390 CSS px checked every moving pose on one-, three- and six-square paths and approaches with 5 ms sampling. [Results](../../evidence/production/room-memory/r1/pace.json) include cancellation, late or lost replies, interruption, older readers and reduced motion. Six squares took 2,130 / 1,070 / 710 ms at 1× / 2× / 3×. In the isolated Android save the selector reopened at 3×, the sheet retained the same speed, one preference changed and one floor step returned a live 3D view. The first harness expected a preference write to advance the adventure revision. It now checks the two revisions separately.
