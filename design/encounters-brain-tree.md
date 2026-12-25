# Stage 3 · Play the whole party

[Roadmap](../ROADMAP.md) · [0.9 playtest](../TESTING.md) · Brain Tree 6×2 · Revision 2 · ANDND 0.10

**First playable check · W16** — Start as the fighter. Recruit the wizard. At the gate, both appear on the same grid. A name, highlighted token and turn order tell you who acts. Move the fighter, attack and end the turn. When the wizard comes up, move and cast from their own list. Close the game during their turn. Come back to the same choice with the same movement and spell slots. The wolf acts in initiative order. No manual character switch is required.

**Why this comes first** — In 0.9 the companion waits off the board. The first check gives the player direct control and tests whether recruiting someone changes play. Use a survivable, seeded fight in development so all three get a turn. Never force a particular order, extend a defeated enemy's life or rig rolls in the player build. The first round is an internal milestone on a disposable save. Use an open route without interrupts and record current gaps in reactions and zero-HP handling until branches 4 and 5 pass. Full fights, recovery and upgrade checks follow before release.

**Stage acceptance** — Start and finish the existing Bell Lane quest offline with either class as hero, alone and with a recruited partner, on each of two maps. All eight combinations must give every eligible actor a way to finish a turn. Show one meaningful use of cover and one companion rescue. A blocked path, missed action, death save or unanswered reaction cannot lose the next decision. Continuous play, replay from recorded draws, process restart and compatible upgrade must agree on the next legal choice, costs and result. Preserve the quiet route, reporting, progression, updater and old saves.

**Shape and scope** — Six branches separate saved turns, player control, board and opponent behavior, actions and effects, survival and outcomes, and verification. Two levels give each branch six testable deliverables. All 36 SMART tasks and seven integrations are specified, 43 nodes with no unexpanded branches. The schedule records actual results. The window estimates and SMART text below describe the original plan. Implementation proceeded in parallel, with integration evidence recorded in dependency order.

## Design decisions in 0.10

| Player situation | Behavior | Owner |
| --- | --- | --- |
| A companion joined | Direct control of both characters in initiative order. A waiting or declined companion has no turn. Inspecting a sheet never passes control. | 2 |
| The wolf goes first | Show its turn briefly, then focus the next decision. Interrupts name the character who may respond. | 1, 2, 4 |
| The player chooses an approach | Keep the familiar gate with one wolf. Add an optional mill yard with two wolves and cover at the trail choice. Keep the detour. No separate practice hub or map selector. | 3 |
| A party member falls | Keep the other character playable. Allow stabilization or a potion, track death saves and explain how to recover. | 5 |
| A player reopens a 0.9 battle | Finish that encounter under the old solo rules, including a pending Shield choice. A later fresh fight uses the active roster. | 1, 6 |

**Boundaries** — Use the [existing human builds and level 5–6 profiles](character-rules.md), original Bell Lane content, five-foot hexes and supported 2014 5e mechanics. No new classes, unrelated modes, automated companions, exploration engine, shops, campaign import, live DM, multiplayer or other rulesets. The private chat campaign stays paused. Keep the phone screen focused on the current decision and the existing sortable, filterable spell list.

## Rules and local policies

- **Rules baseline** — Check initiative, movement, action timing, cover and recovery against [2014 combat](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat). Use [spellcasting](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting), [conditions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/appendix-a-conditions) and [equipment](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment) for concentration, status and potion actions. In 1.1 check individual content against the [class and spell references](character-rules.md). Publish deviations with examples and tests.
- **Encounter choices** — Both sides expect combat. Players choose between tied party members. Resolve mixed ties in favor of the party and tied wolves by stable ID within their shared initiative. Keep the custom one-hex wolf and flat-board flight. Treat one starting potion per character per run, the yard layout and enemy priorities as test settings. Check balance with controlled scenarios in 6.2 before adjusting them.
- **Endings** — Resolve all effects of a command before ending combat. With no conscious party member, wolves hold the route while mandatory saves continue. A character who wakes can act. If no one can recover and enemies remain, show defeat. With no enemies left, offer rescue or resolve outstanding saves before leaving. If both sides fall at once, finish the party saves first. A surviving hero can recover in safety. Advance the saved clock for natural recovery of a stable survivor in safety. A dead companion leaves the active roster and cannot rejoin or claim a reward. Permanent hero death ends this quest with an explicit restart choice. These are Bell Lane policies for 5.4, including simultaneous losses.
- **Withdrawal** — On a free player decision, explain who leaves and what persists. Retain the approach, remaining enemies and their HP on return. Allow the quiet route. Re-entering starts new initiative with the then-active party. No automatic resets of permanent resources. Ordinary rest rules still apply on the street.

## Interfaces and resources

These are references for the whole plan. Only IDs in **Needs** block work. The evidence links in the schedule identify actual results.

- **State** — [Party](../game/party.js) owns membership. [Characters](../game/characters.js) owns profiles. The v3 quest keeps party balances by ID and opponents by stable map and creature IDs across withdrawals. Each entry has a separate encounter number for rejecting stale input. Store map ID and revision, participants, positions, order, round, cursor, phases, budgets, timed effects, aim, path and any pending choice. Reconstruct visuals. Check the legacy HP and slot fields against the hero while those fields are present. Replace the single foe balance for new fights. Task 1.2 freezes field names and invariants.
- **Command** — [BellQuest](../game/bell-quest.js) accepts an intent with run, revision, encounter, request, decision owner, action and targets. The engine returns validated state, draws and display events. [BellSave](../game/bell-save.js) and [BellDisk](../android/src/io/joey/briarwick/BellDisk.java) keep both `andnd.bell.v1` generations and verify the write before playback. The 32-receipt retry cache is separate from the full synthetic replay trace. Never use a visual animation to decide an outcome.
- **Rules and UI** — Adapt [WolfRules](../game/wolf-rules.js), [WolfDuel](../game/wolf-duel.js), [grid](../game/navigation.js), [combat view](../game/combat.js), [quest UI](../game/bell-ui.js) and [party UI](../game/character-ui.js). Use actor IDs throughout. Initiative uses the Dexterity ability modifier, independent of any save bonus. A movement query takes map, origin, actor, occupancy and budget in feet. A targeting query adds action, slot, aim and origin of effect. Both return allowed choices, cost and rejection reasons. Confirm against the same revision.
- **Handoff** — Keep sources in `game/`, reusable fixtures and checks in `tests/`, and synthetic evidence in `evidence/encounters/` grouped by node ID. Store the baseline snapshot, versioned maps and rules, accepted intents, indexed dice, canonical results and next actions. Compare stable IDs and ordered events, excluding animation frames and wall time. Record commands, paths, hashes, results and any blocker in each schedule row. Never package private data or test fixtures.
- **Resources** — Start from the [build guide](../game/BUILD.md), [0.9 verification](../TESTING.md), [stage 2 record](characters-brain-tree.md), [offline suite](../tests/independent.sh) and [Android procedure](../android/README.md). The [existing Android scenario](../tests/android-characters.cjs) expects a recruited fighter to finish solo. Preserve that case for legacy saves and write a fresh party scenario. Each role below is proposed work for one implementer, with no extra staffing assumed.

