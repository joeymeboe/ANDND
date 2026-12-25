# Stage 7 · First campaign area

[Roadmap](../ROADMAP.md) · [Interactive DM](interactive-dm-brain-tree.md) · [Complete campaign](full-campaign-brain-tree.md) · Brain Tree 4×2 · Revision 2 · Independent private checks

**Stage prerequisite** — Stage 6 root

Begin after its host, bounded proposals, private views, receipts, writer handoff and cold-resume checks pass. Require the pinned Stage 5 loader, calibrated square test scene, private import path and supported 2014 D&D 5e capabilities. Reconcile the handoff against the tested builds before using it.

**Goal** — Run one connected area of Curse of Strahd on a separate Android playtest save. A player can talk to an NPC, take different approaches, fight on a measured 3D map, travel onward, return and see a lasting consequence. Another visit order must produce its own justified history.

**Scope** — Revision 1 expands four branches into 16 SMART tasks and five integrations. The upstream gate remains open. W10 is a traversable private area. W15 adds outcomes, combat and dialogue. W21 proves the multi-session routes and prepares the next region. Keep the playtest distinct from Bell Lane and the active chat play. No private scene, outcome, reading, map key or hidden identity belongs in this record.

## Acceptance and responsibilities

| Requirement | Responsible branch | Observable result |
| --- | --- | --- |
| R1 · Bounded source coverage | 1 | Each active fact has a reviewed source and every required dependency resolves within the area or across a declared boundary. |
| R2 · A legible round trip | 2 | Party members cross linked spaces, keep their identity and return to the correct landing. Measured movement uses the same squares before and during a fight. |
| R3 · Meaningful choices | 3 | Two approaches, a supported encounter and a later consequence respect actual actions, timing, ownership and who witnessed them. |
| R4 · Persistent private play | 4 | Fresh, resumed and upgraded runs preserve the next decision and known facts. Neither public artifacts nor unrelated saves contain campaign material. |

## Interfaces and boundaries

- **References** — Use the [campaign guide](../campaign/README.md), [source review](../campaign/05-review.md), [map procedure](../campaign/03-maps.md) and [story procedure](../campaign/04-story.md). Treat the [Stage 5 pilot](campaign-loading-brain-tree.md) as a starting candidate. Its suitability for every use here is provisional. Reopen the primary evidence before expanding it. Preserve any approved setup without drawing it again. Keep optional sources separate.
- **Private work** — Use read-only originals and an isolated working copy. Record source fingerprints, citations, unresolved questions, original local assets, test plays, recordings and route expectations in a dedicated private workspace. Pass only the reviewed runtime input through the approved private import. Keep the public app and archives free of `private/` and private assets.
- **Runtime contract** — Branch 1 hands off an area ID, revision, capability matrix, entry rules, expected results and deferred exits. Branch 2 owns floor, square, party landing and interaction IDs. Branch 3 binds choices to authorized Stage 6 commands and durable receipts. Branch 4 hands off private fixtures and a redacted verdict. Preserve slot separation by campaign, play and content revision.
- **Public work** — Reuse generic code in `game/`, `campaign/` and `android/`. Put sanitized fixtures in `tests/` and aggregate verdicts under `evidence/first-area/` by node ID. Use an original public layout to test touch and update behavior without disclosing private content. Keep [interaction consistency](interaction-consistency.md), the existing signer, package identity, storage keys and updater.

## Execution schedule

For one implementer, proposed active effort is **95–212 hours**, including **17–36 hours** for integration and its checks. The first playable through W10 accounts for **45–99 hours**. W1–W21 are consecutive work windows within this stage. Each ends when the listed result and evidence are ready. No calendar deadline or budget was supplied.

The stage gate applies to every row. “No prerequisites” means no earlier local completion is needed. Needs lists local blockers independently of tree membership. Scope decisions and approved references are inputs. Stage 8 depends on the completed area and creates no prerequisite here. Status and evidence in the schedule apply to the records below.

