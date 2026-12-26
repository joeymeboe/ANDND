# Raising automation across ANDND

**Proposal only.** Keep the highest existing standard in each system and extend its useful parts to others. The first deliverable should be **Playtesting Engine V2**, built on [#70](../../campaign/playtesting70/README.md). Use it to prove what a player can actually do. Expand the existing [development report](../../tools/automation_checks/README.md) to run the appropriate checks automatically.

## What the inventory revealed

The [registry](../engines.md) knows about 58 systems and 95 declared relationships. The [normal check selector](../../tools/automation_checks/selection.py) has 18 named fixtures. I compared every resolved source path against each fixture’s direct trigger patterns, using the existing selector logic without starting the game.

- Only **40 of 1,585 unique files** match a direct trigger. **41 systems have no match**, 14 have partial matches and three have matches for every declared file. A match can be incidental. The sole matched publishing file triggers usage-related checks.
- This measures which edits can start a routine check by themselves. Additional files can invalidate cached results without selecting a test. Separately run checks, release proofs, schedule validation and custom journeys are outside this count. It is neither a test coverage figure nor an automation score.
- A high-value gap is the [rules engine](../engines.md#engine-rules). Ten systems list it as a direct dependency, yet none of its nine registered files selects a fixture by itself. The spell engine has 508 registered files and one direct match. Meanwhile character assets already have change detection, targeted checks and visual evidence.
- Some old checks have lost their connection to the game. [Exception recovery](../../campaign/exceptions71/coverage.py#L76) submits a file to a [playtest driver](../../campaign/playtesting70/model.cjs#L25) that rejects unregistered adventures. [Forge staging](../../campaign/forge63/stage/reader.cjs#L9) calls a [held packager](../../game/build.cjs#L33). [Quest previews](../../campaign/engine-batch/quests.cjs#L18) request methods the [old world reader](../../game/dm-world.js#L295) no longer exports. These are source findings. No gameplay failure rate was measured.

## What to share

| Existing strength | Extend it to | What the program should do |
|---|---|---|
| [Mapmaking review](../../campaign/mapmaking/v2/review/README.md) | All content builders | Accept a structured request, checkpoint each unit, verify outputs and queue only unresolved cases. Continue independent work. |
| [Spell inventory](../../campaign/engine-batch/spells.cjs) | Classes, features, inventory, quests and adventure imports | Follow each requirement from source through a supported handler to a legal player choice and an observed result. Report the first missing connection. |
| [Character equipment impact checks](../../tools/automation_checks/gear-impact.cjs) | Maps, effects, animations, camera and interface | Map a change to affected examples, recapture those examples, compare with approved references and retain prior evidence. |
| [Optional rule combinations](../../campaign/engine-batch/preferences.cjs) | Character creation, equipment, combat and recovery | Cover interactions between pairs of settings automatically. Keep explicit multi-step cases for known failures that pairwise checks miss. |
| [Save recovery](save-engine-v3.md) and [publishing](../../tools/release/README.md) | Every stateful builder and test run | Interrupt at meaningful boundaries, resume safely, reject stale results and verify that costs and effects apply once. |
| [Playtest reduction](../../campaign/playtesting70/reduce.cjs) and [exception handling](../../campaign/exceptions71/README.md) | Every reproducible failure | Save a short reproducer, group failures by cause and reuse a repair only when its assumptions still hold. Escalate one unresolved example per cause with the complete affected list. |

## Automate creation as well as verification

Start with one structured request per content family. Reuse the program that already understands that family. The shared registry should describe what each builder accepts, what it produces, which other systems depend on the result, what proves success and when to stop for review.

- **Author once.** Capture the source, intent, variants, expected player outcome and unresolved decisions. Keep the original evidence and the author’s decisions separate from generated files.
- **Generate related work together.** A new power should generate the supported cost and level variants, targeting choices, player descriptions, resource changes and test cases. Equipment should generate compatible meshes, attachment points, pose examples and loadouts. A room should generate legal approaches, prop placements, sight checks and return trips. Use the existing builders for each. Missing behavior remains explicit.
- **Fix the shared cause.** If ten powers need the same unsupported targeting behavior, report one missing capability with ten affected powers. Once the behavior is approved and implemented, rebuild those ten, check each outcome and leave unrelated work untouched. Retain a human or agent decision for ambiguous rules, visual quality and genuinely new mechanics.
- **Scale only after one playable example.** Compare generated and hand-authored results against the same player experience. Test utilities on reversible local examples. Keep review and release decisions with their existing owners.

The registry needs a small accuracy pass first. For example, [exception handling](../../tools/engine_registry/catalog/development.json) declares no dependencies even though it calls the playtester, and the [offline pack compiler](../../campaign/offline/pack/compile.cjs#L5) imports the map catalog while [content delivery](../../tools/engine_registry/catalog/infrastructure.json) declares none. Cross-check imports and subprocess calls against the declared relationships. Require review for ambiguous or optional links.

## Playtesting Engine V2

The [registered driver](../../campaign/playtesting70/registered.cjs) already starts synthetic parties, tries legal choices with repeatable randomness and checks restore. It supports House and Mine, currently with a Mystic and Pugilist in either order. Its inventory does not enumerate every private room, repeated trigger, character build or distinct ending. A legal command can still have a missing or unusable button.

**How it finds new problems.** Give the program player goals such as reaching a newly unlocked floor, spending the last point of a resource or returning to town with the same party. Use existing navigation and legal choices to explore paths. Prioritize changed features, untried actions and previously failing states. Try both direct and alternate approaches, including cancelling, switching characters and reopening mid-task. Keep repeatable random exploration for surprises. Flag loops or missing options for investigation, then narrow each reproducible fault to the fewest steps that still fail. Send an agent the failing steps, expected and observed result, affected cases and relevant screen or timing evidence. Keep successful runs quiet.

**One scenario, three ways to run it**

1. **Game rules and state.** Run many cheap cases through the current shared session. Vary party, earned resources, location, conditions, equipment, seed and online availability. Check the outcome against an independently specified expectation. Preserve legal refusals. A generator must never grade its own answer.
2. **Actual controls.** Replay representative cases through the same client players use. Tap a projected map point, portrait, button or target. Compare the resulting state with the first run. Verify visible feedback, camera, walk timing and input responsiveness at 320 and 390 pixels. Reuse [room journeys](../../tests/room-journey.cjs) and [frame comparisons](../../tools/automation_checks/frames.cjs). A missing control must fail even if an internal command succeeds.
3. **Installed behavior.** Select a smaller set for genuine storage, lifecycle, performance, audio focus, gestures and upgrade risks. Use disposable saves and isolated peers. Compare cold resume with uninterrupted play. Keep physical-device measurements distinct from desktop simulations. Reuse authorized diagnostic evidence without putting player data into test cases.

Every scenario declares its goal, eligible starting state, legal setup, independently expected effect or refusal, recovery point and required observations. Record build and content revisions, seed, input sequence, measured result, remaining branches and evidence location. Keep separate results for passed, failed, unsupported, blocked, unavailable and unexplored. A search budget expiring cannot prove a softlock. Never promote an authored draft to a playable campaign just to test it.

**First proof — an existing Death House doorway.** Use a synthetic party in a known, unlocked pair of rooms. Tap a destination through the doorway, redirect, finish, tap back on the next frame and repeat at 1× and 3× with a delayed save. Compare equal-distance ordinary and doorway step timing at each speed. Require one crossing per intended traversal, correct arrival for both characters, stable camera behavior, no input lost and the same final state after reopening. Repeat against a locked door and verify no crossing. Deliberately suppress the tap target in a disposable test and require the control test to catch it. Preserve the smallest failing trace.

**Second proof — one earned Mystic power.** Exercise both party positions, eligible and ineligible targets, exact psi, cancellation, a stale repeated tap, hit or save feedback and restart. Require one charge for a successful use, none for rejected actions, and the independently expected HP and condition changes. Use Soul Harvest with predetermined rolls, a wounded Mystic, and a target that survives. Test the separate defeat-triggered healing effect with its own eligible case. Then generate related cases from the spell and class inventories.

## Execution order

| Stage | Work and prerequisite | Acceptance before expanding |
|---|---|---|
| 1. Repair the connections | Inventory actual registered readers and consumers. Add missing dependency edges after review. Replace obsolete positive fixtures with registered examples, preserve rejection cases and route historical data to static checks. Bind #71 to the current #70 campaign ID, revision, party, seed, budget and trace. | Reproduce one failure on the same revision. Reject a different revision and an unregistered pack. Identify a blocked reader before spending compute on repeated attempts. |
| 2. Build the two playtesting proofs | After registered execution works, join existing session, control and recovery tests using one scenario description. Keep the original checks in place. | Both positive journeys, refusals, deliberate failures and restart comparisons work. Report exactly which layer failed. Inspect actual phone-sized results. |
| 3. Automate selection | Start read-only comparison alongside stages 1–2. Let the registry suggest affected systems. Map reviewed engine IDs and operations to an allowlist of local checks. Combine them with all current triggers. Include exact test inputs, environment and relevant dependencies in reuse decisions. | Prove no existing check disappears. A worker edit adds storage checks, a rules edit selects affected casts and actions, and a repeated run reuses unchanged successful evidence. Missing links stay visible. |
| 4. Expand in parallel | After the proofs, use the system-by-system rows below. Start with rules and powers, world traversal and encounters, and saves and sync. Then expand to remaining creators, presentation, narrative and delivery. | Every system has an applicable automated example or a named, justified hold. A change to a shared input selects all required downstream examples without a full replay of unaffected work. |
| 5. Reduce intervention | Reuse the batch runner, exception ledger, diagnostics and handoff records. Generate proposed cases from sanitized incidents. Automate only reversible repairs with an independent verifier. | One known fault is detected, reproduced, narrowed, repaired in isolation and rechecked. One ambiguous fault stays held. Unrelated systems finish, and a repeat produces no duplicate work or side effects. |

**Preserve existing strengths.** For each system, record its current commands, successful outputs, deliberate refusals, review boundaries, supported cases and manual steps. Compare old and proposed paths on identical fixtures. Keep the original path until equivalent or stronger behavior is demonstrated. No test removal to improve a score. No silent content simplification, new live service calls, changes to real saves, automatic creative approval, or automatic release authority. Keep local agents paused.

**Measure value per change.** Compare a clean run, an unchanged rerun, a one-input edit and an intentionally broken case. Track manual decisions and repeated interventions per accepted result, fresh input, cached input and output tokens for workers and coordinator, machine time, cache reuse, unresolved cases and escaped regressions. Count authored, runnable, actually exercised, restored and visually reviewed results separately. Start with zero lost prior checks, zero false approvals on known broken cases and no repeat agent decision for unchanged verified inputs. Establish savings from comparable runs before setting a percentage target.

## Current state and upgrade for each system

The first column links to the registry. The fraction counts direct trigger matches among that system’s declared files. Shared files appear in multiple rows, so only the headline counts are deduplicated. The recommendations describe future work.

### Maps and 3D world

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [Mapmaking](../engines.md#engine-mapmaking) | 0/78 | Builds fitted scenes and queues visual reviews. | Borrow the campaign manifest to discover room rosters. Require each room to have current evidence or a specific hold. |
| [Autonomous mapmaking](../engines.md#engine-autonomous-mapmaking) | 0/17 | Caches first attempts, draft journeys and images. | Score unseen sources against independently labeled references. Count false additions and missing features alongside interventions. |
| [Map interpretation](../engines.md#engine-map-interpretation) | 0/34 | Extracts PDF text, keys and candidate geometry. | Use visual review crops for conflicts and unreadable labels. Retain competing interpretations with citations for one decision. |
| [Map reconciliation](../engines.md#engine-map-reconciliation) | 0/11 | Checks candidate repairs and directed routes. | Use the playtester’s earned key states. Test required paths before and after unlock and reject forbidden reverse travel. |
| [3D Room Builder](../engines.md#engine-room-builder) | 0/62 | Caches room revisions, placements and conflicts. | Group conflicts by shared model and placement rule like spell handler gaps. Refit only affected rooms and retest approaches. |
| [Building and interior generation](../engines.md#engine-interiors) | 0/7 | Fits measured rooms with one exterior cardinal door. | Generate rotation, approach and return cases from each door. Start with one measured two-door room and verify both after recovery. |
| [3D world generation](../engines.md#engine-world-generation) | 0/19 | Builds surveyed scenery and masks with authored connections. | Use validated geographic records for additional regions. Check anchor alignment, continuity and stable saved addresses. |
| [Unified navigation](../engines.md#engine-navigation) | 0/8 | Plans weighted routes with per-step permission checks. | Generate interrupted, occupied, redirected, locked and returning journeys for each new crossing. Compare legal cost and final tile. |
| [Creature visibility and party knowledge](../engines.md#engine-visibility) | 0/7 | Tracks party observations separately from personal actions. | Generate actor, hiding, blindness, doorway and reload combinations. Check disclosure and permitted targets separately. |
| [3D room renderer](../engines.md#engine-renderer) | 1/6 | Draws distance bands, character depth and cutaways. | Use equipment-style impact selection for changed scenes. Compare stable landmarks, occlusion and both phone widths, then inspect affected views. |
| [Room camera](../engines.md#engine-camera) | 0/6 | Supports Free, Follow and Sticky Follow. | Replay the same gesture sequences during travel, combat and resume. Detect drift, lost taps and unintended mode changes. |

### Campaign and storytelling

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [Campaign compiler](../engines.md#engine-compiler) | 0/7 | Validates versioned, cited campaign records offline. | Join the compiled inventory to the live handler list. Report records with no executable equivalent before packaging. |
| [Campaign loader](../engines.md#engine-campaign-loader) | 0/5 | Validates manifests. Generic packaging is held. | Compare menu choices, registered content revisions and restore bindings. Refuse mismatches, with a specific reason. |
| [Shared campaign runtime](../engines.md#engine-shared-runtime) | 4/12 | Runs approved campaigns through the shared reader. | Generate eligible parties from the class builder and distinguish actual endings. Check every registered entry and return through the same reader. |
| [Adventure interpretation](../engines.md#engine-adventure-interpretation) | 0/12 | Extracts cited facts and unresolved questions. | Join each obligation to placement, compiled record and observed outcome. Report missing, duplicate and untested mappings separately. |
| [Declarative gameplay engine](../engines.md#engine-gameplay-engine) | 0/3 | Validates schemas. The old binding is retired. | Compare authored conditions, charges and effects with current shared handlers. Require a valid case and denial before enabling a new operation. |
| [Encounter and consequence engine](../engines.md#engine-consequences) | 1/7 | Uses a shared event core. Old standalone replay is disabled. | Replay timed branches through registered sessions. Compare durable changes, witnesses and repeated event behavior after reload. |
| [Quest engine](../engines.md#engine-quest) | 0/6 | The historical pilot still supports some authoring checks. | Replace retired execution calls with goal traces from the shared session. Verify alternate approaches, missed deadlines and recovery. |
| [DM decision validation](../engines.md#engine-dm-decision) | 1/6 | Current commands require fresh offers. Old controllers are historical. | Replay a direct choice, a suggested choice and cancellation. Require equivalent outcomes and no charge for stale or cancelled requests. |
| [Ask the DM reasoning](../engines.md#engine-dm-reasoning) | 1/8 | Checks evidence and answer freshness offline. | Generate actor and audience variants using mock responses. Reject hidden facts, unsupported references and game-state mutations. |
| [NPC memory and witness knowledge](../engines.md#engine-npc-memory) | 0/10 | The chat journal records audience-specific knowledge. | Use common witness, correction and promise cases for each supported reader. Report phone parity as unknown until demonstrated. |
| [Campaign Forge](../engines.md#engine-forge) | 0/15 | Coordinates drafts, checks and repairs. App staging is held. | Separate unsupported registration from broken restores. Resume from the first missing requirement when it is resolved. |

### Characters and content

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [3D character builder](../engines.md#engine-character-builder) | 2/5 | Shares worn appearance across editor, sheet and game. | Generate paired character combinations. Compare editor, starting sheet, map, combat and restart for both roles and screen widths. |
| [Character asset compiler](../engines.md#engine-character-assets) | 8/8 | Generates meshes and compares changed loadouts. | Map every changed item type to affected synthetic loadouts, poses and views. Account for every unsupported equipped type. |
| [3D character rig and gait](../engines.md#engine-rig) | 2/4 | Uses shared gait and sockets with a single carrying grip. | Borrow spell event timing for a two-handed action. Measure contact, stance and occlusion across normal and reduced-motion poses. |
| [Class and subclass engine](../engines.md#engine-class-engine) | 0/27 | Rehearses progression for both party positions. | Link earned awards to actual offers, charges, effects and restore. Demonstrate one martial path and one caster before expanding. |
| [Race and subrace builder](../engines.md#engine-race-builder) | 0/7 | Validates supported origins and grants in projections. | Generate eligible and invalid parentage cases. Compare selected racial traits with observable gameplay effects in both positions. |
| [Feat builder and racial choices](../engines.md#engine-feats) | 0/13 | Provides evaluated previews and selected live choices. | Join feat grants to the spell inventory. Check payment, lasting effects, rest and older saves. Keep unpublished revisions isolated. |
| [Mystic and Mystic Expansion](../engines.md#engine-mystic) | 0/110 | Has Order and psi cost inventories with partial runtime support. | Generate power cases at exact, insufficient and excessive cost. Verify cancellation, healing, recovery and both roles under current award rules. |
| [Spell rules and casting](../engines.md#engine-spells) | 1/508 | Resolves targets, costs and concentration for supported routes. | Generate cast, refusal, interruption and restart cases per effect family. Compare independent resource, condition and world changes. |
| [Desktop spell builder](../engines.md#engine-spell-builder) | 0/97 | Binds definitions and checks registration against readers. | Attach proof to each supported casting mode. Group absent handlers and missing scene requirements once for all affected spells. |
| [Character build import](../engines.md#engine-character-import) | 0/4 | Maps two verified level-one builds to drafts. | Generate equivalent manual and imported builds. Compare starting actions and sheets. An unsupported field must leave the draft untouched. |
| [Player content packs](../engines.md#engine-content-packs) | 0/8 | Browse and recovery paths exist. Live activation is constrained. | After issuer approval, bind one spell through selection, actual cast, restart and sync. Keep the previous selection playable on interruption. |

### Gameplay

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [2014 5e rules and checks](../engines.md#engine-rules) | 0/9 | Resolves checks from validated inputs and supplied rolls. | Use independent arithmetic for action, save and contest outcomes. Check duplicate submissions, modifiers and witnessed results. |
| [Combat engine](../engines.md#engine-combat) | 0/13 | Places and resolves encounters on the exploration map. | Turn placement previews into real entry and exit journeys. Count formations and fallbacks separately. Preserve camera and party positions. |
| [Tactical turn resolver](../engines.md#engine-tactics) | 0/7 | Resolves turns across multiple encounter adapters. | Replay equivalent situations with fixed geometry and rolls. Check legal targets, reactions, movement cost and retained conditions. |
| [Combat action economy and selection](../engines.md#engine-actions) | 0/7 | Issues turn-specific offers and tracks additional actions. | Generate grant-source and spending combinations. Exercise extra attacks, bonus actions and reload without losing or doubling actions. |
| [Magic animation engine](../engines.md#engine-magic-animation) | 0/24 | Plays visible magic events. Gallery coverage is broader. | Link recipe IDs to real committed events. Capture affected views only. Confirm hidden outcomes stay hidden. |
| [Continuous party movement](../engines.md#engine-movement) | 0/8 | Runs continuous walking and reached-square recovery. | Extend the doorway proof to stairs, long outdoor walks and changed speed. Measure input latency and frame stalls separately from route timing. |
| [Inventory, equipment and party transfers](../engines.md#engine-inventory) | 3/7 | Tracks ownership, transfer, load and visible equipment. | Generate equip, give and restart sequences per item family. Compare appearance, weight, ownership and actions. Preserve unknown weights. |
| [Character advancement and milestones](../engines.md#engine-progression) | 0/7 | Issues campaign milestones and rehearses class growth. | Replay real earned awards, incomplete selections and repeat claims. Compare uninterrupted and restored sheets in either order. |
| [Optional rules preferences](../engines.md#engine-optional-rules) | 1/5 | Checks pairwise settings and stored values. | For each supported setting prove its intended effect in the game and after restart. Confirm unsupported settings stay inert. |
| [Animated dice and shake-to-roll](../engines.md#engine-dice) | 0/6 | Plays results from eligible prompts. | Replay reordered tap and shake events. Require one result and the right displayed total. Keep physical sensitivity as a device check. |
| [Adaptive scene sound](../engines.md#engine-sound) | 0/3 | Switches ambience and music using public scene cues. | Replay combat, location, focus-loss and restart transitions. Compare cue order automatically and retain listening review. |
| [NPC and narrator speech](../engines.md#engine-speech) | 0/3 | Matches lines to recorded takes. The production cast is empty. | Queue only missing or changed clips. After approval verify a witnessed line, caption, interruption and silent recovery. |

### Persistence and infrastructure

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [Save Engine](../engines.md#engine-saves) | 3/9 | Orders local writes and resumes from verified checkpoints. | Automatically select stalled-write, migration and cold-restart cases. Verify every confirmed revision survives and stale replies cannot replace it. |
| [Background sync](../engines.md#engine-sync) | 1/11 | Resumes uploads and verifies ancestry and receipts. | Share fault cases with delivery. Interrupt after commit, retry, conflict and alternate two saves. Preserve newer edits and the last good backup. |
| [App diagnostics](../engines.md#engine-diagnostics) | 0/6 | Traces stalls, load stages and report uploads. | Generate route and field checks from the event vocabulary. Turn sanitized incidents into disposable regression cases without private payloads. |
| [Offline content delivery](../engines.md#engine-content-delivery) | 0/8 | Validates chunks and resumes interrupted installation. | Compare pack and reader versions before activation. Abort on corruption and reopen the prior working set. Installation grants no new authority. |
| [Android publishing](../engines.md#engine-publishing) | 1/28 | Selects proofs and resumes a single authorized delivery. | Use dependency impact to explain needed proofs and reuse exact evidence. Preserve both approval stages and prevent duplicate submission. |

### Development automation

| System | Direct matches | Automated today | Next upgrade and proof |
|---|---:|---|---|
| [Automatic development checks](../engines.md#engine-automation) | 12/12 | Runs selected checks, reuses results and refreshes the registry. | Join affected systems to reviewed check IDs. Compare old and expanded selections, label uncovered behavior and retain all existing triggers. |
| [Engine batch runner](../engines.md#engine-engine-batch) | 0/19 | Isolates builders, fingerprints inputs and recomputes joined results. | Send added, changed and removed rows to matching game scenarios. Compare clean and reused runs, isolating failed siblings. |
| [Automatic playtesting](../engines.md#engine-playtesting) | 0/5 | Explores registered House and Mine sessions, replays and reduces failures. | Add goal-driven cases, varied party builds, touch replay and independent outcome checks. Prove it first with the doorway and Mystic journeys. |
| [Automatic exception management](../engines.md#engine-exceptions) | 0/11 | Groups issues and attempts bounded repairs. Its coverage replay uses an obsolete input. | Use the registered playtest identity and recheck every trace before reuse. Keep stale and unsupported cases held. |
| [Architecture audit](../engines.md#engine-architecture-audit) | 0/250 | Scans files, ownership and historical consumers. | Compare discovered imports and disabled paths to registry links. Flag discrepancies before test selection. Require independent removal decisions. |
| [Automation reporting](../engines.md#engine-automation-report) | 6/6 | Combines notes, usage and review decisions. | Join expected assignments before totaling results. Count omitted contributors and unavailable counters explicitly. |
| [Agent handoff](../engines.md#engine-handoff) | 1/10 | Protects claims, checkpoints and independent decisions. | Draft evidence and proposed schedule updates from matching results. Reject stale ownership, changed dependencies and self-approval. |
| [Local agent management](../engines.md#engine-local-agents) | 0/26 | Supervised assignment tools remain paused. | Keep the pause. If separately enabled, use the same work IDs, isolation, failure evidence and per-accepted-result measures. |
