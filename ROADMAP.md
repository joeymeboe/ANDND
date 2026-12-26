# ANDND · Full game roadmap

**First release goal** — Play a private Curse of Strahd campaign on Android from character creation through an ending, using 2014 D&D 5e. A player can switch between exploration, conversation and tactical combat, leave for months and pick up at the same decision. The game remembers what each person saw and keeps undiscovered information hidden.

## Five-phase production plan

The [project log and handoff](PROJECT_LOG.md) records the latest delivery, work by owner and where to resume.

[32 production plans](design/production/README.md) cover the full game. The [three developer briefs](design/production/developers.md) identify owners, first deliverables and handoffs. Run `python3 -B tests/production-trees.py --next all` for assignments and remaining dependencies. Earlier stage records preserve playtest evidence and stage signoffs.

## What works today

The [0.42 campaign-only app](PROJECT_LOG.md) opens directly to the campaign. It keeps the [existing phone creator](evidence/production/01/rogue-41.png) and leaves the older standalone adventures and demos outside the current launcher. The [next three-chat plan](design/production/death-house/README.md) covers character creation, the entire Death House interior, advancement, consequences and a contextual minimap. The earlier releases below document the work that led here.

The [second integration batch](design/production/integration-handoff.md) adds [Bell Wharf](examples/The-Mill-Bell-Wharf.andnd), [saved play management](evidence/production/28/manage37.png), [the desktop Lantern Relay](evidence/production/32/relay37.md) and [minimap recovery](evidence/production/31/chart38.log). It preserves the original Mill Bell adventure. The regional and production host approvals are still open.

The [integration handoff](design/production/integration-handoff.md) and [remaining checks](evidence/production/31/remaining41.log) separate the signed test build from full campaign acceptance. [The two Android starts](evidence/production/18/acceptance31.md) exercised 161 decisions against the isolated host. [Map conversion](evidence/production/20/package37.md) has 38 of 69 registered addresses. Eleven are full, 26 cover bounded views and one covers a short strategic interval. [Class coverage](evidence/production/32/trial31.md) distinguishes the playable level 5–6 trial from all seven desktop histories.

[ANDND 0.41](ANDND-0.41.apk) introduced the [editable party](evidence/production/01/campaign41.md) with level 1 Rogues, attributes and companion choices. See [verified delivery](evidence/production/31/delivery41.log), [remaining character coverage](design/production/creator41.md) and [overall checks](evidence/production/31/remaining41.log). [Campaign on Android](campaign/session40.md) uses the private desktop host. The [opening](evidence/production/18/session40.md) ends before regional travel. Ordinary adventure saves use Menu → Export save and accept older encrypted files with their original password. Keep the matching adventure revision. The [offline phone link](evidence/production/08/pair34.md) worked. [Live classification](evidence/production/13/report.md) is still unverified.

The [new minimap](evidence/production/31/lantern38.png) shows your position and the way back on visited square boards. [The Mill Bell](examples/The-Mill-Bell.andnd) is an optional import with two endings and a compatible Pugilist draft. [The four introductory routes](evidence/production/16/intro36.md) passed offline under the restricted reader.

**Presentation** — The [public model comparison](evidence/production/27/presentation.md) covers seven distinct figures, furnishings on measured maps, motion and sound. [The new adventure](examples/The-Last-Edition.andnd) is an optional import.

**Regional play** — [Verified public scope](evidence/production/31/handoff26.md) now includes returning from two combats to a timed journey with interrupted rest, alternate travel and a single elapsed-time history. [The optional import](examples/Post-Road-Watch.andnd) contains original public rooms. The 16-location campaign survey is still private.

**Player and combat work** — [0.25](TESTING.md) connects a saved hero to Floodgate, adds separate branches for eligible pack revisions, retains older combat receipts and adds a post-milestone patrol. [The Last Pump](examples/Split-Level.andnd) is an optional original adventure for ledges, falls, silence and reactions. Full regional content still needs placement and traversal review.

**Movement** — Choose a grid destination by tapping. The board stays fixed during a walk, cancellation or arrival on the same floor. The [Android upgrade](evidence/grid-017/android.log) retained the existing board and measured zero movement of the map in the courtyard and watch room.

[Adventures](Demo.md) offers The Floodgate, The Last Ferry, Beacon Watch and local imports. The Floodgate is an original offline adventure with three 3D floors, two linked encounters and three possible endings. The [Android test](evidence/linked-campaign/android.log) went from an earlier save through an upgrade, two battles and a completed ending. Backups keep one play and require the matching content revision. In Bell Lane, a recruited companion follows you on Bell Lane. Tap them or their name to ask them to wait or rejoin. The game supports tapping the bakery door and stairs in either direction, an optional street joystick, visible room squares and a camera that turns around the selected target. You can play a fighter and wizard together or solo in Bell Lane. Both combat approaches now use 3D scenery and models, individual turns, reactions and rescue. A two-floor bakery, optional delivery and timed cart connect exploration to the quest. The quiet route and older solo saves remain playable. The [campaign guide](campaign/README.md) and [DM journal](campaign/memory/README.md) remain separate from the offline app.

## Step 1 · The open gate

[Step 1 Brain Tree](design/bell-lane-brain-tree.md) tracks the 25 tasks, six integrations and evidence. Run `python3 -B tests/bell-tree.py` to check the record. [Android checks](evidence/bell-lane/android.log) covered all four earlier street states and 22 decisions across force-stop and upgrade.

1. **Create one campaign save.** Give the hero, quest, NPCs and encounter stable IDs. Save location, health, slots, effects, turn, remaining actions, positions, rolls and pending choices together. Preserve existing preferences and isolate practice saves.
2. **Connect the quest.** A conversation leads to an encounter in the world. Let the player take a different route or withdraw. Keep the current spell drawer and movement controls. Keep practice retries separate.
3. **Resolve consequences.** Carry resources forward. Make victory, withdrawal, a bypass and defeat lead to explicit next steps. Update the route, journal and relevant dialogue once. An absent NPC can learn the result when told.
4. **Prove recovery.** Compare an uninterrupted run with force-stops during a reaction, after a cast, during the wolf's turn and on return to the street. Repeat through an app upgrade. Require the same next choice, rolls, costs and quest state, with no duplicate rewards.

**Player feedback** — Joey confirmed both routes, withdrawal, resuming combat and returning to Mara. Her dialogue uses saved quest flags. A later DM test will need to show who witnessed an event and who learned about it afterward.

## Item 32 · Custom player options from PDFs