## Execution schedule

Read down for execution order and use IDs to find the corresponding record. Depth 2 is a task. Depths 1 and 0 are integrations. Windows include verification and finish before the next window starts. W16 is the first playable check, W22 adds the yard, W29 checks full action handling, W35 closes the quest and W42 verifies the candidate. W43 owns the finished release.

**Provisional estimates** — For one implementer working serially, active effort is **170–324 hours** including **24–46 hours** for integration. The first playable round accounts for **62–116 hours** of the total. At six active hours per working day, allow roughly 29–54 working days for the stage before external delays. No deadline or budget was supplied. All ranges have low confidence. Re-estimate after the import test and first party round.

**Elapsed time** — Each window starts once its inputs pass and the implementer is free. Aim to finish in the stated active hours. Assume no external wait for local tasks. Track any unavailable source, archive, emulator, signing or paired-phone access separately. Calendar time also depends on working days and access delays. While blocked, advance eligible independent work and update the order before resuming. No player feedback is required to run automated checks.

| ID | Parent | Depth | Outcome | Needs | Window | Active hours | Status | Evidence or blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Set the 2014 encounter rules and exceptions | — | W1 | 3–6 | complete | [Rule decisions](encounter-rules.md) |
| 3.1 | 3 | 2 | Describe the gate as a reusable map | — | W2 | 3–5 | complete | [Gate and yard geometry](../evidence/encounters/map.log) |
| 1.2 | 1 | 2 | Separate participants from roster membership | 1.1 3.1 | W3 | 4–8 | complete | [Roster and save validation](../evidence/encounters/quest.log) |
| 1.3 | 1 | 2 | Commit one decision with its dice | 1.2 | W4 | 5–9 | complete | [Retry and fault tests](../evidence/encounters/quest.log) |
| 1.4 | 1 | 2 | Roll and display a stable initiative order | 1.3 | W5 | 3–6 | complete | [Initiative and ties](../evidence/encounters/rules.log) |
| 1.5 | 1 | 2 | Advance turns and suspend for choices | 1.4 | W6 | 5–9 | complete | [Turn order and interrupts](../evidence/encounters/rules.log) |
| 1.6 | 1 | 2 | Carry old decisions across the upgrade | 1.2 1.3 1.4 3.1 | W7 | 5–10 | complete | [14 archived 0.9 decisions](../evidence/encounters/quest.log) |
| 1 | root | 1 | A saved encounter with initiative | 1.1 1.2 1.3 1.4 1.5 1.6 | W8 | 3–6 | complete | [Upgrade and resumed turns](../evidence/encounters/android.log) |
| 5.1 | 5 | 2 | Apply damage and healing by recipient | 1 | W9 | 3–6 | complete | [Wounds and recovery](../evidence/encounters/quest.log) |
| 2.1 | 2 | 2 | Bring the joined companion through the gate | 1 3.1 | W10 | 3–6 | complete | [Solo, joined and waiting](../evidence/encounters/quest.log) |
| 2.2 | 2 | 2 | Show whose decision is on screen | 2.1 | W11 | 4–8 | complete | [Gate on Android](../evidence/encounters/android-party-gate.png) |
| 2.3 | 2 | 2 | Move either character on the original grid | 2.1 2.2 | W12 | 4–7 | complete | [Touch movement](../evidence/encounters/checks.log) |
| 2.4 | 2 | 2 | Give each class its own controls and costs | 2.2 5.1 | W13 | 5–9 | complete | [Wizard target](../evidence/encounters/android-ally-target.png) |
| 2.5 | 2 | 2 | Let the wolf take its own turn | 2.3 2.4 | W14 | 4–7 | complete | [Wolf and ally reaction](../evidence/encounters/android-ally-shield.png) |
| 2.6 | 2 | 2 | Resume the companion's unfinished turn | 2.3 2.4 2.5 | W15 | 4–7 | complete | [Restart comparisons](../evidence/encounters/android.log) |
| 2 | root | 1 | First playable party round at the gate | 2.1 2.2 2.3 2.4 2.5 2.6 1 3.1 5.1 | W16 | 4–7 | complete | [Touch rounds and report](../evidence/encounters/checks.log) |
| 3.2 | 3 | 2 | Price paths around terrain and occupants | 2.3 3.1 1.1 | W17 | 4–8 | complete | [2,672 ordered pairs](../evidence/encounters/map.log) |
| 3.3 | 3 | 2 | Calculate what each actor can see | 3.1 1.1 | W18 | 4–7 | complete | [Visibility and memory](../evidence/encounters/map.log) |
| 3.4 | 3 | 2 | Apply cover from the correct direction | 3.3 1.1 | W19 | 3–6 | complete | [Cover cases](../evidence/encounters/map.log) |
| 3.5 | 3 | 2 | Add the mill yard as a second approach | 3.2 3.3 3.4 2 | W20 | 4–8 | complete | [Yard on Android](../evidence/encounters/android-party-yard.png) |
| 3.6 | 3 | 2 | Coordinate two automated opponents | 3.5 2.5 | W21 | 5–9 | complete | [Coordinated movement](../evidence/encounters/map.log) |
| 3 | root | 1 | Two maps with terrain and enemy turns | 3.1 3.2 3.3 3.4 3.5 3.6 2 | W22 | 3–6 | complete | [Two-map matrix](../evidence/encounters/rules.log) |
| 4.1 | 4 | 2 | Enforce action and class budgets | 2 3.2 | W23 | 4–8 | complete | [Fighter and wizard budgets](../evidence/encounters/rules.log) |
| 4.2 | 4 | 2 | Preview and confirm legal targets | 4.1 3 | W24 | 4–8 | complete | [Area preview](../evidence/encounters/tactics-blast.png) |
| 4.4 | 4 | 2 | Pause and resume reactions in order | 4.1 3 1.5 | W25 | 6–11 | complete | [Opportunity then Shield](../evidence/encounters/rules.log) |
| 4.5 | 4 | 2 | Track conditions and concentration by source | 4.4 3.3 | W26 | 5–9 | complete | [Prone and concentration](../evidence/encounters/rules.log) |
| 4.3 | 4 | 2 | Resolve the supported spell catalogue | 4.2 4.5 | W27 | 6–11 | complete | [Spell cases](../evidence/encounters/rules.log) |
| 4.6 | 4 | 2 | Spend one owned healing potion | 4.2 5.1 | W28 | 3–6 | complete | [Owned consumable](../evidence/encounters/quest.log) |
| 4 | root | 1 | Legal actions, effects and interruptions | 4.1 4.2 4.3 4.4 4.5 4.6 3 5.1 | W29 | 4–8 | complete | [Action and recovery cases](../evidence/encounters/rules.log) |
| 5.2 | 5 | 2 | Run death saves and remove fallen enemies | 5.1 4.5 | W30 | 4–8 | complete | [Death saves and defeat](../evidence/encounters/rules.log) |
| 5.3 | 5 | 2 | Rescue a fallen party member | 5.2 4.6 | W31 | 3–6 | complete | [Potion rescue](../evidence/encounters/android-rescue.png) |
| 5.4 | 5 | 2 | Resolve victory, defeat and withdrawal | 5.2 5.3 3.6 4 | W32 | 5–9 | complete | [Outcomes](../evidence/encounters/quest.log) |
| 5.5 | 5 | 2 | Carry consequences into rest and re-entry | 5.4 | W33 | 4–8 | complete | [Persistence and re-entry](../evidence/encounters/quest.log) |
| 5.6 | 5 | 2 | Report the party outcome once | 5.5 | W34 | 3–6 | complete | [Report and claims](../evidence/encounters/quest.log) |
| 5 | root | 1 | Survival and quest consequences | 5.1 5.2 5.3 5.4 5.5 5.6 4 | W35 | 4–7 | complete | [End-to-end verification](../evidence/encounters/checks.log) |
| 6.1 | 6 | 2 | Replay recorded choices and rolls | 1 2 | W36 | 4–7 | complete | [Recorded inputs and dice](../evidence/encounters/routes.json) |
| 6.2 | 6 | 2 | Exercise every roster on both maps | 3 4 5 6.1 | W37 | 4–8 | complete | [Replay matrix](../evidence/encounters/rules.log) |
| 6.3 | 6 | 2 | Check touch controls on small screens | 3 4 5 | W38 | 4–8 | complete | [Mobile playthroughs](../evidence/encounters/checks.log) |
| 6.4 | 6 | 2 | Prove save recovery under faults | 1.6 5 6.1 | W39 | 4–8 | complete | [Archived states and faults](../evidence/encounters/quest.log) |
| 6.5 | 6 | 2 | Freeze one offline Android candidate | 6.2 6.3 6.4 | W40 | 3–6 | complete | [Offline build and regression](../evidence/encounters/checks.log) |
| 6.6 | 6 | 2 | Verify process stops and an Android upgrade | 6.5 | W41 | 5–10 | complete | [Upgrade and process death](../evidence/encounters/android.log) |
| 6 | root | 1 | Verified offline candidate and upgrade | 6.1 6.2 6.3 6.4 6.5 6.6 5 | W42 | 3–6 | complete | [Candidate verification](../evidence/encounters/android.log) |
| root | — | 0 | Stage 3 encounter release for Bell Lane | 1 2 3 4 5 6 | W43 | 3–6 | complete | [Delivery submitted](../evidence/encounters/delivery.log) · [Hashes](../ANDND-0.10-SHA256.txt) |