Ranges assume one compact connected area, one required encounter, one supported alternate route and a working host. These estimates are provisional until 1.1 identifies area size and 1.3 identifies missing capabilities. If a major new subsystem is required, record the gap and re-estimate before booking downstream work. Source availability, private review, device access and playtest feedback add unknown elapsed waits. Record these separately from active effort.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Choose the smallest connected playtest scope | — | W1 | 3–7 | blocked | Wait for Stage 6 acceptance. The [bounded source selection](../evidence/campaign-loading/sources.log) is reproducible. |
| 1.2 | 1 | 2 | Close the area’s source dependencies | 1.1 | W2 | 6–13 | planned | Scoped exclusions and normalized links checked in the private ledger. |
| 1.3 | 1 | 2 | Define supported mechanics and approved setup | 1.2 | W3 | 4–9 | planned | [Level-one exercise](../evidence/campaign-loading/sources-intro.log). Remaining unsupported rules excluded. |
| 1.4 | 1 | 2 | Start a private play without disturbing existing saves | 1.2 1.3 | W4 | 4–9 | planned | [Separate app imports](../evidence/campaign-loading/android.log). Preserve independent play identities. |
| 1 | root | 1 | A reviewable area and isolated starting save | 1.1 1.2 1.3 1.4 | W5 | 3–6 | planned | The prepared test area uses two controlled characters, independent of live chat. |
| 2.1 | 2 | 2 | Calibrate floors and movement costs | 1 | W6 | 5–11 | planned | [Scale, dimensions and supported floors](../evidence/campaign-loading/sources.log). |
| 2.2 | 2 | 2 | Connect transitions and place the party | 2.1 | W7 | 5–10 | planned | [Directional paths](../evidence/campaign-loading/sources-interior.log). Named travel extends beyond measured squares. |
| 2.3 | 2 | 2 | Stage the visible area in original 3D scenery | 2.1 2.2 | W8 | 8–18 | planned | [Generic 3D limits](../evidence/campaign-loading/square-handoff.md). Full site-specific scenery remains open. |
| 2.4 | 2 | 2 | Make direct interaction work in both directions | 2.2 2.3 | W9 | 4–9 | planned | [Public passage controls](../evidence/interactive-dm/map-final.log). Repeat on each private modeled opening. |
| 2 | root | 1 | A traversable first area | 2.1 2.2 2.3 2.4 1 | W10 | 3–7 | planned | Preserve unmeasured space as named travel. Verify remaining calibrated landmarks. |
| 3.1 | 3 | 2 | Give a local speaker a bounded memory | 1.2 2 | W11 | 5–11 | planned | [Private recall and disclosure](../evidence/campaign-loading/sources-interior.log) on independent saves. |
| 3.2 | 3 | 2 | Bind two approaches to one persistent objective | 1.3 2.4 3.1 | W12 | 5–12 | planned | Separate witness orders, omitted observation and later return checked locally. |
| 3.3 | 3 | 2 | Run the required 2014 5e encounter | 1.3 2 3.2 | W13 | 9–20 | planned | [Victory, retreat and defeat](../evidence/campaign-loading/sources-intro.log). Difficulty and intended party composition need review. |
| 3.4 | 3 | 2 | Show a delayed consequence on return | 3.1 3.2 3.3 | W14 | 4–10 | planned | [Triggered, absent, repeated and solo outcomes](../evidence/campaign-loading/sources-interior.log). |
| 3 | root | 1 | A complete choice and consequence | 3.1 3.2 3.3 3.4 2 | W15 | 4–8 | planned | [Original outcome fixture](../evidence/first-area/return.log). Repeat with accepted host and full area. |
| 4.1 | 4 | 2 | Rehearse a different visit order | 3 | W16 | 4–9 | planned | [Independent command audit](../evidence/campaign-loading/sources-extension.log). |
| 4.2 | 4 | 2 | Resume the area through interruptions and upgrade | 3 4.1 | W17 | 5–12 | planned | [Android interruption checks](../evidence/campaign-loading/android.log). Hosted recovery pending. |
| 4.3 | 4 | 2 | Review playability and the player journal | 3 4.1 | W18 | 3–7 | planned | Automated journal assertions pass on the scoped fixture. Pacing and believable dialogue need human judgment. |
| 4.4 | 4 | 2 | Verify privacy and the region handoff | 4.1 4.2 4.3 | W19 | 4–9 | planned | [Linked region ledger](../evidence/campaign-loading/sources-regions.log). Reconcile remaining source units. |
| 4 | root | 1 | An independently verified private playtest | 4.1 4.2 4.3 4.4 3 | W20 | 3–7 | planned | Full hosted visit orders and device review remain open. |
| root | — | 0 | First campaign area ready for regional expansion | 1 2 3 4 | W21 | 4–8 | blocked | Requires an accepted Stage 6 host, complete first-area presentation and the two hosted playthroughs. |

