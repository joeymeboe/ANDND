# The Floodgate · linked campaign engine and phone integration

Brain Tree 3×2 · Revision 1 · Nine SMART tasks and four integration checks. This continues the [campaign engine](campaign-engine-brain-tree.md) after its desktop prototype. Scope includes execution, integration and a tested phone delivery. The campaign engineer owns the engine, reader entry, save handoff and release. The map, NPC and automated player authors supply independently verified work. The other chat continues rules and private source conversion separately.

Use the app’s existing 2014 5e controls and square maps. Demonstrate one original, complete story with two persistent fights, an item and a meaningful return. No live provider or private plays are required. Keep the identity, save keys and legacy campaigns compatible. Require tap-only grid movement with a steady camera. Avoid spoilers in public builds, tests and reports. Use Node, Python, local Chromium, the Android SDK and the normal release script. Assume one opponent per encounter floor. Measure actual reload and delivery outcomes. The optional live DM still requires a connected provider.

## Execution schedule

Planned active effort is **13–39 hours**, including **4–12 hours** of integration. Work through the first playable build accounts for **8–24 hours**. These are rough serial estimates, with no delivery deadline. Independent projects can proceed in parallel. Reopen affected checks if an input changes.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Compile distinct floors | — | W1 | 1–3 | complete | [Compiler and rejected bindings](../tests/linked-campaign.cjs) |
| 1.2 | 1 | 2 | Retain creatures and actors | 1.1 | W2 | 1–3 | complete | [Retreat, wounded foe and resources](../evidence/linked-campaign/engine.log) |
| 1.3 | 1 | 2 | Resolve the expedition | 1.2 | W3 | 1–3 | complete | [Missing crank, first return and second visit](../tests/linked-campaign.cjs) |
| 1 | root | 1 | Play across measured spaces | 1.1 1.2 1.3 | W4 | 1–3 | complete | [Engine and geometry](../evidence/linked-campaign/engine.log) |
| 2.1 | 2 | 2 | Commit witnessed results | 1 | W5 | 1–3 | complete | [Witness history](../evidence/npc-story/checks.txt) and [companion loss](../evidence/npc-story/loss.log) |
| 2.2 | 2 | 2 | Restore real saves | 2.1 | W6 | 1–3 | complete | [Five encrypted checkpoints](../evidence/linked-campaign/engine.log) and [writer conflicts](../evidence/autoplay-next/handoff.log) |
| 2.3 | 2 | 2 | Open a playable quest | 2.2 | W7 | 1–3 | complete | [Two offline touch journeys](../evidence/linked-campaign/touch.log) |
| 2 | root | 1 | Connect the reader and map | 2.1 2.2 2.3 | W8 | 1–3 | complete | [Reader choices, pending actions and restores](../evidence/npc-story/browser.log) |
| 3.1 | 3 | 2 | Search alternate routes | 2 | W9 | 1–3 | complete | [Alternate routes and failures](../evidence/autoplay-next/report.json) |
| 3.2 | 3 | 2 | Protect earlier adventures | 3.1 | W10 | 1–3 | complete | [Prior adventures and tap-only movement](../evidence/linked-campaign/legacy.log), [independent tests](../evidence/linked-campaign/regression.log) and [privacy](../evidence/linked-campaign/source-regression.log) |
| 3.3 | 3 | 2 | Check Android continuity | 3.2 | W11 | 1–3 | complete | [Android 35 upgrade and force-stops](../evidence/linked-campaign/android.log) |
| 3 | root | 1 | Verify a release candidate | 3.1 3.2 3.3 | W12 | 1–3 | complete | [Candidate audit](../evidence/linked-campaign/candidate.log), [browser](../evidence/linked-campaign/touch.log) and [rules](../evidence/linked-campaign/rules.log) |
| root | — | 0 | Deliver the linked campaign update | 1 2 3 | W13 | 1–3 | complete | [Final signed APK audit](../evidence/linked-campaign/signed.log), [checksums](../ANDND-0.18-SHA256.txt) and [one KDE submission](../evidence/linked-campaign/delivery.log) |

## Work records

### 1.1 · Compile distinct floors

- **Specific** — Validate optional extra encounters by floor while keeping legacy map semantics.
- **Measurable** — Reject duplicates, overlapping spawns, unknown templates and unreachable objectives. Record negative fixtures.
- **Achievable** — Check all bindings using SquareMap and the existing calibration checks. No prerequisites.
- **Relevant** — A bad import must fail before play.
- **Time-bound** — W1, at implementation start. Allow 1–3 active hours for implementation and checks.
- **Execution** — Build per-floor profiles and validate landings, connected walking surfaces and reciprocal exits.

### 1.2 · Retain creatures and actors

- **Specific** — Drive each encounter with the same party, seed and actions.
- **Measurable** — Assert exact HP, position, slots and outcome on both visits and after retreat. Save the turn comparisons.
- **Achievable** — Carry resources using the existing tactical engine and the square tape. Requires 1.1.
- **Relevant** — Revisiting a floor must not heal either side.
- **Time-bound** — W2, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Swap the active enemy on crossing, resolve local effects and recheck battle ownership.

### 1.3 · Resolve the expedition

- **Specific** — Require the first victory to pass the entry guard and award completion once all sites are clear, the item is held and the party returns.
- **Measurable** — Reject early completion and retain the first qualifying revision across a second round trip. Record each transition.
- **Achievable** — Derive objective state using the replayed board. Requires 1.2.
- **Relevant** — An isolated win cannot end a linked adventure.
- **Time-bound** — W3, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Test gates, waiting, interruption, solo recovery and optional inventory with a three-floor fixture.

## 1 · Play across measured spaces