## 1 · A saved encounter with initiative

**Integration** — Proposed engine integrator in W8 after all inputs pass. Allow 3–6 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4, 1.5, 1.6.

Combine the schema, importer, command writer and scheduler in a headless encounter. Run a new group entry, a player tie, an interrupt and a legacy solo continuation through the same storage boundary. Supply the verified entry and step API to board work.

**Acceptance** — Pass when each decision has one legal owner, fresh initiative is drawn once, the old fight gains no new combatant and repeating a committed command changes nothing. Archive normalized snapshots, receipts and the rule coverage table.

### 1.1 · Set the 2014 encounter rules and exceptions

- **Specific** — Publish `design/encounter-rules.md` for implementers and testers. Map the two classes, all 13 catalogue entries, wolf profile, turns, movement, targeting, conditions and recovery to supported, adapted or unavailable behavior.
- **Measurable** — Compare the catalogue and current controls with the table. Require zero unclassified entries and a citation or local decision plus a worked expectation per mechanic. Record discrepancies including missing triggers, friendly effects, flat flight and subclass omissions.
- **Achievable** — Proposed rules editor using the linked 2014 chapters, character examples, WolfRules and SpellData. Provisional edge cases go into a worked example or an explicit exclusion before the rules are frozen. No prerequisites.
- **Relevant** — The turn engine needs a single interpretation of the 2014 rules before anyone writes expected outcomes.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours through verification.
- **Execution** — Inventory current exceptions, check sources, work through a tied turn, an interrupt and a rescue by hand, then freeze expected inputs and results.

### 1.2 · Separate participants from roster membership

- **Specific** — Specify and validate the next save schema for the quest writer. Give each participant a stable ID, controller, side, profile reference, position, life state and resources. Keep party records authoritative and opponents distinct from permanent members.
- **Measurable** — Round-trip solo, joined and waiting saves with both hero classes and two distinct enemies. Reject duplicate or dangling IDs, invalid occupancy, forged profiles and mismatched balances. Record field comparisons and rejection reasons.
- **Achievable** — Proposed save developer using Party, Characters, BellSave and synthetic v2 saves. Requires 1.1, 3.1.
- **Relevant** — The encounter needs to know who is present and who owns a cost, even when two creatures share a name.
- **Time-bound** — W3, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Extract the v2 assumptions, write valid and deliberately broken fixtures, update party and quest validation together and compare restored projections with the canonical actors.

### 1.3 · Commit one decision with its dice

- **Specific** — Give all controllers one command path. Check run, revision, encounter, actor and intent before drawing. Commit the result, pending work, updated seed and receipt atomically. Expose a pre-entry snapshot and ordered intents and draws to a separate test recorder.
- **Measurable** — Retry identical requests, reuse an ID with a changed payload, send stale turns and refuse a write. Require one effect per accepted decision, no changed live state on failure and a complete test trace past 32 receipts. Capture both generations, returned state and draw indices.
- **Achievable** — Proposed engine developer using BellQuest.step, BellSave, the seeded roller and fake storage. Requires 1.2.
- **Relevant** — Turn order and replay depend on preserving each choice once, including automatic enemy steps.
- **Time-bound** — W4, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Move random draws inside the validating transition, distinguish duplicate from stale input, verify persistence before publishing and inject faults before and after readback.

### 1.4 · Roll and display a stable initiative order

- **Specific** — Produce the ordered participant IDs and readable roll breakdown for the turn strip. Use Dexterity checks per party member and one initiative roll per identical wolf group. Store the player's order for tied party members and a deterministic mixed tie rule.
- **Measurable** — Force ally first, wolf first, all tied and two wolves tied. Check the cloak changes no initiative modifier, both wolves have separate entries and reload draws nothing extra. Record the tie decision, roll count and repeated round order.
- **Achievable** — Proposed rules developer using actor profiles, seeded entry commands and the initiative examples. Requires 1.3.
- **Relevant** — An ally must be able to act before the hero and keep that place through a restart.
- **Time-bound** — W5, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Replace the unchanged-seed entry assumption for new fights, calculate totals from profile modifiers, pause for a party tie, resolve remaining ties by the documented policy and persist order.

### 1.5 · Advance turns and suspend for choices