## Work records

### 1.1 · Choose the smallest connected playtest scope

- **Specific** — Compare candidate areas privately against travel, an interaction with a named person, a measured encounter, a supported alternative and a result visible on return. Select the smallest connected scope that satisfies all five.
- **Measurable** — Trace candidate paths directly from the primary source. Save the comparison, entry and stopping points, included units and expected outcomes before implementation. Pass only if every required case can be exercised without adding an unsupported event.
- **Achievable** — Proposed campaign reviewer using the whole-book inventory, Stage 5 pilot and authorized read-only sources. Confirm access and revision before selection. No prerequisites.
- **Relevant** — R1 gives the playtest a coherent scope without inventing a route or assuming the pilot is sufficient.
- **Time-bound** — W1, at implementation start. Allow 3–7 active hours including verification.
- **Execution** — Compare fingerprints, sample the first candidate and extend to adjacent keyed units only as required. Freeze the case list and report any unmet criterion for review.

### 1.2 · Close the area’s source dependencies

- **Specific** — Resolve people, aliases, objects, map keys, conditions and required references outside the selected area. Produce stable IDs, reverse links and explicit stopping conditions.
- **Measurable** — Recount the chosen units independently. Require a disposition for every unit, zero broken or mistyped active references and a supported resolution for every high-impact disagreement. Save the counts, private citations and issue ledger.
- **Achievable** — Proposed source editor using the guide’s registry, format checks and primary evidence. Requires 1.1.
- **Relevant** — R1 prevents a missing distant fact from silently changing a local outcome.
- **Time-bound** — W2, after prerequisites clear. Allow 6–13 active hours including verification.
- **Execution** — Trace each use in both directions. Reconcile aliases, inspect referenced appendices, classify deferred travel and retest affected records after corrections.

### 1.3 · Define supported mechanics and approved setup

- **Specific** — Map each required ability, spell, object, condition, event and setup dependency to a tested 2014 5e capability or a bounded addition assigned to branch 3.
- **Measurable** — Compare requirements to the Stage 5 and 6 capability lists. Record a test case for every required binding and a disposition for each optional variant. Reopening the same setup must produce the same fingerprint and no additional draw.
- **Achievable** — Proposed rules reviewer using the private setup reference, reviewed rule bindings and existing encounter tests. Requires 1.2.
- **Relevant** — R1 separates supported behavior from unresolved conversions before a player depends on it.
- **Time-bound** — W3, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — List checks and costs, assign ownership, preserve the approved setup and identify unsupported dependencies. Revisit 1.1 if a candidate cannot meet the agreed scope with bounded work.

### 1.4 · Start a private play without disturbing existing saves