**Integration** — Campaign engineer in W4. Allow 1–3 active hours to bring the map, rules and completion predicate together in one uninterrupted run. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when the same actors can retrace their steps through both sites without resetting either. Record the linked map test.

### 2.1 · Commit witnessed results

- **Specific** — Bind the completion revision to the active story and preserve participant knowledge.
- **Measurable** — Verify one journal event on return and reject forged transitions or witness changes. Save the evidence.
- **Achievable** — Integrate the NPC author’s story policy using AreaPlay and AreaStore. Requires 1.
- **Relevant** — Only the correct travelers can report what happened.
- **Time-bound** — W5, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Check the precise success turn against the entire decision log and a nonparticipant control.

### 2.2 · Restore real saves

- **Specific** — Preserve interruption, reaction, item ownership and final story through the existing vault and encrypted transfer.
- **Measurable** — Restore at least four distinct decision points. Capture mismatch, rollback and retry cases.
- **Achievable** — Exercise a disposable writer using the two-generation store and Web Crypto. Requires 2.1.
- **Relevant** — Dropping a play halfway through must not lose a choice.
- **Time-bound** — W6, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Restore on a fresh process or vault and verify changed maps and histories fail.

### 2.3 · Open a playable quest

- **Specific** — Publish The Floodgate in the adventure shelf and present the current goal, both return paths and earned endings.
- **Measurable** — Reach the quay, mechanism, upper encounter and an ending with real controls. Record browser results.
- **Achievable** — Build public-only assets using the map and NPC handoffs, area reader, SquareUI and existing 3D renderer. Requires 2.2.
- **Relevant** — The integrated quest needs to be accessible on a phone.
- **Time-bound** — W7, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Exercise object taps, movement, visible status and combat. Test both mobile widths and resumed play.

## 2 · Connect the reader and map

**Integration** — Campaign engineer in W8. Allow 1–3 active hours to run one complete public story with witnessed consequences on the shipped interface, then reopen the same play. Requires 2.1, 2.2, 2.3.

**Acceptance** — Pass when the reader records the right result once, the same party resumes, and no hidden content is exposed. Save the journey log.

### 3.1 · Search alternate routes

- **Specific** — Use automated play to exercise alternate decisions and adverse combat outcomes.
- **Measurable** — Run two or more seeds and alternate story endings. Save counts and failure cases.
- **Achievable** — Use the automated player handoff with the actual map using public decisions. Requires 2.
- **Relevant** — One successful route does not establish playability.
- **Time-bound** — W9, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Review failed paths, repair blockers and rerun the reproductions.

### 3.2 · Protect earlier adventures

- **Specific** — Run legacy movement, combat, authored content and save checks against the integrated build.
- **Measurable** — Pass grid stability, old board restoration and package isolation tests. Record the tested digest.
- **Achievable** — Run public checks using Node, Python and offline Chromium. Requires 3.1.
- **Relevant** — Keep earlier adventures, directional preferences and the release boundary intact.
- **Time-bound** — W10, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Run the targeted tests, inspect mobile renders and audit the public build input list.

### 3.3 · Check Android continuity

- **Specific** — Upgrade a disposable test profile from 0.17, verify old data and force-stop recovery in the linked adventure.
- **Measurable** — Match the prior play, check current map state after relaunch and compare the candidate game and bytecode. Save a sanitized log.
- **Achievable** — Exercise the Android host using the local SDK, emulator and separate test key. Requires 3.2.
- **Relevant** — Browser storage alone cannot establish Android lifecycle behavior.
- **Time-bound** — W11, after prerequisites clear. Allow 1–3 active hours for implementation and checks.
- **Execution** — Verify the fixture identity, test saves and return paths, then stop the isolated profile.

## 3 · Verify a release candidate

**Integration** — Campaign engineer in W12. Allow 1–3 active hours to compare automated play, phone controls and Android recovery results with the candidate APK and the prior signature. Requires 3.1, 3.2, 3.3.

**Acceptance** — Pass when the same payload passes the independent checks and release audit. Record signed candidate evidence.

## root · Deliver the linked campaign update

**Integration** — Campaign engineer in W13. Allow 1–3 active hours to reconcile all three branches, run the standard release once and verify the final APK against the tested game and bytecode. Requires 1, 2, 3.

**Acceptance** — Pass when the linked adventure runs on the verified build and the actual KDE Connect outcome is documented. Save the receipt and final digests.

## Decisions and continuation

Run `bash tests/independent.sh` for desktop checks and add `--browser` to build an isolated copy and exercise the controls. [The checks covering earlier campaigns](../TESTING.md) include the animated spell drawer and a camera drag on Bell Lane. Keep new public scenarios separate from source conversions.

## Release record

The [0.18 Android update](../ANDND-0.18.apk) and [offline game](../ANDND-Play.html) contain the original public Floodgate story. The [engine tests](../evidence/linked-campaign/engine.log) caught an absent carrier and a stale reader action. The final game waits for the crank carrier, gives a surviving traveler the lost companion’s items and keeps memories separate. A story prompt cannot interrupt a board decision. The local [handoff](../evidence/autoplay-next/handoff.log) now identifies the owner of a reaction, the selected spell target and a pending ending.

The [Android run](../evidence/linked-campaign/android.log) used a private test key and a fresh offline API 35 emulator. It upgraded 0.17 in place and completed a full play with recoveries before and after the upgrade. The final package uses the established release key. Its game digest and bytecode match the tested payload. KDE Connect accepted one submission. The paired device’s receipt and installation remain unobserved.

The independent [reader and modifier comparison](../evidence/linked-campaign/rules.log) checked 1,120 skill outcomes and 80 surveys. The desktop group checks are separate from the shipped reader. The [aggregate private review](../evidence/linked-campaign/source-regression.log) did not advance the real campaign. No live DM connection or physical phone performance measurements were used.