- **Specific** — Implement a turn cursor with start, action, interruption, end and settlement phases. Keep the turn owner separate from a responding actor. Reset only due budgets and expose start and end events for effects, zero HP and enemy actions.
- **Measurable** — Step through two rounds with a skipped actor, an interrupted move, a declined prompt and a repeated End Turn. Require one start and end per eligible turn, no stolen action and exactly one round increment per wrap. Save the phase trace and budgets.
- **Achievable** — Proposed engine developer using the initiative list, seeded commands and synthetic pending decisions. Requires 1.4.
- **Relevant** — The same scheduler must progress normally and resume interrupted actions on the correct actor.
- **Time-bound** — W6, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Define legal transitions, freeze a continuation before input, reject unrelated commands while paused, then exercise empty and terminal queues with a bounded step test.

### 1.6 · Carry old decisions across the upgrade

- **Specific** — Keep v1 and v2 readers. Convert safe states in memory, preserve an ongoing old duel or detour under its recorded rules until settlement and write the new format only on a successful transition. Map an older withdrawal to the gate with its wounded wolf. Hand the importer and representative fixtures to upgrade tests.
- **Measurable** — Load old street, waiting, joined, unfinished attack, aimed spell, both Shield prompts, detour and result saves. Check withdrawal before and after acknowledgment. Require unchanged storage on read, the same pending choice and roll, no added ally or initiative draw mid-fight and the same wounded wolf on fresh re-entry. Archive original and converted snapshots.
- **Achievable** — Proposed migration developer using BellSave, Party.attach, WolfDuel.restore and the archived fixture recipes. Provisional archive access is checked against local hashes before relying on a fixture. Requires 1.2, 1.3, 1.4, 3.1.
- **Relevant** — The new engine must preserve the decision a player actually left on the screen.
- **Time-bound** — W7, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Pin verified source saves, isolate the legacy continuation, update the unsupported-version fixture beyond the new schema and compare each resumed outcome against the old run.

## 2 · First playable party round at the gate

**Integration** — Proposed playtest integrator in W16 after all inputs pass. Allow 4–7 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 1, 3.1, 5.1.

Connect invitation, board, class controls, wolf behavior and persistence in the existing offline quest. Play a seeded round as a fighter with a recruited wizard. Move and act as both, split fighter movement around an attack, cast with the wizard, pause mid-turn, let the wolf respond and reach the next round. Reverse the classes and repeat solo.

**Acceptance** — Pass when both characters are directly controllable on their own turns, the visible owner always matches the saved decision, only the wizard loses a slot and solo play has no companion turn. Record touch video or screenshots, actor deltas and the continuous versus resumed trace.

### 2.1 · Bring the joined companion through the gate

- **Specific** — Build the gate roster from membership at entry, assign unique starting hexes and tell the player which characters they will control. Preserve the bypass and explain the waiting rule in legacy fights only.
- **Measurable** — Enter as each class with the invitation open, declined, joined and waiting, then rejoin before a fresh entry. Require exactly the advertised player tokens and no state change for an absent actor. Capture the invitation, entry text and participant list.
- **Achievable** — Proposed quest developer using Party.members, the gate map, Character UI and Bell UI. Requires 1, 3.1.
- **Relevant** — Recruitment must have a visible effect as soon as the fight starts.
- **Time-bound** — W10, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Wire the new modules into `game/build.cjs` and rebuild the offline quest in a disposable directory for each early check. Replace solo-only copy for fresh fights, freeze the enrolled IDs, reject mid-fight roster changes and update the solo assertion in the party tests to cover both formats.

### 2.2 · Show whose decision is on screen

- **Specific** — Render a named token per participant, a compact turn order and a text label with the active name, class, HP and remaining actions. Highlight the matching hex and focus the controls on the decision owner. For a party tie, ask who goes first. Keep inspection separate.
- **Measurable** — Use touch tests for ally-first and enemy-first openings and two characters with matching names. Reopen an all-tied prompt and choose each character first in separate runs. Require the chosen order without another roll. Inspect the other sheet and return. Require unchanged actor, phase and resources, distinguishable markers without color and no enemy input. Capture labeled screens and actor IDs.
- **Achievable** — Proposed interface developer using the saved cursor, Combat, main renderer and the existing read-only sheet. Requires 2.1.
- **Relevant** — A player should immediately recognize the companion's turn without hunting for a portrait switch.
- **Time-bound** — W11, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Replace fixed hero and wolf presentation with ID-based views, bind controls to the cursor, show reaction ownership separately and verify inspection and rotation leave the decision intact.

### 2.3 · Move either character on the original grid

- **Specific** — Give the active player token a cancellable route and confirmation on the original open board. Save the selected path, remaining movement and actual occupant by ID. Provide a simple distance function that accepts terrain costs in branch 3.
- **Measurable** — Walk each character independently and resume from a fixture with an action spent and movement remaining. Reject an occupied endpoint and an inactive actor's stale route. Require only the mover to change hex and spend the shown distance. Record before, preview, cancel and commit states.
- **Achievable** — Proposed board developer using the gate cells, route preview and active movement budget. Requires 2.1, 2.2.
- **Relevant** — Separate positions and movement are the first proof that the second token is playable.
- **Time-bound** — W12, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Bind hit testing to participant IDs, price a clear route, confirm once, release the previous tile and compare both actors after undoing a preview and ending a turn.

### 2.4 · Give each class its own controls and costs

- **Specific** — Connect the fighter's Attack and Extra Attack and the wizard's prepared single-target casting to the active character. Keep End Turn available at a free decision. Use the existing slide-up list with level, recent and frequency sorts and level and action-cost filters.
- **Measurable** — Play both class assignments. Use both fighter attacks. Cast a cantrip and one leveled spell on separate wizard turns. Require one wizard slot spent, no cross-charge, independent action counters, working sorts and filters and no cost for cancelled or stale input. Capture the controls and resource deltas.
- **Achievable** — Proposed combat developer using Characters.profile, the current class actions, spell drawer and actor resource writer. Requires 2.2, 5.1.
- **Relevant** — The wizard must make a real contribution even when the main character has no spell slots.
- **Time-bound** — W13, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Select actions from the current profile, separate preference history from balances, revalidate the selected target and slot on confirm, then compare drawer, log and both sheets.

### 2.5 · Let the wolf take its own turn

- **Specific** — Adapt the existing pursuit and bite to one automated wolf with either party member as a legal target. Submit its movement and action through the same command path, log the selected target and return control through the cursor.
- **Measurable** — Force a wolf-first turn, one target nearer than the other, a miss, a hit and no path. Require a legal move or pass, damage only to the selected target and one advance without player assistance. Save the intent log and next owner.
- **Achievable** — Proposed encounter developer using WolfRules, the scheduler, open gate paths and actor profiles. Requires 2.3, 2.4.
- **Relevant** — The first team encounter needs an opponent that responds to both characters and gives play back.
- **Time-bound** — W14, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Choose a reachable target with a fixed tie rule, generate a bounded move and action, commit before animation and test a restart between decisions.