- **Specific** — Stage the selected revision in an isolated profile. Create a separate test play with a source-compatible starting party, unique play ID and an entry checkpoint. Disable uses awaiting calibration or rule approval.
- **Measurable** — Load twice, reject a malformed replacement and switch back to the public sample. Require stable setup identity and unchanged unrelated slot digests. Save a private import receipt and public aggregate verdict. A failed import must leave the prior play available.
- **Achievable** — Proposed test engineer using the private importer and isolated test storage. Verify a disposable profile exists before opening the copy. Requires 1.2, 1.3.
- **Relevant** — R1 confines the experiment and preserves continuity for earlier campaigns.
- **Time-bound** — W4, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Check the intended-use manifest against the issue ledger, snapshot control slots, import the copy, verify its entry and test failed activation. Keep the live chat directory outside the fixture.

## 1 · A reviewable area and isolated starting save

**Integration** — Proposed campaign lead in W5, after prerequisites clear. Allow 3–6 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4.

Rebuild the scoped input from the ledger, reopen the private start and reconcile the expected journeys with the enabled capabilities. Identify spatial and rule approvals still due in branches 2 and 3.

**Acceptance** — Pass when every required use is supported or has an assigned bounded check before activation, no high-impact source conflict remains, and the new play has a separate identity. Save the approved scope, start digest and pending-use list.

### 2.1 · Calibrate floors and movement costs

- **Specific** — Derive floor extents, square origins, scale, elevation, barriers, sight and sound boundaries from the approved maps. Assign an explicit movement and diagonal policy to each measured floor.
- **Measurable** — Measure two independent spans and trace a boundary path per measured floor. Require agreement with the source legend and hand-calculated costs. Save the calibration sheet. Missing scale must disable measurement and cannot qualify a required combat space.
- **Achievable** — Proposed map reviewer using the Stage 5 square reader, approved map keys and private source images. Requires 1.
- **Relevant** — R2 protects range, costs and perception from accidental scale or grid changes.
- **Time-bound** — W6, after prerequisites clear. Allow 5–11 active hours including verification.
- **Execution** — Anchor the square origin, reconcile prose and drawn barriers, compare corner and blocked cases, and keep abstract travel separate where measurement lacks support.

### 2.2 · Connect transitions and place the party

- **Specific** — Bind each allowed route to origin and destination IDs, entry conditions and reserved landing cells. Preserve joined, waiting, absent and returning party states throughout travel.
- **Measurable** — Walk every allowed direction solo and paired. Require legal distinct landings, no duplicated actor, no follower from a waiting party and no travel on a blocked, occupied or forbidden reverse. Record the route matrix and before-and-after positions.
- **Achievable** — Proposed world developer using calibrated squares and the established party and passage controllers. Requires 2.1.
- **Relevant** — R2 makes each return predictable even when formation or membership changes.
- **Time-bound** — W7, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Resolve destination floors before movement, reserve the whole landing, commit once and compare with a stopped approach. Verify a sight boundary can prevent witnessing an arrival.

### 2.3 · Stage the visible area in original 3D scenery

- **Specific** — Build a scoped cutaway or outdoor scene with original geometry, readable floor squares, visible characters, landmarks and props tied to reviewed IDs. Derive picking and presentation from the same filtered scene.
- **Measurable** — Compare visible placements with the keyed plan across two camera angles and phone orientations. Require accessible visible targets, distinct party figures, no unrevealed geometry or labels, and matching square picks. Capture private reference frames and redacted counts.
- **Achievable** — Proposed scene artist using the existing WebGL renderer, map calibration and original local assets. Confirm any new asset provenance before inclusion. Requires 2.1, 2.2.
- **Relevant** — R2 gives the player reliable landmarks and protects discoveries from camera movement.
- **Time-bound** — W8, after prerequisites clear. Allow 8–18 active hours including verification.
- **Execution** — Block out the measured surface, place approved features, bind anchors to IDs and test sight changes. Remove occluding decor or adjust the framing while preserving world positions.

### 2.4 · Make direct interaction work in both directions