**[Phase 1 plan](design/production/32.md)** · The [Pugilist 3.5 trial](evidence/production/32/source.md) covers one fight club at levels 5–6 in Bell Lane. A saved draft can also start a separate Beacon Watch game. The eight-category variant sample remains supported. Full progression, additional class features and campaign-wide migration remain open.

- Support classes, subclasses, races, subraces, backgrounds, feats, items, equipment, spells and other player options. Include their level tables, choices, prerequisites, proficiencies, actions and resource costs.
- Preserve page references during conversion. Flag unclear text or mechanics the engine cannot yet resolve. Add missing rules before offering the affected option to players.
- Use versioned content packs. Let each campaign enable its allowed options. Show the source and level progression before selection. Keep existing characters tied to the version they used until an explicit migration.
- **First supplied-source milestone** — Convert one supplied class PDF, create a character with it, level up, use a class feature in combat, rest, then save and resume with the same choices and resources. The installed content works offline.

[Twenty quality-of-life ideas from BG3 mods](design/bg3-quality-of-life.md) are ranked design candidates for the app. They are separate from the numbered commitments.

## From one quest to the full campaign

The [stage 2 Brain Tree](design/characters-brain-tree.md) records the two classes, one optional companion, short and long rests, and one milestone. Run `python3 -B tests/characters-tree.py` to check the record. [Supported class options and limits](design/character-rules.md) describe this playtest.

**[Stage 3 Brain Tree](design/encounters-brain-tree.md)** — The [0.9 playtest](TESTING.md) made direct companion control the priority. [Encounter rules](design/encounter-rules.md) describe the supported subset. Run `python3 -B tests/encounters-tree.py` to check the record.

**[Stage 4 Brain Tree](design/exploration-brain-tree.md)** — Joey liked the companion and confirmed that taking both turns felt usable. The flat mill yard missed the standard of the original wolf duel. Keep both party controls and real 3D maps for future combats. Run `python3 -B tests/exploration-tree.py` to check the stage record.

**[Interaction consistency](design/interaction-consistency.md)** — Test both directions of every two-way passage from its model and its label. Keep manual approaches, matching landings, costs and cancellation predictable. Review similar interactions whenever one changes.

**Stage 4 phone feedback** — Joey found combat and navigating the two floors usable. The later 0.16 feedback limits joysticks to free-roaming streets. Preserve tap movement, direct interaction with visible doors and clearly marked floor squares. Swiping right should rotate the view counterclockwise about the tapped target. Keep deadlines rare and driven by a story event.

**[Stage 6](design/interactive-dm-brain-tree.md) · 11 of 21 checks passed.** The 0.19 [offline checks](evidence/interactive-dm/host-019.md) cover optional OpenAI action suggestions, limits, paired communication, cancellation and pending choices. Provider and physical-device acceptance are pending.

**[Stage 7](design/first-area-brain-tree.md) and [Stage 8](design/full-campaign-brain-tree.md) · Separate private exercises.** Six isolated imports passed on the frozen app. Five bounded visits cover 113 declared directions. The additional revision verifies a delayed outcome. The private campaign is incomplete and excluded from public builds.

**[Stage 9](design/release-brain-tree.md) · Release engineering.** The test app has password-free save exports, compatibility with older encrypted files, a document picker, slot recovery, Android upgrade checks and a payload audit. Full campaign runs, physical phone performance, battery and human playability checks remain open.

| Order | Work | How we know it works |
| --- | --- | --- |
| 2 · Characters and party | Implemented in 0.9 for two classes and one companion. | Create a caster and a martial character. Recruit a companion, level up and reload. The sheet, dialogue checks and battle menus agree. |
| 3 · 5e encounters | Implemented in 0.10 for two maps, two player-controlled party members and up to two wolves. | [Eight solo and party routes](evidence/encounters/rules.log) reproduce the result from recorded rolls. [Android checks](evidence/encounters/android.log) cover interrupted turns and upgrade. |
| 4 · Exploration and world | Implemented in 0.11 for the bakery, loft, two 3D fights, travel, the cart and Mara. | [24 journeys](evidence/exploration/journeys.json) and [Android checks](evidence/exploration/android.log) cover movement, resume, time, inventory, delivery and the quest report. |

## Remaining Brain Trees

Stage 5 keeps its 6×2 plan. Stages 6–9 each use 4×2. Together the five plans contain 100 tasks and 27 integration checks. The complete campaign repeats regional work as needed, so the task count cannot predict the number of maps or a release date. Run `python3 -B tests/remaining-trees.py` for the current plan checks and the next eligible tasks. Each later plan records independent work separately while the preceding integration is open.

**[Stage 5 Brain Tree](design/campaign-loading-brain-tree.md) · Verified in 0.15** — Load *The Last Ferry* first and verify that each traveler resumes with the right knowledge. Use the same square grid for exploration and combat in Curse of Strahd. Verify scale against each source map and test 3D movement on a measured original square layout. Keep existing Bell Lane hex saves intact. Defer custom hex campaigns. Keep private content outside the APK and Bell Lane saves separate. Run `python3 -B tests/campaign-loading-tree.py` to check the plan and list ready work.

**[Stage 6](design/interactive-dm-brain-tree.md) · 11 of 21 checks passed.** The 0.19 [offline checks](evidence/interactive-dm/host-019.md) cover optional OpenAI action suggestions, limits, paired communication, cancellation and pending choices. Provider and physical-device acceptance are pending.

**[Stage 7](design/first-area-brain-tree.md) and [Stage 8](design/full-campaign-brain-tree.md) · Separate private exercises.** Six isolated imports passed on the frozen app. Five bounded visits cover 113 declared directions. The additional revision verifies a delayed outcome. The private campaign is incomplete and excluded from public builds.

**[Stage 9](design/release-brain-tree.md) · Release engineering.** The test app has password-free save exports, compatibility with older encrypted files, a document picker, slot recovery, Android upgrade checks and a payload audit. Full campaign runs, physical phone performance, battery and human playability checks remain open.