### 2.6 · Resume the companion's unfinished turn

- **Specific** — Reconnect saved party decisions to the grid, drawer, target preview and End Turn handler. Prepare a repeatable gate sequence with both player turns and an intervening wolf response for the first playable check.
- **Measurable** — Close after a move, midway through Extra Attack, at the companion's spell preview, just after casting and during enemy playback. Require the continuous and reloaded traces to agree on owner, target, budgets, slots, next choices and draws. Archive paired traces and screenshots.
- **Achievable** — Proposed interface tester using offline browser fixtures, BellSave readback and scripted taps. Requires 2.3, 2.4, 2.5.
- **Relevant** — A lost or duplicated turn would make the companion unreliable even if the controls are correct.
- **Time-bound** — W15, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Choose survivable deterministic rolls, drive an uninterrupted reference, restart at each checkpoint and finish the same inputs. Include one refused write and a retry.

## 3 · Two maps with terrain and enemy turns

**Integration** — Proposed board integrator in W22 after all inputs pass. Allow 3–6 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 2.

Combine map loading, weighted movement, visibility, cover and opponents. Drive a solo and a joined round on the gate and yard. Reopen between the two wolves' actions and make one target unavailable.

**Acceptance** — Pass when map identity and legal routes survive reload, blocked paths and cover change the indicated choices and each surviving opponent acts or passes exactly once. Capture board overlays, intent logs and next actors for the action tests.

### 3.1 · Describe the gate as a reusable map

- **Specific** — Extract the current fight into a versioned map definition with axial hexes, five-foot scale, party and enemy starts, exits and independent movement, sight and cover tags. Give the renderer and rules a shared lookup. Leave the detour data separate.
- **Measurable** — Compare the gate's valid cells and original solo positions with the current build. Require unique legal party starts and rejection of missing exits, duplicate cells, unsupported revisions and out-of-bounds spawns. Record the map and validation results.
- **Achievable** — Proposed map developer using navigation.js, the existing gate renderer and bypass fixtures. No prerequisites.
- **Relevant** — The second location needs a shared map format and the first playable test needs a reliable gate.
- **Time-bound** — W2, at implementation start. Allow 3–5 active hours through verification.
- **Execution** — Snapshot the original grid, separate bypass defaults, define coordinate conversion and terrain defaults and round-trip every selectable cell through screen picking.

### 3.2 · Price paths around terrain and occupants

- **Specific** — Replace equal-hop paths for combat with deterministic routes priced in feet. Account for rough ground, walls, occupied starts, passage through allies, enemy blocking and legal stopping spaces. Return the path, cost and reason for rejection to players and enemies.
- **Measurable** — Enumerate small layouts with a cheaper long path, a trapped actor, ally transit, an occupied endpoint and a boundary at exactly the remaining budget. Require optimal legal cost and preview equal to committed distance. Save route overlays and expected costs.
- **Achievable** — Proposed navigation developer using the shared map, saved actor speeds and a reference path enumerator. Requires 2.3, 3.1, 1.1.
- **Relevant** — Terrain only changes decisions when the preview, movement charge and enemy solver agree.
- **Time-bound** — W17, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Separate the moving actor from blockers, implement weighted reachability with stable ties, validate every step on commit and compare against independent enumeration.

### 3.3 · Calculate what each actor can see

- **Specific** — Provide observer-specific sight and clear-path queries. Distinguish an opaque barrier, a transparent obstruction and a creature unseen by an effect. Store only permitted last-known information for opponents. Expose visible cells and reasons to targeting and rendering.
- **Measurable** — Use a straight line, corner, blocked corridor, invisible target and two observers on opposite sides. Require the expected per-observer result, no hidden live marker or target hint and identical results after reload. Capture masks and rejected target reasons.
- **Achievable** — Proposed rules developer using axial coordinates, the map tags and hand-drawn sight cases. Requires 3.1, 1.1.
- **Relevant** — A player and an enemy need the same sight rules without sharing knowledge of hidden positions.
- **Time-bound** — W18, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Document the corner convention, separate sight from physical obstruction, supply effect flags to each query and check the display against independent diagrams.

### 3.4 · Apply cover from the correct direction

- **Specific** — Return a cover grade and explanation from the relevant origin to each target. Account for intervening creatures, partial barriers and full obstruction. Pass the applicable modifier to defense, Dexterity saves and previews.
- **Measurable** — Place the same actor in the open, behind each cover grade, behind two barriers and on the reverse angle. Require the strongest applicable grade only, correct threshold results and rejection of blocked direct targeting. Record rolls, displayed grades and calculations.
- **Achievable** — Proposed rules developer using the sight queries, combat references and worked attack and save examples. Requires 3.3, 1.1.
- **Relevant** — Cover must change the legal choice or result exactly where the board says it will.
- **Time-bound** — W19, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Annotate barrier edges, choose the origin by effect, apply the modifier once and compare hand-calculated boundary cases to preview and resolution.

### 3.5 · Add the mill yard as a second approach

- **Specific** — Create an original yard with two wolves, a low barrier, an opaque corner and a rough shortcut. Offer it on the existing trail choice with a clear opponent count. Keep the one-wolf gate and quiet detour immediately available on fresh runs.
- **Measurable** — Start solo and joined on both maps. Require distinct spawns, a reachable opponent and exit, a route around a blockage, a useful change of cover and no new launcher. Capture the two boards, routes and saved map keys.
- **Achievable** — Proposed level designer using the map contract, Bell Lane choice screen and local rendering assets. Provisional layout size is settled by the reachability and small-screen tests. Requires 3.2, 3.3, 3.4, 2.
- **Relevant** — A second connected location tests whether geography actually changes movement and target selection.
- **Time-bound** — W20, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Sketch competing paths, build the yard in data, connect it to the same quest entry and check elapsed movement, sight and tap targets on a narrow screen.

### 3.6 · Coordinate two automated opponents

- **Specific** — Extend the gate policy to a group. Resolve each surviving wolf once, re-evaluate after movement and interruptions, choose a reachable perceived target by cost then stable ID and investigate a last-known position or pass if none is visible.
- **Measurable** — Simulate contested destinations, a newly hidden target, one fallen wolf, both paths closed and an enemy-first round. Require no overlaps, secret tracking, repeated actions or stalls. Each automated step must consume a finite budget, yield an interrupt or advance. Save the intent and occupancy traces.
- **Achievable** — Proposed encounter developer using legal queries, the shared initiative group, action interface and recorded wolf decisions. Requires 3.5, 2.5.
- **Relevant** — Multiple opponents must act independently without trapping the player in an enemy turn.
- **Time-bound** — W21, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Plan from the acting wolf's knowledge, recheck occupancy before each step, apply the documented group traits, bound retries and test that each branch yields control.

## 4 · Legal actions, effects and interruptions