- **Specific** — Connect visible models, accessible labels and manual approaches to the same action. Preserve tap-to-walk, optional joystick, right-swipe counterclockwise rotation and the selected focus.
- **Measurable** — Tap a model and its label from both allowed ends. Walk up first, stop, rotate, tap an adjacent square and force-stop mid-route. Require one crossing per explicit activation, zero accidental activations and the same landing after restart. Save gesture and receipt traces.
- **Achievable** — Proposed interaction developer using the Bell Lane transition suite, projected model targets and phone-sized touch profiles. Requires 2.2, 2.3.
- **Relevant** — R2 makes learned controls carry over from Bell Lane without revealing or bypassing restrictions.
- **Time-bound** — W9, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Set up portrait and landscape tests. Check doors, floor changes and reachable props within the selected area. Verify Back restores the selected actor and a tap cannot activate a second panel.

## 2 · A traversable first area

**Integration** — Proposed world integrator in W10, after prerequisites clear. Allow 3–7 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 1.

Run the entry journey to a second connected space and back with a companion. Change the camera, pause on approach and return by an alternate legal input. Repeat with a waiting companion.

**Acceptance** — Pass when the map, allowed directions, party and visibility match the independent route sheet, interruptions add no cost and unrelated saves remain intact. Save the private replay and coverage counts.

### 3.1 · Give a local speaker a bounded memory

- **Specific** — Bind one reviewed NPC’s motives, current knowledge, disclosure conditions, relationships and communication limits to the Stage 6 speaker view. Include a witnessed promise or equivalent source-supported commitment.
- **Measurable** — Ask the same question before and after disclosure and from an uninformed viewpoint. Require source-consistent replies, no restricted hint in suggestions and accurate recall by the witness after restart. Save private transcripts and expected audiences.
- **Achievable** — Proposed dialogue designer using the scoped profiles, approved host and witness fixtures. Requires 1.2, 2.
- **Relevant** — R3 makes later dialogue reflect actual contact with the party.
- **Time-bound** — W11, after prerequisites clear. Allow 5–11 active hours including verification.
- **Execution** — Prepare independent expected facts, run typed and suggested replies and review paraphrases. Separate a character’s belief from confirmed events and correct only recipients of new information.

### 3.2 · Bind two approaches to one persistent objective

- **Specific** — Implement two supported approaches with distinct prerequisites and outcomes. Include at least one opportunity to avoid or change an encounter where the source allows it. Explain each visible refusal safely.
- **Measurable** — Run both approaches from the same start and repeat after skipping an optional clue. Require legal alternative progress, no invented knowledge, no duplicated objective reward and conserved item ownership. Save a branch comparison with fixed draws where appropriate.
- **Achievable** — Proposed quest developer using the route matrix, source conditions and Stage 6 accepted intents. Requires 1.3, 2.4, 3.1.
- **Relevant** — R3 gives the player agency while preserving a single coherent quest state.
- **Time-bound** — W12, after prerequisites clear. Allow 5–12 active hours including verification.
- **Execution** — Trace success, refusal, failure and departure. Bind authorized checks and item transfers through the same writer. Reconcile routes at the next shared decision or an explicit private boundary.

### 3.3 · Run the required 2014 5e encounter

- **Specific** — Bind the selected encounter’s participants, triggers, movement, supported abilities and termination conditions to the approved square map. Carry in the real party formation, resources and prior choices.
- **Measurable** — Exercise entry, an interrupt, separately controlled party turns, withdrawal or other supported exit, and a resolved outcome. Compare positions, initiative, costs and rolls against independent expectations. Record the private turn trace. Resume must preserve every pending choice exactly once.
- **Achievable** — Proposed rules implementer using the measured fixture, reviewed 5e capability gaps and Stage 6 command validation. Requires 1.3, 2, 3.2.
- **Relevant** — R3 requires the real encounter to follow the same rules and geometry as exploration.
- **Time-bound** — W13, after prerequisites clear. Allow 9–20 active hours including verification.
- **Execution** — Complete scoped bindings from 1.3 before enabling the encounter. Test movement around a known obstruction, resource spending, a downed actor and returning to exploration. Reject unsupported substitutions.

### 3.4 · Show a delayed consequence on return