| Order | Work | How we know it works |
| --- | --- | --- |
| [5 · Campaign loading](design/campaign-loading-brain-tree.md) | Use the existing guide and pilot. Audit source coverage, finish profiles and dependencies, verify map scale and exits, and load versioned areas with encounters and story triggers. Keep private content separate from the APK. | Load the public sample and a private test area through the same process. Reject broken links, preserve prior decisions across content revisions and hide undiscovered routes. |
| [6 · Interactive DM](design/interactive-dm-brain-tree.md) | Connect the app to durable memory. Offer 2–3 suggestions and free text. Separate questions from actions, validate proposed actions through the game rules, record the result once and restrict each NPC to its own knowledge. | Resume from a fresh session with the same pending choice. A witness remembers a promise, a bystander does not. A lost connection or repeated request never doubles a roll or cost. |
| [7 · First campaign area](design/first-area-brain-tree.md) | Run one connected area of Curse of Strahd on a separate playtest save. Include dialogue, an alternate approach, a fight, travel and a later consequence. | Play across multiple sessions and revisit in a different order. Check pacing, DM responses and the player journal without revealing future events. |
| [8 · Complete campaign](design/full-campaign-brain-tree.md) | Expand by connected region. Add required creatures, spells, items, encounters, original scenery, animations and sound as each region needs them. Track remaining locations, cross-region events and endings. | Exercise alternate routes, missed clues, returns, failures and endings. Finish a campaign from a new save and another from an upgraded save without manual repairs. |
| [9 · Release](design/release-brain-tree.md) | Finish onboarding, accessibility, save slots, backup and restore, performance, battery use, offline behavior and update recovery. | Restore a long campaign onto a clean test install. Verify small and large displays, long sessions, low storage, cancellation and upgrades before delivery. |

## Parallel work after the desktop pilots

Each project has a second 3×2 Brain Tree. Four projects came together in The Floodgate. The extended rules and private source checks run on the desktop. The main Stage 6–9 records still require a live DM host and campaign-level testing.

| Project | Verified result | Evidence |
| --- | --- | --- |
| [Campaign engine](design/linked-campaign-brain-tree.md) | One continuous quest on the offline Android app, including a persistent return and three endings | [Phone-sized controls](evidence/linked-campaign/touch.log) and [signed audit](evidence/linked-campaign/signed.log) |
| [2014 rules](design/rules-expansion-modifiers-brain-tree.md) | Situational modifiers, rerolls, shared and opposed checks. The game and desktop resolver agreed on 1,200 single-character checks. | [Modifiers](evidence/rules-expansion/modifiers.log) and [comparison](evidence/linked-campaign/rules.log) |
| [Private conversion](design/campaign-conversion-batches-brain-tree.md) | Four additional batches and [conditional variants](design/campaign-conversion-variants-brain-tree.md) bring the total to 56 isolated decisions across 53 source pages. No pages were promoted to live play. | [Batches](evidence/conversion/batches.log) and [variants](evidence/conversion/variants.log) |
| [3D map](design/lockhouse-geometry-brain-tree.md) | Wharf, gear room and winch loft with consistent touch controls and registered stairs | [Touch and geometry](evidence/linked-campaign/touch.log) |
| [NPC reactions](design/npc-story-brain-tree.md) | Private promises, clues, return dialogue and consequences. Repeated local names work across regions. | [Surviving traveler](evidence/npc-story/loss-browser.log) and [region imports](evidence/linked-campaign/regions-ui.log) |
| [Automated play](design/autoplay-next-brain-tree.md) | Successful routes, deliberate defeats, return without the crank, actor loss, ownership changes and recovery | [Runs](evidence/autoplay-next/report.json), [handoff](evidence/autoplay-next/handoff.log) and [full shelf](evidence/autoplay-next/slots.log) |

## Parallel work during the 0.16 playtest

Each 3×2 Brain Tree owns one desktop milestone, its evidence and its next step. These desktop projects leave the app and Stage 6–9 release criteria unchanged. All six first milestones passed their checks. The eight converted decisions remain isolated examples. The second project chat, **Assess Solo D&D App Feasibility**, owns the two linked rules and conversion records. The other four are coordinated here.

| Project | First milestone | Check |
| --- | --- | --- |
| [Campaign engine](design/campaign-engine-brain-tree.md) | Two encounters with one party, a return journey, persistent consequences and a resumable decision log | `bash tests/expedition.sh` |
| [2014 5e rules](design/rules-expansion-brain-tree.md) | Ability and skill checks, passive scores and saves on the existing character sheets | `bash tests/rules-expansion.sh` |
| [Campaign conversion](design/campaign-conversion-brain-tree.md) | Test a small batch of private source decisions against the rules milestone. Keep story content and player outcomes private. | `bash tests/conversion.sh` on the private desktop |
| [3D floors](design/world3d-brain-tree.md) | Verify movement, sight and sound on a two-floor [stairwell model](evidence/world3d/stairwell.html) | `node tests/world3d.cjs` |
| [NPC behavior](design/npc-agency-brain-tree.md) | Remember the speaker, respond to evidence and follow an authored schedule | `node tests/npc-agency.cjs` |
| [Automated play](design/autoplay-brain-tree.md) | Explore story choices, reproduce stuck states and retry decisions after a restart | `node tests/autoplay.cjs` |

Run `python3 -B tests/parallel-trees.py` to see which milestones are complete. Run `node tests/parallel-pilots.cjs` to check the [interactions between projects](evidence/campaign-engine/pilots.log). It checks who can hear through a hatch using restored character sheets and checks whether NPCs remember the correct visitor after a reload.

## Backlog