**Integration** — Proposed rules integrator in W29 after all inputs pass. Allow 4–8 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 3, 5.1.

Exercise the complete action menu on the yard. Chain a divided spell, a threatened move, a saved reaction, a concentration check and an item use across several turns. Compare the displayed choices to the worked rules and mark the actual supported limits.

**Acceptance** — Pass when targets, costs, cancellations, effect expiry and returning control match the rules table, with no extra roll after resuming. Archive the coverage report, saved interruption and item ledger.

### 4.1 · Enforce action and class budgets

- **Specific** — Complete the per-actor action list with Dash, Disengage, Dodge, Extra Attack, Action Surge, Second Wind, movement and casting restrictions. Supply a cost and an unavailable reason for each choice. Expose the same checks to menus and commands.
- **Measurable** — Run attack–move–attack, a second action, a bonus heal, a spent-use retry and both orders of bonus casting with a cantrip or leveled spell. Require the exact permitted combinations and no changes on rejection. Record budgets and menu reasons after each step.
- **Achievable** — Proposed rules developer using the fighter and wizard profiles, the rules table and stage 2 class tests. Requires 2, 3.2.
- **Relevant** — The controls must respect the active character's own action economy even on an unusually long turn.
- **Time-bound** — W23, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Port remaining class actions, compute availability without mutation, check costs again on confirm and compare both class roles with their worked examples.

### 4.2 · Preview and confirm legal targets

- **Specific** — Return legal actor, self, ally, cell and area choices with reasons from one query. Show named targets, affected hexes and costs before confirmation. Require an explicit warning when an ally is at risk and support cancel or retarget.
- **Measurable** — Tap in range, just beyond, through a wall and on an ally in the area. Change the revision during a preview. Require the same eligible set at resolution or a fresh preview with no roll or cost. Capture overlays, selected IDs and refusal traces.
- **Achievable** — Proposed interface developer using the drawer, actor IDs, range templates, sight and cover results. Requires 4.1, 3.
- **Relevant** — A player commanding both characters needs to see exactly whom a choice could affect.
- **Time-bound** — W24, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Bind picks to action and actor IDs, distinguish a point from a creature, preview affected participants, restore valid selections and invalidate stale ones.

### 4.3 · Resolve the supported spell catalogue

- **Specific** — Resolve prepared spells for multiple actors. Include split darts and rays, area saves, self and ally effects, concentration, teleport destinations and slot scaling where supported. Route Shield to the interrupt handler. Explain spells without a valid trigger.
- **Measurable** — Run a case per catalogue entry including two targets, a protected ally, an exposed caster, an invalid landing and a missing trigger. Require agreement with worked recipients, effect order, damage, slots and restrictions. Record per-target results and all exceptions.
- **Achievable** — Proposed spell developer using SpellData, the supported-rule table, scripted draws and target previews. Requires 4.2, 4.5.
- **Relevant** — The wizard's choices must work when more than one creature shares the board.
- **Time-bound** — W27, after prerequisites clear. Allow 6–11 active hours through verification.
- **Execution** — Replace fixed wolf descriptions and effects with target lists, apply each spell's timing and permitted protections, spend once per cast and compare against the catalogue cases.

### 4.4 · Pause and resume reactions in order

- **Specific** — Build a deterministic queue for eligible opportunity reactions and Shield, including a response nested inside a move. Store the trigger, reactor, rolled result, remaining path, suspended actor and return phase. Let a player accept or pass for the correct character.
- **Measurable** — Cross two threatened edges, disengage, teleport, accept or decline Shield and reload inside a response. Require legal triggers only, no duplicate roll, at most one spend per available reaction and return to the interrupted actor unless incapacitated. Archive the queue and dice before and after reload.
- **Achievable** — Proposed engine developer using the saved continuation, movement edges, WolfDuel reaction fixtures and 2014 timing cases. Requires 4.1, 3, 1.5.
- **Relevant** — Interruptions must never silently consume a companion's turn or replay a resolved hit.
- **Time-bound** — W25, after prerequisites clear. Allow 6–11 active hours through verification.
- **Execution** — Detect a trigger before committing the affected step, lock unrelated controls, recheck eligibility after each response and resume or discard the remaining route from the saved state.

### 4.5 · Track conditions and concentration by source

- **Specific** — Attach source, recipient, start, expiry and ending reason to ongoing effects. Handle prone and standing, slowed movement, Dodge, Shield, invisibility and the supported flight abstraction. Keep concentration on its caster and expose timed status labels.
- **Measurable** — Test two damage sources, failed and passed concentration, replacement, incapacitation, a prone actor short of movement and the start of another actor's turn. Require the correct checks, restrictions and expiry with no orphaned effects. Save event order and status views.
- **Achievable** — Proposed rules developer using the effect events, sight flags, movement query and concentration examples. Requires 4.4, 3.3.
- **Relevant** — Ongoing effects must follow the right character beyond the turn that created them.
- **Time-bound** — W26, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Implement typed lifecycle events, recalculate derived speed and sight, remove expired effects once and verify restoration mid-effect using synthetic cast and damage events.

### 4.6 · Spend one owned healing potion

- **Specific** — Give each participating character a proposed single starting potion per run, tracked outside replaceable equipment. Offer self-use or administration to an adjacent living ally through Items. Charge the user's action and stock and send healing to the recipient.
- **Measurable** — Use on self, on a wounded ally and at full health under the documented policy. Reject an out-of-range target, empty stock and stale confirmation. Require a single charge, capped healing and no refill on changing kit, resting or reloading. Record counts and HP deltas.
- **Achievable** — Proposed inventory developer using the actor save, item action rules and existing kit and rest tests. Requires 4.2, 5.1.
- **Relevant** — An item gives a fighter a way to help their companion without adding a shop or inventory screen.
- **Time-bound** — W28, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Create an idempotent allocation for new and migrated runs, bind stock to owner ID, preview the recipient and commit consumption with the healing event.

## 5 · Survival and quest consequences

**Integration** — Proposed quest integrator in W35 after all inputs pass. Allow 4–7 active hours including verification. Requires 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 4.

Join the life-state events, rescue actions, settlement, rest and report. Play through a rescued hero, permanent loss, group withdrawal and return, and a peaceful detour. Reopen before the final report and each claim.

**Acceptance** — Pass when every route reaches a legal continuation or an explained ending, outstanding saves resolve and HP, stock, enemies, reports and claims agree across restarts. Record outcome snapshots, journal changes and surviving roster IDs.

### 5.1 · Apply damage and healing by recipient

- **Specific** — Create one HP transition for damage and healing with source and recipient IDs, before and after values, excess damage and an explicit zero event. Relax the positive-HP and immediate-defeat assumptions only for valid new combat states.
- **Measurable** — Reduce either character to zero while the other remains up, heal across maximum and drop one of two wolves. Require valid round-trips, correct overflow, no negative balance and no premature quest result. Record state diffs and rejected impossible states.
- **Achievable** — Proposed rules developer using actor profiles, party validation and deterministic event fixtures. Requires 1.
- **Relevant** — A hero falling must leave the companion available to help and the save readable.
- **Time-bound** — W9, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Replace hero-only HP writes and validation together, emit ordered damage and healing events and compare sheet projections to the saved actors after each transition.