- **Specific** — Connect an earlier choice or omission to a reviewed later change in place, dialogue, access or ownership. Link the journal entry to the observed result. Enable a deadline only for a supported story trigger.
- **Measurable** — Compare a qualifying run, a run missing the trigger and a repeated visit after reload. Require exactly one authorized consequence, no premature journal reveal and no progression from time spent reading or away. Capture event order, witness and clock comparisons.
- **Achievable** — Proposed story implementer using the source event graph, witness rules and Stage 5 time units. Requires 3.1, 3.2, 3.3.
- **Relevant** — R3 makes return visits respond to the story without imposing a generic timer.
- **Time-bound** — W14, after prerequisites clear. Allow 4–10 active hours including verification.
- **Execution** — Record trigger conditions, priority and audiences. Test cause before and after a visit, then restart across the boundary. Check the exact due instant only when an authored deadline exists.

## 3 · A complete choice and consequence

**Integration** — Proposed gameplay integrator in W15, after prerequisites clear. Allow 4–8 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 2.

Play from the same entry along both approaches. Include the required encounter in at least one run. Return, ask what changed and compare the objective, world state, possessions and witnesses.

**Acceptance** — Pass when each result follows the independently reviewed source conditions, all required bindings pass and the journal shows only learned consequences. Archive the private encounter and dialogue traces with an approved capability list.

### 4.1 · Rehearse a different visit order

- **Specific** — Build an independent journey matrix for the main and alternate approaches, a missed clue, an early departure and a revisit after the consequence. Include fresh and resumed starts.
- **Measurable** — Repeat each permitted ordering from a pinned checkpoint. Require the same outcome for equivalent histories, an explained difference for changed triggers and a legal next action or authored ending in each run. Save expected and actual state differences.
- **Achievable** — Proposed QA reviewer using the frozen expectations from 1.1 and independent synthetic control runs. Requires 3.
- **Relevant** — R4 detects a route that only works in the order used during implementation.
- **Time-bound** — W16, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — List expected differences before replay. Execute each visit order, compare journal and witness views and trace any mismatch back to its earliest divergent event.

### 4.2 · Resume the area through interruptions and upgrade

- **Specific** — Produce a disposable Android recovery run for pending travel, a DM question, an unresolved combat choice and the return visit across an app upgrade.
- **Measurable** — Compare continuous play with force-stop, host loss and an in-place update. Require the same decision and balances, one pending action and matching content identity. Reject an incompatible revision safely. Save private receipts and aggregate slot-integrity results.
- **Achievable** — Proposed Android tester using isolated profiles, a shared disposable test signer and Stage 6 ownership checks. Verify device and host access before running. Requires 3, 4.1.
- **Relevant** — R4 allows a multi-session test without risking an older play or repeating a costly action.
- **Time-bound** — W17, after prerequisites clear. Allow 5–12 active hours including verification.
- **Execution** — Record the old slots, exercise update cancellation and installation, then resume in each state. Compare against a clean launch and check that Bell Lane, the public sample and original chat fixture are untouched.

### 4.3 · Review playability and the player journal

- **Specific** — Review the two private journeys for legible next choices, movement comfort, roleplay consistency, story-driven timing and journal accuracy. Provide a short spoiler-free feedback request only for questions requiring player judgment.
- **Measurable** — Compare every observed journal claim and DM callback against its witness record. Record any stalled choice, repeated prompt or unearned urgency. Require no false or premature entry and a usable continuation on both routes. Mark unavailable personal comfort feedback as pending.
- **Achievable** — Proposed playtest reviewer using the two recorded routes, audience reports and phone-sized captures. Requires 3, 4.1.
- **Relevant** — R4 checks whether the player can understand events and resume without reading GM notes.
- **Time-bound** — W18, after prerequisites clear. Allow 3–7 active hours including verification.
- **Execution** — Resume with no chat history, identify the next action from the player view and check it against the receipt. Reproduce reported friction and retest changes. Keep subjective observations separate from automated verdicts.