[Open to-do list with completion percentages, Brain Trees and remaining work](TODO.md) · [Easiest to hardest](TODO.md#easiest-to-hardest)

Show only unfinished items in to-do lists. Group them by priority and lead each entry with its name. Include progress and Brain Tree coverage under the name. Nest subtasks under their parent and list [work awaiting verification](#awaiting-verification) separately. Keep the item numbers for reference when priorities change. Within a priority, “top” means first and “bottom” means last. These numbers are separate from the [32 production plans](design/production/README.md).

### Priority 1

#### Shared gameplay across every campaign

- [ ] **74 · Universal Effects Engine.** [Dedicated Brain Tree XX](design/production/universal-effects.md). Build one system-agnostic way to define and resolve spells, feats, class abilities, equipment, creature actions and world effects. Keep each game's rules in data. Prove that both characters keep their earned abilities, costs, active effects and recovery across a lawful Death House–Barovia round trip before story completion. Require the same current code in every map, combat, offline and desktop route. Reject any build that copies, bundles or can select retired gameplay, even during a failed update or save recovery. Start #74 in an isolated save generation. Keep earlier files and queues untouched. Preserve play and recovery from the new baseline forward.

#### Adding new maps and campaigns

These six projects support #63. Run them in the order below. Each plan includes its own game research, acceptance checks and integration steps.

- [x] **66 · Universal campaign loader.** Load a supported adventure from data files, with its own menu entry and saves, without app edits. [Research and Brain Tree XX](design/production/campaign-loader66.md) [0.149 results](evidence/production/campaign-loader66/receipt.md)
- [x] **67 · Declarative gameplay engine.** Describe traps, puzzles, conversations and effects in campaign data using shared rules. [Research and Brain Tree XX](design/production/declarative-gameplay67.md) · [13/13 accepted, Android 0.150](evidence/production/declarative-gameplay67/receipt.md)
- [x] **68 · Automatic adventure interpretation.** Turn source material into cited campaign records and ask an agent only about unresolved passages. [Research and Brain Tree XX](design/production/adventure-interpretation68.md) · [13/13 accepted](evidence/production/adventure-interpretation68/receipt.md)
- [x] **69 · Automatic map reconciliation.** Resolve conflicting outlines, travel squares, walls, stairs and blocked approaches from measured evidence. [Research and Brain Tree XX](design/production/map-reconciliation69.md) · [13/13 accepted](evidence/production/map-reconciliation69/receipt.md)
- [x] **70 · Automatic playtesting.** Generate legal journeys, check alternate outcomes and catch softlocks and broken saves. [Research and Brain Tree XX](design/production/automatic-playtesting70.md) · [13/13 accepted](evidence/production/automatic-playtesting70/receipt.md)
- [x] **71 · Automatic exception management.** Group failures, attempt safe repairs, verify each change and escalate only unresolved cases. [Research and Brain Tree XX](design/production/exception-management71.md) · [13/13 accepted](evidence/production/exception-management71/receipt.md)

#### Autonomous mapmaking

- [ ] **63 · Make the mapmaking engine completely autonomous.** Start with the supplied map art and accompanying notes. Produce a playable, continuous dungeon and a verified release candidate. Count every agent intervention, including input preparation, corrections and review. Keep release permission separate. Preserve existing maps and saves when a candidate fails.

The [unified compiler](campaign/mapmaking/v2/unified/README.md) already aligns prepared floors and checks routes, placement and bindings. In the [independent exercise](evidence/production/unified-dungeon/r2/receipt.md), an agent prepared the grid, marks and references before the compiler ran. The [Death House rollout](evidence/production/mapmaking/finish/receipt.md) also used prior surveys, authored proposals and independent decisions. Those are inputs to account for when measuring autonomy.

**[Brain Tree XX, revision 2](design/production/autonomous-mapmaking63.md)** · [Offline operator guide](campaign/mapmaking/autonomous63/README.md) · [Execution results](evidence/production/autonomous63/r1/receipt.md). The two controlled examples reached disposable staging. Three publisher samples had no usable room bindings. Prioritize panel boundaries, local legend scope, native room keys and independent scoring. No trained visual inference, OCR or provider is used for map processing.

**Coverage and remaining decisions on new maps**

The offline job now handles cited inventories, measured furnishing and repair, supported interactions and state replay, phone-width WebGL checks, checkpoint reuse and catalog recovery for supported inputs. The following checklist still applies when those steps cannot prove a safe result.

1. [#63.1 V3 · Source interpretation](design/production/map-source63-v3.md) was a historical comparison using local OCR and visual models. The [current reader](campaign/mapmaking/source63/README.md) uses native data. [Ten-map repeat](evidence/production/map-source63/r3/receipt.md) scored 89/197 with 12 wrong or extra links, versus [V2](evidence/production/map-source63/r2/receipt.md) at 58/197 with 19. Improve marker recall and prose binding before unattended use. The [original plan](design/production/map-source63.md) remains available.
2. [#63.2–63.4 Brain Tree XX](design/production/map-geometry63.md) implemented in the [offline geometry reader](campaign/mapmaking/atlas63/README.md). It measures grids, scale, orientation, elevations, alignment and starts where supported. Resolve missing or conflicting evidence before relying on rehearsal assumptions.
3. [#63.3 V2](design/production/map-outlines63.md) now estimates the floor outline before measuring the grid and testing crossings. The [paired benchmark](evidence/production/map-geometry63/outlines-v2/receipt.md) recovered 483/488 labeled floor centers but admitted 151 false floors. [Independent surface checks](evidence/production/autonomous63/r1/receipt.md) reduced false floor to 40 and found 443/488 labeled floors. Four Crypt door proposals still touch exclusions. Both drafts are held. Keep the [original study](evidence/production/map-geometry63/r1/receipt.md) for the separate digital tile cases.
4. Passage detection supports threshold and door symbols, restricted crossing holds, labeled stair pairs and distinct travel and sight lengths. Confirm unfamiliar symbols, one-way, locked or hidden behavior and unsupported links. Real multi-floor art remains unverified.
5. Extract inventories, counts, required features, relationships, placement constraints and intended empty spaces. Select finishes where the source specifies them.
6. Connect props, marks and occupants to game actions, interactions, encounters, triggers and changes in state. Separate what may be seen from what may be used.

**When the program reports an exception**

7. Resolve partial outlines, conflicting widths, ambiguous squares, inaccessible approaches and disagreement between the drawing and the travel survey.
8. Supply missing model types, procedural parts, structural features, attachment points or state variants.
9. Repair impossible fits and account for missing or displaced neighbors, inaccessible objects and intentionally omitted detail.
10. Correct missing markers, incorrect reveal conditions, visibility exceptions and changes after interaction or combat.
11. Provide reproducible routes or game states when locks, puzzles, combat or earlier decisions prevent a normal test visit.

**Review and delivery**

12. Inspect rendered views for missing content, clipping, scale, overlap, readability and presentation regressions.
13. Compare the result with the source, check exceptions and decide whether the gameplay and recovery evidence covers the relevant states.
14. Coordinate batches, affected retries and evidence. The [current approval path](campaign/mapmaking/v2/generate/README.md#release-an-interior) asks for an independent recorded decision before publication.
15. Initiate authorized publication, check both catalogs and reconcile stale approvals, conflicting writes or interrupted deployment when automatic recovery cannot finish.

Measure on unfamiliar source material. Record requested versus delivered surfaces, connectors, furnishings and interactions, omissions, retries, interventions and unresolved cases. An agent-prepared input or a silently dropped requirement does not qualify as an autonomous result. When evidence is insufficient, isolate the affected work and report the precise missing fact without guessing new access or overwriting good content.

#### One movement system

- [x] **61 · Delete the old movement system and use one continuous dungeon route.** Remove every competing movement implementation from source, the worker, desktop and packaged app. Generate a connected world with traversable stairs. Every input must use one authoritative controller and one continuous clock. Preserve existing campaign data and pending saves through migration. Prove that an entrance-to-third-floor tap and its reverse follow a complete visible path with the same doorway timing as short local walks. [Brain Tree XX](design/production/single-movement.md) · [0.143 results](evidence/production/single-movement/r1/receipt.md)

#### Unified dungeon simulation

- [x] **60 · Simulate Death House as one continuous dungeon.** All rooms form one live object. Crossing an ordinary open boundary must never end the walk, load a replacement room or delay a step. Match interior step timing exactly, including visible motion. Have the map maker compile supported floor plans into a unified, validated dungeon in one offline run. Derive floor alignment, walkable surfaces, barriers, connections, furnishings and interaction anchors. Prove this on a second unfamiliar map without per-room preparation or custom code. Report ambiguities and isolate failed builds. Use the same world for movement, combat, targeting and pursuit. Preserve obstacles, locks, concealment, existing campaigns and triggers across floors without resetting initiative. Stream graphics independently. Changing only a descriptive boundary must leave gameplay unchanged. [Brain Tree XX](design/production/unified-dungeon.md)

#### Playable 3D adventurer

- [x] **40 · Walk a 3D adventurer through Death House.** Bring the demo figure, gait, turning and tap-to-walk controls into the furnished game map. Give the selected character a clear marker and show companions only when visible. Keep the path and Stop available without moving the scenery. Resolve interactions through the same rules from objects and labels. Preserve the last committed positions through movement interruptions, actor changes and reloads. Begin with the Hunting Den. [Player on the map Brain Tree](design/production/player-on-map.md) · [0.55 evidence](evidence/production/player-on-map/release55.md)

#### Visual continuity

[0.56 Brain Tree and results](design/production/continuity56.md) · Continuous waypoint movement and persistent creator sections.

[Connected floors Brain Tree](design/production/connected-floors.md) · [0.55 pilot and coverage](evidence/production/player-on-map/release55.md). Link the approved rooms and stairs using measured transforms and the existing host permissions. A direct tap on either visible end of a usable two-way passage or its label approaches and crosses once. Manual approach, walking past, Stop, camera gestures and save recovery never trigger a crossing. Preserve legal party arrivals and all existing lock, discovery and one-way rules.

- [x] **38 · Visual continuity.** Keep the information and controls players need in a stable, visible place while the content they’re working with changes. Apply this principle throughout the app, starting with the floor map and character creator.
  - [x] **One continuous map per floor.** Show the whole current floor in a single view. Cover unexplored areas with fog of war and clear it as the character explores. Keep discovered rooms in place. Walking through a doorway on the same floor must not swap room pages, recenter the camera or change the zoom. Preserve deliberate camera adjustments and restore each character’s discoveries on return or reload. Fog must conceal undiscovered details, labels and tap targets.
  - [x] **Persistent character creator tabs.** Keep the section tabs visible in the same location while the player scrolls or edits. Tapping Race, Class, Attributes, Spells or another section changes only the content panel. Let players jump directly between sections without returning to a start page. Keep the active tab clear and preserve the selected character and draft.
  - **Check on a phone-sized screen.** Walk into the next room and back. The first room stays in place as fog clears. Scroll down in Spells, jump straight to Attributes and back to Spells. The tabs stay visible and the character’s selections survive.

#### Floor continuity and memory

- [x] **43 · Instant room transitions and dimmed room memory.** Complete for the Death House playtest. Remove visible pauses, loading screens and blank frames at room boundaries. Evaluate keeping the current floor resident and changing visibility. Keep each visited room furnished and dimmed from its last witnessed state when outside the party’s sight. Freeze unseen actors, movement and changes until visible again. Never expose unexplored rooms or hidden state. Preserve this memory across saves, floors and offline play and measure cold and warm doorway crossings on Android. [Brain Tree XX](design/production/room-memory.md) · [0.105 · 21/21](evidence/production/room-memory/r1/result.md) · [0.106 movement redesign · 21/21](design/production/movement-architecture.md)

- [x] **52 · Verify walkable floor coverage in the map-making engine.** Automatically compare visible floor with reachable squares from each entrance in exploration and combat. Flag missing, disconnected or wrongly blocked tiles and explain exclusions. Check the Bedroom floor in front of the bed and carpets throughout the house. Rugs alone never block movement. Distinguish permanent obstacles from occupied cells and turn movement limits. [Brain Tree XX](design/production/floor-coverage.md) · [0.139 evidence](evidence/production/floor-coverage/r1/receipt.md)

- [x] **53 · Separate creature visibility from movement.** Everyone sees everyone by default, regardless of reachability, allies, obstacles or room boundaries. Apply explicit exceptions such as hiding and invisibility separately. Keep attack range and movement legality independent. Check the Bedroom ghast with an ally between it and the observer. [Brain Tree XX](design/production/creature-visibility.md) · [0.139 evidence](evidence/production/creature-visibility/r1/receipt.md)

### Priority 2

- [x] **73 · Expand debug data collection across the entire app.** Published in 0.167. [Dedicated Brain Tree XX](design/production/app-diagnostics.md). Extend the [0.165 recorder](design/production/debug-mode.md) from startup through loading, menus, play, saves, sync, recovery and updates. First trace Resume campaign through the loading screen to usable controls, including checkpoint use and replay, and expose the last breakdown in Settings. Use the Barovia pause as a regression case for delayed inputs versus slow frames. Capture incidents automatically and on demand. Show live report upload progress and gaps separately from campaign sync. Summarize evidence on the desktop. Preserve bounded private reports, the off switch and automatic ZeroTier delivery without delaying play.

- [x] **54 · Connect rooms and floors into one continuous play space.** Use shared positions across exploration and combat. Preserve visible actors across doorways and turn changes, including the Den and Bedroom. Align floors and show creatures up and down stairways before crossing. Keep room identifiers for content and saves. [Brain Tree XX](design/production/continuous-space.md) · [0.140 evidence](evidence/production/continuous-space/r1/receipt.md)

#### Spell and ability effects on the 3D map

- [x] **35 · Integrate magical effects into the 3D map.** Extend the [0.52 animation engine](design/production/animation-engine.md) so projectiles and branching bolts travel between visible characters, explosions land on the targeted tiles, and walls, vines and other persistent effects follow the actual terrain. Keep effects aligned through camera rotation, elevation changes and movement. Respect obstructions, visibility and undiscovered space. Use the compact display when locations are unavailable. Verify a cast in a furnished Death House room on a phone-sized screen, including a blocked path and restoring a saved effect.

<a id="priority-2--mystic-and-mystic-expansion"></a>

#### Mystic and Mystic Expansion

[Mystic Brain Tree XX](design/production/mystic.md) · [Desktop level 1–5 results](evidence/production/mystic/v1/receipt.md) · [Execution schedule](design/production/mystic.md#execution-schedule) · Run `python3 -B tests/mystic-tree.py` to check the plan and list ready tasks.

- [ ] **4 · Mystic and Mystic Expansion.** Build the [2017 Unearthed Arcana Mystic](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf) and [Mystic Expansion](https://www.nexusmods.com/baldursgate3/articles/390) together. All twelve Orders and both sets of powers have equal priority. The first playable milestone covers **levels 1–5** for either party member.
  - [ ] **Original Orders** — Avatar, Awakened, Immortal, Nomad, Soul Knife and Wu Jen.
  - [ ] **Expansion Orders** — Ascetic, Blade, Unbound, Exorcist, Faceless and Clairvoyant.
  - [ ] **Class and powers** — Include all class and Order features, talents, disciplines and their effects available through level 5 from both sources. Implement psychic focus, psi point costs and limits, recovery, and each Order’s special mechanics.
  - [ ] **Progression through level 5** — Close #4 at playable level 5. Keep earned campaign awards separate from supported levels. After the priority list and level 5 coverage for every class, raise all classes to 12 before targeting 20.
  - [ ] **Playable checks** — Create and advance every Order through level 5 in both party roles. Verify choices, power use, resource limits, rest, save and resume on phone and desktop. Use test characters for levels beyond earned Death House milestones. Preserve existing saves and campaign awards.

#### Ask the DM

- [x] **32 · Improve the AI DM’s reasoning and answers.** Give the DM more context from the current scene, recent events and what the character has learned. Let it explain and connect those details in its own words, answer follow-up questions and offer relevant suggestions. Keep undiscovered information private and leave game-changing choices to the player.

#### Downloadable game content

- [ ] **36 · Download new spells, maps and classes without an app update.** Let the installed app download and load compatible additions as data files. Cover spells, maps, classes and other content the app already knows how to use. Reserve app updates for changes that need new code. Verify that the same installed version can load a new spell, map and class and reopen supported saves in the active generation. Keep content required by those saves available. If a download fails or needs a newer app, keep the last working content available.

<a id="high-priority"></a>

- [ ] **48 · Level up from the character portrait and simplify the character sheet.** Put Level up in the portrait menu and on the sheet when eligible. Open the full sheet directly without a second Character sheet button.

- [ ] **55 · Rework combat action selection.** List each action once without target names. Choose a mode or cost only when needed, then tap targets on the map once per strike. Allow repeat or split targets for Old One-Two without listing permutations. Avoid redundant confirmations. Check Energy Burst, Solar Flare, basic attacks and optional bonus healing.

- [ ] **56 · Restore missing interaction markers across rooms.** Reproduce the Level E Bedroom chest available in All actions but missing with the eye on. Trace object links, distance, visibility and marker placement. Automatically compare nearby visible interactive objects with tappable markers across rooms. Ensure object, marker and menu invoke the same action without exposing secrets.

- [ ] **57 · Redesign character sheet inventory and party transfers.** Coordinate with #48 on navigation. Use compact item rows, clear ownership and a Give action with recipient selection. Show recipient load once and flag relevant limits without repeating weight notices. Check the cloak of protection in a long inventory.

#### Death House playability

- [ ] **41 · Play through Death House and fix gameplay issues.** Start two fresh parties through the real Android interface and reach both distinct local endings. Check walking, camera, minimap, furnishings, conversations, companion turns, combat pacing, spells and level decisions. Record screenshots and reproducible issues. Fix progression blockers, save errors and serious usability problems. Verify uninterrupted play against closing and resuming. [Playthrough Brain Tree XX](design/production/death-house-playthrough.md)
- [ ] **42 · Play the same Death House campaign offline and sync automatically.** Keep the full online experience. Prepare supported campaigns automatically while connected. For #74 isolate the new campaign and its pending uploads from earlier generations. Start or continue in airplane mode, save, force-close, resume and finish with only Ask the DM unavailable during play. Persist gameplay changes and pending reports locally until the desktop confirms them over ZeroTier. Resume uploads automatically, handle conflicting edits without losing either version and restore online features against current state. Verify both #41 journeys and online → offline → online continuity. [Offline Brain Tree XX](design/production/death-house-offline.md)

#### Local development agents

**Paused at Joey’s request.** Keep the worker stopped until Joey asks to resume.

[V2 Brain Tree XX](design/production/local-agents-v2.md) · [Ten-job comparison](evidence/production/local-agents/v2/receipt.md) · [Supervised batches](tools/local_agents/V2.md)

- [ ] **39 · Manage local development agents.** The [direct worker and isolated Paperclip pilot](evidence/production/local-agents/v1/receipt.md) built and reused local helpers. Compare accepted work and review effort before connecting the board to eligible [handoff tasks](tools/handoffs/README.md). Preserve ownership, holds, isolated drafts and independent review. Keep routine scheduling and validation in code. Queue model calls around Evolution and prevent paid fallback. [Brain Tree XX and pilot criteria](design/production/local-agents.md#local-model-builds-its-own-tools)

<a id="priority-1--all-spells-through-7th-level"></a>

### Priority 3

#### Campaign resume loading bar

Show a loading bar on the “Checking the current decision…” screen. Use actual replay progress when the total is known and an indeterminate bar while checking the [local checkpoint](design/production/loading-checkpoints.md). Reuse the [#73 resume events](design/production/app-diagnostics.md#1--resume-campaign-first) so the bar can work independently of diagnostic recording.

#### All spells through 7th level

[Spell implementation Brain Tree XX](design/production/spells.md) · [Four-chat assignments](design/production/spells.md#four-chat-execution) · [Schedule](design/production/spells.md#schedule) · Run `python3 -B tests/spells-tree.py` to check the plan and list ready tasks.

[Animation engine Brain Tree XX](design/production/animation-engine.md) · Published in 0.52. [Visual coverage and release evidence](evidence/production/animation-engine/v1/receipt.md) distinguish playable magic from the [offline gallery](examples/magic/index.html).

- [ ] **1 · All spells through 7th level.** Implement every cantrip and every 1st–7th-level spell for the 2014 5e ruleset, including expansion spells. This priority is based on spell level and takes precedence over Mystic.
  - [ ] Inventory spells by source, spell level and eligible classes. Record missing, partial and book-only entries, including spells outside the current party’s choices.
  - [ ] Make every spell playable wherever its rules allow. Cover selection, preparation, casting costs, targeting, effects, duration, concentration and upcasting as applicable, in and out of combat.
  - [ ] Verify each spell’s effects and resource costs, including interruption and recovery for ongoing effects. Use eligible test casters without changing Death House advancement or existing saves. A catalog entry alone does not count as complete.
  - [x] **2 · Improved spell preview.** [Current House offers in 0.98](evidence/production/spells/overnight/release98.md). Before casting, show expected damage or healing and the chance of success when known. Avoid revealing hidden defenses through the estimate. The exact layout is open. [Spell plan 7.5](design/production/spells.md#75--preview-likely-outcomes-safely)
  - [x] **3 · Concentration failsafe.** If casting would break concentration, name the spell that would end. Offer Keep or Replace before spending an action or spell slot. Keeping the current spell cancels the new cast. [Spell plan 7.6](design/production/spells.md#76--confirm-concentration-replacement) · [House recovery](evidence/production/spells/overnight/preview-closure/receipt.md)

#### Map, combat and character improvements

- [ ] **59 · Render floors by depth with a soft cutaway around characters.** Use per-pixel depth testing across floors so the nearest surface wins regardless of the active floor. Fade intervening geometry on every layer between the camera and party characters with a soft, foggy edge. Keep surrounding floors opaque. Check stacked rooms and stairs while rotating, zooming and moving. Coordinate with #54.

- [ ] **58 · Track granted actions and show remaining actions.** Use one system for actions granted by abilities, spells and items, including timing, restrictions and expiry. Show remaining actions on the combat HUD and update on grant and spend. Track bonus actions and Extra Attack separately. Reproduce the Shrine Mystic grant to a level 5 Pugilist. Verify a valid extra action survives the normal attack, bonus action and Extra Attack, including across turn changes as allowed.

- [x] **44 · Optional trailing camera.** Tap once to change between Free, Follow and Sticky Follow. The default is Sticky Follow, with a smooth return to the selected adventurer on the next move. [0.145 · Brain Tree XX · 13/13](design/production/follow-camera.md)

[Death House work plan and handoffs](design/production/death-house/README.md) · Keep the current playtest inside the dungeon through at least the next reset. The remaining work can proceed without a manual playtest or a live API result.

- [x] **37 · Remove routine action confirmations.** Treat a tap on a named action as the player's decision. In the Hunting Den, tapping **Take wine glasses** should take them once without a second prompt. In **Ask the DM**, one tap on **Send** should submit the question. Opening the panel or editing a draft sends nothing. Let the player choose a suggested action once, without a second review of the same choice. Apply the same rule to equivalent object, label and menu actions. Keep the selected character, costs and eligibility checks consistent. A retry or resumed save must never duplicate the action or send. Preserve actual choices such as picking a target or deciding whether to replace concentration.
- [ ] **5 · Finish the [phone character builder](design/production/death-house/creator.md) for the current playtest.** Give both party members all legal 2014 starting choices in compact themed controls. Include race and subrace, class, background, abilities, proficiencies, languages, class features, spells, starting equipment and a final sheet with corrections.
- [ ] **7 · Record [progression and lasting consequences](design/production/death-house/progression.md).** Apply in-house level awards only where earned. Restore the same party, choices, knowledge and effects after an interruption.
- [x] **10 · Provide eight shared 3D models.** Use Rogue, Warrior, Cleric, Wizard, Ranger, Barbarian, Monk and Bard. Assign one automatically by class. Leave individual face, hair, body and outfit editing under construction. The [model table](design/production/phone-builder.md#eight-models) covers all twelve core classes.
- [x] **26 · Build a 3D dice rolling system.** Support animated rolls for individual dice and groups of dice. Let players shake the phone to roll while a roll prompt is open. Ignore shakes outside the prompt and prevent a single shake from triggering multiple rolls. Keep the animation style open for later design.

- [ ] **45 · Fix the party death screen.** Give a defeated party a clear ending screen. Distinguish a fallen adventurer from a party defeat, show the recorded outcome for each character and explain what was saved. Make it easy to review the journal, return to the campaign menu or start a new campaign without losing the old record. Keep recovery and retry rules a separate decision.

- [x] **49 · Share party exploration knowledge.** Share visited areas, map memory, discoveries and everything that either party member can currently see. Preserve individual positions, range, movement costs and action requirements.

#### Background loading and verification

- [ ] **75 · Keep loading and save checks running in the background.** [Dedicated Brain Tree XX](design/production/background75.md). Switch apps or lock the screen during loading, save verification, replay or another check. Let eligible work continue without an open game screen. On return, open the verified game or show the existing task at its true stage. Recover interruptions from the last safe point, keep local play offline, preserve pending choices and never repeat actions or replace a newer save.

### Priority 4

- [ ] **50 · Turn-based exploration.** Allow voluntary turn-based play on the exploration map outside combat and return to real time without changing the view.

[Optional rules menu · Brain Tree XX](design/production/optional-rules.md) · [Nine preferences with gameplay effects still open](design/production/optional-rules.md#rule-catalog) · [Execution schedule](design/production/optional-rules.md#execution-schedule)

- [ ] **20 · Nieb’s Critical Collection feat replacements.** Replace every base 2014 5e feat listed in [Nieb’s Critical Collection](https://dndncc.wikidot.com/feats) with the collection’s version. Where a page shows both versions, use the revision, as in [Durable](https://dndncc.wikidot.com/feat:durable) (Joey’s Balanced Durable example). Offer a single default feat at creation and advancement. Apply its prerequisites and effects consistently on the phone and desktop. Leave unlisted feats unchanged and exclude homebrew-only additions from this task. Track each match by source and test its effects. Preserve existing saves under their original rules.
- [x] **9 · Custom character portraits from the phone.** Let each player choose, replace or remove a thumbnail. Keep a local copy for that character and use a fallback when absent. [Phone checklist](design/production/phone-builder.md)
- [x] **13 · Carry weight.** Use one selector with Standard, Increased and Unlimited. Increased doubles standard capacity. Unknown weights remain labeled.
- [x] **14 · Exploration speed.** [1×, 2× and 3×](design/production/continuity56.md#0105--december-16--exploration-speed) for map navigation outside combat. Character Speed and movement allowances stay unchanged.
- [ ] **15 · Racial feat at creation.** Give each eligible character one additional racial feat of their choice from Xanathar’s Guide or another supported source. Filter by prerequisites. If none qualify, skip the prompt without granting a substitute or blocking creation.
- [ ] **16 · Quick attunement.** Attuning costs one action. Unattuning takes ten minutes of game time.
- [x] **17 · Five-foot diagonals.** Every legal diagonal step has a base distance of five feet, including consecutive diagonals. Keep route previews, movement costs and desktop validation consistent. Respect blocked corners.
- [ ] **18 · Countercharm.** Allow Bards and Paladins to spend one action to end both Frightened and Charmed within 30 feet. Decide which creatures are affected and when the action becomes available.
- [ ] **19 · Increased experience gain.** Increase XP awards by a factor still to be chosen. Keep milestone awards separate. Death House currently uses milestones.
- [x] **33 · One-action rituals outside combat.** Casting a spell as a ritual outside combat takes one action. Leave ritual eligibility and in-combat casting rules unchanged.
- [x] **34 · Buffs outside combat.** A timed buff cast outside combat takes effect immediately and lasts indefinitely until a short or long rest ends it or combat begins. This applies to both rituals and spells cast with slots. When combat starts, the buff’s full normal duration starts counting down and keeps counting down after combat ends. To regain the indefinite duration, cast it again outside combat.
  - For example, cast *Longstrider* before exploring. It stays active throughout exploration unless you rest. Its timer starts when the first fight begins and continues running afterward, even between fights.
- [ ] **21 · Xanathar’s Guide to Everything.** Start with racial feats and track eligibility and effects by source.
- [ ] **22 · Tasha’s Cauldron of Everything.** Keep optional features individually identifiable and compatible with the 2014 rules.
- [ ] **23 · Review other expansion books for gaps.** Candidates for discussion include *Fizban’s Treasury of Dragons* and *Mordenkainen Presents: Monsters of the Multiverse*.
- [ ] **25 · Adapt music and ambient sound to the scene.** Change both the score and background sounds as the party moves between locations and as events unfold. Transition into combat audio when a fight starts and return to the location’s soundscape when it ends. [Scene music plan](design/production/27.md#32--score-scene-changes)

- [x] **46 · Color enemy health bars by remaining health.** Always vary both fill length and color with the fraction of HP remaining. Go from green at full health toward red as health drops and reverse when healed. This applies regardless of #47.
- [x] **47 · Optional rule — Show enemy HP numbers.** Add a per-campaign switch under [Optional rules](design/production/optional-rules.md), off by default. Show current and maximum enemy HP beside the bar only when enabled. Keep the [combat result and its details](design/production/combat-hud.md#pending-combat-feedback) free of enemy HP totals and enemy AC.
- [ ] **72 · Reveal new text one character at a time.** First research how Pokémon games pace their text and document the reference speeds in characters per second. Use comparable timing for all newly displayed player-facing messages across campaigns, including dialogue, narration, combat rules, attack results and damage. Add a Text Speed setting with Slow, Medium and Fast under [Optional Rules](design/production/optional-rules.md). Playtest all three on a phone with dialogue and consecutive combat messages before finalizing the speeds.

<a id="low-priority"></a>

### Priority 5

- [ ] **28 · Voice NPC dialogue.** Give each NPC a consistent voice across conversations and repeat appearances.
- [ ] **11 · Travel and progression beyond Death House.** [0.155 continuation](design/production/world75.md) tested post-ending transfer only. [Exit, return and action parity remain open](design/production/architecture-audit.md). The two earlier routes remain internal. Wider [regional connections](design/production/22.md) are separate.
- [x] **24 · Best in Party Skills.** When another character can make a check, suggest the most qualified available party member and let the player choose who rolls. Respect checks tied to a particular character and keep each character’s knowledge separate.
- [ ] **27 · Voice every narrator line.** Aim for the feel of the narration in *Baldur’s Gate*. Prepare voice audio in advance for every passage the narrator reads and play it alongside the displayed text.
- [x] **29 · Import character builds from other apps.** [Initial export research](design/production/character-imports41.md) covers Pathbuilder and other builders. Collect sample exports and verify each format, ruleset, edition and available character fields. Add import support for compatible formats to [character creation](design/production/01.md), with a preview that flags missing or unsupported choices before saving a new character.
- [ ] **51 · AR mode.** Add an augmented reality mode.

## Awaiting verification

- [ ] **30 · Verify a live Ask the DM scene description.** The [desktop fix passed the Android emulator check](evidence/production/dm50-format/checks.md). Keep [W13](design/production/chatgpt-plan.md#root--verify-personal-chatgpt-plan-play) open until a deliberate question during normal play on the enrolled phone receives a grounded reply. Do not replay the failed request.

## Completed backlog items

- [x] **12 · Optional rules menu.** [Setup and in-play editing](campaign/session40.md#optional-rules) share a per-campaign selection. [Integrated check](evidence/production/optional-rules/v2/root/receipt.md) · [Brain Tree](design/production/optional-rules.md). All nine gameplay effects remain separate Priority 4 items.
- [x] **31 · Explain failed requests and possible plan usage.** [0.49 failure and recovery checks](evidence/production/typed49/checks.md) cover local blocking, submitted failures, uncertain delivery and draft recovery. The phone distinguishes ANDND’s attempt count from unknown provider usage.
- [x] **6 · Death House interior.** [House plan](design/production/death-house/house.md) · [Verified interior and safe return](evidence/production/house/reader5.md). Travel beyond the dungeon remains under item 11.
- [x] **8 · Contextual 3D minimap for Death House.** [Minimap plan](design/production/death-house/minimap.md) · [Verified discovery, navigation and return](evidence/production/death-house/world43-replay.md).

## Decisions and testing

**Hit points · existing default to preserve.** Use the [BG3 fixed progression](https://bg3.wiki/wiki/Hit_points). Start with the full class Hit Die, then add 4, 5, 6 or 7 for d6, d8, d10 or d12 respectively at each later level. Apply Constitution each level and applicable feature bonuses. No level-up roll. See [creation](game/creator-rules.js) and [advancement](game/creator-growth43.js). This is separate from spending Hit Dice during rests.

- **DM hosting** uses the [opt-in desktop adapter](campaign/dm-host.md) for action suggestions. Leave live quality and latency unmeasured until evidence is available from intentional use. Keep movement, rules, saving and standard actions available offline. Preserve a pending DM question through a disconnect.
- **One writer per play session.** Before switching between phone and chat, verify the latest saved turn and reject stale changes. Test handoff on a copy. Leave the current chat campaign paused and separate.
- **Every playable build** gets automated rules, save, UI and Android checks, then the [normal signed phone delivery](android/README.md). Reserve Joey's time for choices that need judgment, such as pacing, difficulty, roleplay and phone comfort.
- **Later systems** can reuse the campaign, maps and interface. Keep 5e costs, dice and character rules separate so Pathfinder 2e or Daggerheart can be evaluated after the first campaign works.