### 5.2 · Run death saves and remove fallen enemies

- **Specific** — Model unconscious, stable and dead states for party members. Process the appropriate start-of-turn save, damage at zero, instant death and return to positive HP. Remove defeated wolves from future actions while retaining their IDs for replay.
- **Measurable** — Force threshold rolls, natural 1 and 20, three successes, three failures, critical damage at zero and massive damage. Require correct counters, skipped actions, concentration loss and reset only on the right transitions. Capture life states and the next eligible decision.
- **Achievable** — Proposed rules developer using the turn cursor, zero events, condition hooks and hand-worked death saves. Requires 5.1, 4.5.
- **Relevant** — Zero HP is a decision point for the rest of the party and must never stall initiative.
- **Time-bound** — W30, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Hook the damage and turn events, persist counters and condition changes, cancel invalid pending actions and verify no extra save after a reload.

### 5.3 · Rescue a fallen party member

- **Specific** — Offer adjacent stabilization and potion use with the recipient named, current death saves visible and the expected outcome explained. Restore a healed character on their proper initiative, including any remaining prone condition.
- **Measurable** — Put the hero down first, then reverse roles. Force a failed check, success, a potion rescue and an attempt on a dead target. Require stable at zero versus conscious above zero, exact action costs and no extra turn. Save the rescue log and subsequent cursor.
- **Achievable** — Proposed combat developer using the item action, character skill totals, life states and party fixtures. Requires 5.2, 4.6.
- **Relevant** — A companion can save a fight that the solo character would have lost.
- **Time-bound** — W31, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Validate touch range and recipient, resolve the check or dose through the shared writer, update the status label and reload before the rescued actor's next turn.

### 5.4 · Resolve victory, defeat and withdrawal

- **Specific** — Resolve one encounter result after all consequences of a command. Keep rescue and mandatory saves possible, even after the last wolf drops. Allow a confirmed group withdrawal only from a free player decision when everyone leaving can move. Record surviving enemies and the chosen map.
- **Measurable** — Exercise a last foe, simultaneous drops, a downed hero with ally up, an all-down party, blocked retreat during a prompt and a legal exit. Require a finite next step or one result, no abandoned prompt and no premature reward. Capture the result table and journal counts.
- **Achievable** — Proposed quest developer using the surviving participant list, pending queue and BellQuest.settle. Requires 5.2, 5.3, 3.6, 4.
- **Relevant** — The party needs a fair way out even when the original hero cannot act.
- **Time-bound** — W32, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Apply the documented end policy, provide an explicit next decision for remaining saves or rescue, fold all enemy states into the outcome and reject duplicate settlement.

### 5.5 · Carry consequences into rest and re-entry

- **Specific** — Persist living and fallen members, spent uses, stock and surviving foes across the street boundary. Implement safe recovery for a stable survivor, ordinary rests for eligible members and a fresh initiative roll on re-entry to the same wounded enemy group.
- **Measurable** — Withdraw after wounding one wolf and spending a potion. Wait, rejoin, rest and return. Test a stable survivor after victory. Require no free healing, replacement enemy, refilled potion or spent-turn carryover, and no dead character acting or resting. Record paired street and battle states.
- **Achievable** — Proposed party developer using stored survivor records, Party.choices, camp hours and recovery dice. Requires 5.4.
- **Relevant** — The player must be able to recover without using a scene change to undo the fight.
- **Time-bound** — W33, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Store the chosen approach after withdrawal, resolve safe recovery against the saved clock, rebuild battle-local budgets on entry and compare every persistent balance across reload.

### 5.6 · Report the party outcome once

- **Specific** — Feed either map's result into Bell Lane. Preserve the detour, return to Mara, living active roster at report, independent level claims and the confirmed restart path. Keep dialogue consistent with the route actually taken.
- **Measurable** — Win on each approach, take the detour on another run, postpone the report and change membership. Repeat report and claim commands. Require one discovery, one report and one claim per eligible actor, none on withdrawal or defeat. Archive quest flags, journal and claim IDs.
- **Achievable** — Proposed quest developer using the existing journal, report command, eligibility snapshot and bypass tests. Requires 5.5.
- **Relevant** — A party victory must finish the same quest and preserve the rewards earned by the right characters.
- **Time-bound** — W34, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Connect outcome records to existing story transitions, adapt singular wolf text, exclude ineligible actors and compare continuous with restored reports.

## 6 · Verified offline candidate and upgrade

**Integration** — Proposed verification lead in W42 after all inputs pass. Allow 3–6 active hours including verification. Requires 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 5.

Reconcile the replay matrix, browser captures, fault tests and emulator results with the candidate hash and supported rules. Match each roadmap criterion to a passing case. Return failures to their owners and invalidate dependent evidence when bytes change.

**Acceptance** — Pass when the same versioned payload passes all required checks, both phone layouts work, all eight combinations replay and the upgrade preserves the old choice. Archive a release report tying each result and any declared rule exceptions to the tested build.

### 6.1 · Replay recorded choices and rolls

- **Specific** — Build a headless replayer that starts at the pre-entry snapshot, feeds accepted commands and recorded rolls in sequence and compares canonical state and next actions at every decision. Keep it outside the APK.
- **Measurable** — Replay a full gate round and a trace longer than 32 receipts with live randomness disabled. Remove a roll, change its owner, change a value and append an unused draw. Require exact original agreement and detection at the first divergence. Save trace files and failure reports.
- **Achievable** — Proposed test developer using the independent recorder, Node and serialized gate fixtures. Requires 1, 2.
- **Relevant** — The final comparison needs proof that recorded decisions reproduce the result independently of animation or fresh luck.
- **Time-bound** — W36, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Check die kind, sides, owner, sequence and value, advance the expected seed, compare normalized outputs and ensure the runner fails on missing or excess input.

### 6.2 · Exercise every roster on both maps

- **Specific** — Create the eight core combinations of two maps, two hero classes and solo or joined play. Add waiting, blocked routes, no targets, downed turns, a forced enemy-first round and interrupted responses. Include the old bypass as a control.
- **Measurable** — Finish each combination, replay its recorded decisions and compare results after interruptions. Require every eligible actor to complete a turn in a nonlethal fixture, no infinite automation and zero unexplained differences. Log rounds survived, damage and rescues to inform balance without asserting that a script measures fun. Archive the case matrix, seeds and state comparisons.
- **Achievable** — Proposed test developer using Node, two map definitions, both class defaults and the replay tool. Requires 3, 4, 5, 6.1.
- **Relevant** — This is the roadmap test for multiple actors, blocked paths and reproducible outcomes.
- **Time-bound** — W37, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Choose explicit fixtures for survival and terminal cases, bound automatic steps per turn, insert restarts at phase boundaries and print the first mismatch with its decision ID.