### 4.4 · Verify privacy and the region handoff

- **Specific** — Prepare the reviewed area revision, 5e capability ledger, deferred route contracts, isolated saves and private traces for Stage 8. Prepare a separate redacted public report and public test artifact.
- **Measurable** — Compare the handoff against the scope ledger and scan public outputs, diagnostics, identifiers and packaged files for private markers and unexpected inputs. Require complete tested-area coverage, zero private exposure, and a valid stopping point at every deferred exit. Save the public verdict and a private manifest.
- **Achievable** — Proposed release reviewer using the allowed-input manifest, local archive inspection and independent private review. Requires 4.1, 4.2, 4.3.
- **Relevant** — R4 preserves the distinction between a private campaign and a reusable Android player.
- **Time-bound** — W19, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Rebuild from public inputs, inspect contents, reopen the approved private revision separately and compare the next decision from a handoff fixture. Route failures to their owning nodes.

## 4 · An independently verified private playtest

**Integration** — Proposed verification lead in W20, after prerequisites clear. Allow 3–7 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 3.

Select a fresh and an upgraded journey with different visit orders. Replay them from the handoff instructions, then compare observations, permitted consequences and remaining route boundaries with the private review.

**Acceptance** — Pass when both journeys resume without manual repairs and disclose only earned information, the public build is clean and the area handoff can be reproduced. Record the review verdict, capability limits and any outstanding player judgments.

## root · First campaign area ready for regional expansion

**Integration** — Proposed project integrator in W21, after prerequisites clear. Allow 4–8 active hours including verification. Requires 1, 2, 3, 4.

Check R1–R4 on the same content revision. Reconcile the signed public player with the private playtest results. For a finished test release, increment both version fields, verify the signer, save compatibility and exact tested game, check earlier submission status and use the normal Android release procedure once. Keep private data on the approved private import path.

**Acceptance** — Pass when one connected area supports the reviewed alternate approach, conversation, fight, travel and later consequence across sessions, the Stage 8 package is reproducible privately and the public update is verified or submitted. Save the game digest, transfer result and coverage verdict. Distinguish receipt and installation from submission.

## Decisions and continuation

- Reconcile the Stage 6 delivery, host policy and Stage 5 source decisions first. Run `python3 -B tests/remaining-trees.py` to check structure and cross-stage gates. Independent evidence is recorded below. The next local action after the gate is 1.1.
- Revision 1 assigns source approval to 1, calibrated play space to 2, behavior to 3 and verification to 4. Revising a floor reopens sight, path, witness and encounter results that depend on it. Revising an NPC reopens affected disclosures and later consequences. Keep prior IDs and map any replacements.
- Record completed results by node, including private evidence locations in the private ledger. Mark an unavailable required source, playtest host or unsupported rule as a blocker with a concrete retest condition. Continue independent work and retain the last approved source revision and playable save.
- Stage 8 receives a verified area revision, coverage and 5e capability ledgers, cross-region boundary list, isolated private fixtures and repeatable encounter, conversation and return-trip traces. Reuse the private installation route. Keep approvals scoped to the tested area.

## Independent work · 0.16

These are isolated checks performed while the upstream host is unavailable. The main schedule still measures acceptance of the full area. No changes were made to the live play, its initial conditions or its memory.

The extended first-area exercise contains 16 named locations on two floors, 32 directed crossings, four physical items and four checks. A full scripted visit passed 71 story and 26 map or combat commands. Two small tactical sections use measured square geometry. The rest of the visit uses named links. An additional separate revision tests an encounter consequence, including a returning party member who missed the event. [Six isolated imports](../evidence/first-area/visits.log) preserve the legacy and public slots through preview cancellation and cold reopen. No undisclosed outcome belongs in this record.

Run the local verification entry point under the private Stage 8 workspace using `python3 -B private/campaigns/stage8/verify-all.py`. It uses disposable plays and sensitive inputs. Keep detailed traces local and report only aggregate results.