### 6.3 · Check touch controls on small screens

- **Specific** — Extend the offline browser suite through recruitment, both maps, inspecting a sheet, targeting, End Turn, rescue and return. Retain sorting, filtering, withdrawal and the update entry in the minimal interface.
- **Measurable** — At 320 and 390 CSS pixels in portrait and in landscape, require readable active and reacting names, reachable confirmations, unobstructed tokens, working cancellation and preserved selection after rotation. Capture screenshots and hit-test results for both class assignments.
- **Achievable** — Proposed mobile tester using the existing browser scripts, Chromium and touch emulation. Provisional access is resolved by launching the disposable browser fixture before capture. Requires 3, 4, 5.
- **Relevant** — A valid encounter is only playable when the phone exposes the right controls at the right time.
- **Time-bound** — W38, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Run the built quest with touch input, inspect clipping and overlap, compare the visible owner with the save and replay each action after rotating.

### 6.4 · Prove save recovery under faults

- **Specific** — Extend the archival suite through 0.9 and the new schema. Compare interrupted sessions, refused writes, stale tabs, corrupt latest generations, incompatible future records and legacy solo fights against known-good baselines.
- **Measurable** — Import a pending old Shield, a fighter between attacks and a joined legacy duel. Corrupt one generation, then both. Require exact restored decisions where valid, explicit recovery or refusal where needed and no silent reset or replacement. Archive hashes, slot comparisons and replay verdicts.
- **Achievable** — Proposed recovery tester using archived HTML checksums, mock storage and the BellDisk contract. Provisional archive gaps require a matching verified local build before claiming upgrade coverage. Requires 1.6, 5, 6.1.
- **Relevant** — An update must preserve months-old progress even when a single save generation is damaged.
- **Time-bound** — W39, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Verify archive hashes, replay each old choice, inject storage faults at the write boundary and compare with the last valid receipt and untouched retired keys.

### 6.5 · Freeze one offline Android candidate

- **Specific** — Raise both Android version fields once for the intended release. Verify the new engine and maps are in the offline quest, update regression scripts and produce the tested HTML hash and release checklist. Keep retired modes, private content and test traces out.
- **Measurable** — Run the encounter suites, bundle assertions and `bash tests/independent.sh --browser` against matching versioned sources. Require all checks passing, offline startup, unchanged package and save keys and identical candidate HTML hashes. Record commands, versions, test counts and hashes.
- **Achievable** — Proposed build maintainer using game/build.cjs, the manifest, quest bundle test and independent suite. Provisional tool access is resolved by checking Node, Sharp and the browser runtime before building. Requires 6.2, 6.3, 6.4.
- **Relevant** — The emulator and release must exercise the same game that passed the combat checks.
- **Time-bound** — W40, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Check the latest submitted version, set the next pair, build in isolation, inspect allowed assets and run the full suite. Reopen affected checks if any input changes.

### 6.6 · Verify process stops and an Android upgrade

- **Specific** — Adapt the Android lifecycle test for clean installation and 0.9 upgrade. Retain a legacy reaction and exercise new party movement, unfinished attacks, enemy turns, nested prompts, death saves, recovery, report and native updating.
- **Measurable** — Force-stop before and after each decision and compare against a continuous run. Require the same owner, rolls, inventory, HP and next action, one successful installer flow, cancellation without loss and safe cleanup. Archive paired captures, hashes and the lifecycle log.
- **Achievable** — Proposed Android tester using the existing emulator harness and disposable same-signer fixtures. Provisional access requires an offline test AVD, SDK and verified 0.9 HTML before the upgrade run. Requires 6.5.
- **Relevant** — This establishes continuity on the installed app before sending a player build.
- **Time-bound** — W41, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Use isolated profiles and a temporary test signer, confirm tested HTML parity, stop and relaunch at each checkpoint, then compare both save slots and cleanup results. Never send a fixture.

## root · Stage 3 encounter release for Bell Lane

**Integration** — Proposed release maintainer in W43 after all inputs pass. Allow 3–6 active hours including verification. Requires 1, 2, 3, 4, 5, 6.

Check the complete quest against the stage acceptance criteria, update the roadmap, testing notes and player directions, and verify the release version, signer, package and expected HTML hash. For the finished release check prior delivery status and run `bash android/release.sh` once. Follow the Android guide if a transfer is uncertain.

**Acceptance** — Pass when the integrated stage passes its acceptance matrix, the signed APK matches the tested game and one delivery is recorded as VERIFIED or SUBMITTED. Record APK and HTML hashes, checks, delivery outcome and separate phone-confirmation status. Mark a failed transfer blocked with its recovery condition.

## Decisions and continuation

- **Revision 2** — All node IDs are unchanged. [Implemented rules and exceptions](encounter-rules.md) supersede proposals. Enemies can prioritize a visibly wounded target within movement range, allowing a fighter response. Opportunity attacks are limited to the fighter and wolves. The wizard can respond with Shield. Existing solo encounters retain their controller until settlement.
- **Sources** — [Engine](../game/tactics.js), [maps and enemy decisions](../game/tactics-map.js), [touch controls](../game/tactics-ui.js), [layout](../game/tactics.css), [persistence](../game/bell-save.js) and [settlement](../game/bell-quest.js). The normal offline bundle includes both maps and the legacy reader.
- **Verification** — [Eight recorded playthroughs](../evidence/encounters/routes.json) matched at every decision. The [rule tests](../tests/tactics.cjs) also reject altered dice and replay beyond the 32 most recent receipts. [Older archives](../evidence/encounters/legacy-archives.log) and the 0.9 checks exercise migration. [Android lifecycle tests](../tests/android-tactics.cjs) use two disposable installations and the same HTML as the tested browser build. See [testing notes](../TESTING.md) for limits and release status.

- **Revision 1** — The 0.9 phone report moved direct party control to the first check. The plan adds the yard, a single consumable and explicit recovery policies as proposals. Confirm feasibility in 1.1, 3.5 and 5.4. No completed 0.9 evidence counts toward a new encounter check.
- **Handoff** — The signed 0.10 release passed the required checks. KDE Connect accepted one share. Direct readback was unavailable and the journal showed no file-specific receipt. No second share was attempted. Player experience remains to be assessed on the phone.
- **Resume** — Compare actual files and evidence against the table. Run `python3 -B tests/encounters-tree.py` from the project root to check structure, ordering and estimates and list eligible work. It cannot verify gameplay. Record evidence before marking work complete. If a rule or interface changes, preserve IDs, reopen affected checks and update downstream estimates and evidence.
- **Release** — Keep the existing app identity, signer, WebView origin, storage keys and update flow. Use disposable devices for tests. A finished release follows the [project instructions](../AGENTS.md). A submitted transfer does not prove phone receipt. Check the existing job before any resend.
- **Only player judgment left after automation** — Was it obvious whose turn it was, and did controlling the companion change a decision you made?
