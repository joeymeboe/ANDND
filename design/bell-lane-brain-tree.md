# Bell Lane · Brain Tree 5×2

[Roadmap step 1](../ROADMAP.md) · Revision 2 · **0.6 complete · submitted to KDE Connect**

**0.7 follow-up** — Joey finished both routes in 0.6 and confirmed withdrawal and combat recovery. At his request, the current app exposes only Bell Lane. The original instructions below to retain practice modes, layout editing and optional movement controls describe 0.6. For the current scope see [the play guide](../Demo.md) and [upgrade checks](../evidence/quest-only/android.log).

**Player goal** — Make a promise to Mara, follow the tracks, decide how to get past the wolf and return to tell her what happened. Close the app anywhere along the way and return to the same decision, with the same costs and consequences.

**Playable in 0.6** — Talk to Mara, accept her request and follow the trail. The original practice modes stay separate. Victory, a detour, withdrawal and defeat each have a saved outcome.

| Branch | What must be true before it closes |
| --- | --- |
| 1 · Save | A previous player can upgrade. A failed write cannot erase the last good turn. |
| 2 · Quest | Mara, the journal and the trail lead to the same choice. There is a playable way around the wolf. |
| 3 · Combat | A restart during a Shield prompt restores the same roll and the same choice. |
| 4 · Consequences | The route, hero and journal reflect the result. Mara learns the news only if told. |
| 5 · Android | Each route works offline. An interrupted session plays out like an uninterrupted one, even after an upgrade. |

### Scope and decisions

This is the implementation plan for an original Bell Lane adventure. Joey delegated the shape with XX. Five distinct handoffs warrant five branches, and two levels give each a testable unit of work. The Brain Tree helper enumerated **25 tasks, 6 integrations including the root, 31 nodes**. All are expanded. The execution schedule below is the single status record. Revision 1 covered planning and the 0.5 baseline. Revision 2 implements the quest and retains all task IDs.

Keep the existing street, wizard, wolf, 5-foot hex movement, spell drawer, sorting, filters and 2014 5e subset. Keep classic and Lantern practice separate. This milestone uses scripted dialogue and one hero. Full character creation, additional rules, live DM calls, private campaign import and changes to the paused chat game belong elsewhere. Keep the release offline and exclude private files from archives.

### Evidence from 0.5

- Joey [passed all three phone checks](../TESTING.md). The three entries in `ANDND-0.5-SHA256.txt` matched. Node ran 13 wolf rules, 4 trial and 7 world tests successfully.
- In a fresh offline Chromium profile at 390 × 844, Talk → accept → Journal → follow opened the gold-hex avoidance board. Reload kept the promise and dropped the board. Combat → End Turn with a controlled random draw of 0.41 opened Shield against a total of 14. Reload returned to the street. The wizard had 32 HP and slots [4, 3, 2]. The street showed a fixed 18/22.
- [Street controller](../game/main.js) saves the return position. [Wolf controller](../game/wolf-duel.js) stores a reaction as a callback and ends the duel with `endBattle(false)`. [Lantern](../game/trials.js) already demonstrates alternate save copies and applying a result once. These are references for the work below. The reload observation was in a browser, with Android force-stop verification still pending.

## Player outcomes

Proposed choices for this short quest, subject to playtesting. The bypass uses the existing board geometry and the wizard’s 5e movement allowance. Only the original practice mode keeps the eight-step exercise. Defeat ends this attempt at zero HP, including a simultaneous fall. This is a scenario ending. Full death and recovery rules belong to roadmap step 3.

| Choice or event | What persists | Next decision |
| --- | --- | --- |
| Ask a question or decline | No promise, no new discovery | Keep exploring or talk again |
| Accept, then turn back before the encounter | Promise, location and unchanged resources | Return to the trail later |
| Fight and win | Wolf gone, remaining HP and slots, discovery | Tell Mara or leave with the news |
| Go around | Wolf still guards the trail, discovery, no combat reward | Tell Mara or leave with the news |
| Withdraw on an open player turn | Promise, spent resources and a record of the withdrawal | Approach again or take the other route |
| Fall, including both falling | Ended attempt, spent resources, no discovery or reward | Review the result or explicitly start a new run |
| Report a discovery | Mara now knows, one completion in the journal | Revisit the lane or explicitly start a new run |

Taking the alternate path after withdrawal must preserve earlier costs. On a return to fight, resume the opposition’s recorded HP. A report cannot be submitted before discovery. A new run requires confirmation, leaves settings intact and never occurs merely because a save is unreadable.

## Agreements between branches

These are reference inputs for all branches. Only IDs in **Needs** block work. Module names below identify the implementation and test handoffs.

- **Save** — A versioned JSON record carries run ID, increasing revision, accepted request IDs and results, hero, quest, street position, current scene, journal, witness facts, encounter and pending decision. An encounter has its own ID and purpose. A command names the run, expected revision, request ID, kind and legal arguments. Save an accepted change and its effects together before presenting the result. On an uncertain write, reread before retrying.
- **Board** — Save axial coordinates, turn, current actor, budgets, conditions, remaining path, chosen spell and target, draw state and pending reaction. Rebuild cells with `encounter().cellAt(q,r)`. A pending reaction names the attack, existing roll, Shield cost and continuation. Never serialize callbacks, timers or rendered objects. Restore a selection without committing it. Purely visual animations may finish immediately.
- **Resources** — One campaign hero owns HP, slots, limited actions and effects. View code reads that hero. A valid action writes one receipt. A practice session has its own resources and cannot issue a quest result. Sort and filter preferences may carry over. Use one committed usage record per cast.
- **Quest** — A legal decision returns its next choices and either a new state or an outcome for settlement. One settlement keyed by run and encounter changes the route, actor, journal and next decision. A separate report changes Mara’s knowledge. Use the same transition for taps and recognized text.
- **Evidence** — Compare the actual decision, positions, remaining path, turn, budgets, HP, effects, slots, roll history, usage, quest, route, witness knowledge, log and legal next choices. Ignore animation progress and wall-clock metadata. Save only synthetic test data. Record actual test paths or reports in the Evidence column. Never mark a node complete on a plan or screenshot alone.

## Execution schedule

Each row gives the node, parent, depth, blocking prerequisites, proposed work window, status and evidence. A dash in Evidence means execution remains unverified. The root and five branch rows are integrations. Each requires every child and any additional listed prerequisites. Work within a window can be serialized in table order by one implementer. No parallel staffing is assumed.

| ID | Parent | Depth | Outcome | Needs | Window | Active hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Define the saved decision | — | W1 | 1–2 | complete | bell-save.js · invalid records rejected |
| 2.1 | 2 | 2 | Define legal quest transitions | — | W1 | 1–2 | complete | bell-quest.js · legal transitions tested in replay.log |
| 3.1 | 3 | 2 | Make rolls repeatable | — | W1 | 1–2 | complete | wolf-rules.js · seeded draws verified in combat.log |
| 1.2 | 1 | 2 | Recover interrupted writes | 1.1 | W2 | 1–2 | complete | replay.log · torn write and native token tests |
| 3.2 | 3 | 2 | Restore the wizard and board | 3.1 1.1 | W2 | 1–2 | complete | combat.log · board and target round trip |
| 4.1 | 4 | 2 | Specify each ending | 2.1 | W2 | 1–2 | complete | bell-replay.cjs · outcome fixtures and cancellation |
| 5.1 | 5 | 2 | Build a restart comparison harness | 1.1 | W2 | 1–2 | complete | replay.log · all five injected mismatches detected |
| 1.3 | 1 | 2 | Import existing progress | 1.2 | W3 | 1–2 | complete | replay.log · four legacy states |
| 1.4 | 1 | 2 | Commit each action once | 1.2 | W3 | 1–2 | complete | replay.log · stale and repeated inputs |
| 1.5 | 1 | 2 | Choose the correct session on launch | 1.3 1.4 | W4 | 1–2 | complete | startup.log · idle, active, competing and damaged saves |
| 2.2 | 2 | 2 | Talk to Mara | 2.1 1.4 | W4 | 1–2 | complete | bell-ui.cjs · typed acceptance, refusal and ambiguity |
| 3.3 | 3 | 2 | Resolve a player action before animation | 3.2 1.4 | W4 | 2–3 | complete | combat.log and ui.log · preview, move and cast |
| 4.2 | 4 | 2 | Settle the final action | 4.1 1.4 3.2 | W4 | 1–2 | complete | replay.log · fault injection at settlement |
| 1 | root | 1 | One durable campaign save | 1.1 1.2 1.3 1.4 1.5 | W5 | 1–2 | complete | replay.log and startup.log · verified alternate generations |
| 2.3 | 2 | 2 | Unify entrances to the trail | 2.2 | W5 | 1–2 | complete | bell-ui.cjs · Mara, street and journal entrances |
| 3.4 | 3 | 2 | Resume the wolf and reactions | 3.3 | W5 | 2–4 | complete | combat.log · four reaction paths |
| 4.4 | 4 | 2 | Keep Mara’s knowledge separate | 4.2 2.2 | W5 | 1–2 | complete | ui.log · report later and report shared |
| 2.4 | 2 | 2 | Walk the alternate path | 2.3 3.1 1 | W6 | 2–3 | complete | ui.log · waypoint, detour and result |
| 2.5 | 2 | 2 | Return to the correct street location | 2.3 1 | W6 | 1–2 | complete | startup.log and replay.log · resumed approach and return |
| 3.5 | 3 | 2 | Connect the quest battle controls | 3.4 2.3 1 | W6 | 1–3 | complete | ui.log · buttons, guard checks and preserved costs |
| 2 | root | 1 | One quest with a real choice | 2.1 2.2 2.3 2.4 2.5 1 | W7 | 1–2 | complete | ui.log · detour and encounter entry through real controls |
| 3 | root | 1 | Resumable 5e combat | 3.1 3.2 3.3 3.4 3.5 1 | W7 | 1–2 | complete | combat.log and ui.log · same board and recorded rolls |
| 4.3 | 4 | 2 | Handle re-entry and defeat | 4.2 2.4 3.5 | W7 | 1–2 | complete | ui.log · re-entry, double fall and restart |
| 4.5 | 4 | 2 | Show the aftermath | 4.3 4.4 2 3 | W8 | 1–2 | complete | journal.png, victory.png, defeat.png · saved state and views |
| 5.2 | 5 | 2 | Interrupt every consequential transition | 5.1 2 3 4.2 4.3 4.4 | W8 | 1–3 | complete | replay.log and combat.log · compare fresh JS processes |
| 4 | root | 1 | Lasting consequences | 4.1 4.2 4.3 4.4 4.5 2 3 | W9 | 1–2 | complete | ui.log · all exits, deferred report and one completion |
| 5.3 | 5 | 2 | Play every route in the browser | 4 5.2 | W10 | 1–3 | complete | verified.log · offline quest, rotation and practice regression |
| 5.4 | 5 | 2 | Force-stop on Android | 5.3 | W11 | 2–4 | complete | android.log · 22 matching restarts and interrupted street travel |
| 5.5 | 5 | 2 | Upgrade through both save formats | 5.4 | W12 | 2–4 | complete | android.log · 4 imports, 22 upgrades, cancellation, cleanup |
| 5 | root | 1 | Recovery and upgrade evidence | 5.1 5.2 5.3 5.4 5.5 4 | W13 | 1–2 | complete | verified.log and android.log · same HTML and passed installer checks |
| root | — | 0 | Bell Lane on Android | 1 2 3 4 5 | W14 | 1–2 | complete | release.log · signed 0.6 submitted once, phone receipt unverified |

### Revision 2 verification

- [Save writer](../game/bell-save.js), [quest rules](../game/bell-quest.js), [UI](../game/bell-ui.js), [street](../game/main.js), [combat](../game/wolf-duel.js) and [dice](../game/wolf-rules.js) are wired together in [the build](../game/build.cjs). The trail uses six 5-foot steps. The original eight-step exercise remains separate.
- An emulator force-stop exposed a delayed WebView storage write. Android now synchronously compares and writes the two quest files with [BellDisk](../android/src/io/joey/briarwick/BellDisk.java). Only Android uses this adapter. The HTML build keeps using browser storage. Recheck both adapters when the save schema changes.
- The [replay report](../evidence/bell-lane/replay.log) covers 12 tests. The [combat report](../evidence/bell-lane/combat.log) covers eight more. [Startup checks](../evidence/bell-lane/startup.log) cover the competing practice session, interrupted approach and failed saves. The [browser route checks](../evidence/bell-lane/ui.log) exercise the built UI with seeded, repeatable actions.
- The original estimates below are retained for comparison. They are not elapsed time. The save, quest and combat work proceeded concurrently. The new Android adapter supersedes the original WebView-only implementation and its failed force-stop evidence.

- [Android verification](../evidence/bell-lane/android.log) matched all four legacy imports and 22 full-state comparisons after force-stop and signed upgrade. The [full suite](../evidence/bell-lane/verified.log) passed on a byte-identical HTML build.
- [Signed release](../ANDND-0.6.apk) · [Checksums](../ANDND-0.6-SHA256.txt) · [Transfer status](../evidence/bell-lane/release.log). KDE Connect accepted the file once through ordinary sharing. Phone receipt and installation remain unverified. Check the existing transfer before any retry.

### Scheduling assumptions

The proposed roles are responsibilities for Codex, with one developer and one disposable emulator. W1–W14 are ordered work windows. Start a task only when its listed prerequisites have passed. Start each integration after all its children and listed dependencies pass, and finish it in the indicated window. A delay moves dependent work forward. No budget or calendar deadline was supplied.

The 25 tasks total 30–61 active hours and the six integrations add 6–12, for a rough **36–73 active engineering hours** if done serially. This is an initial planning estimate with low confidence, especially for interruptible combat and Android testing. It is not a calendar forecast. Re-estimate after W2 and W5. Unattended run time, emulator provisioning and access to the paired phone are separate from active work. No external waits are expected for ordinary module work. If device access is delayed, finish independent checks and keep the affected row open.

### Checkpoints for restart and upgrade tests

Run each relevant scenario twice, first without interruption and then through the specified restart. Compare the next choice **and** the result of taking it.

| Where play stops | What must survive |
| --- | --- |
| Talking to Mara, accepting or returning later | Same promise, conversation options and journal |
| Walking or halfway around the wolf | Same safe location, path and movement left |
| Aiming, then immediately after casting | Same preview without charge, then one slot charge and one recorded cast |
| Wolf advancing, or an opportunity bite during movement | Same actor, roll, path, interruption and cost |
| Shield prompt, accepted and declined in separate runs | Same attack total and available slot, one response, correct remainder of the turn |
| Immediately before and after settlement on each exit | One coherent result, route and next action |
| Back on the street, before and after reporting | Same HP, slots and witness knowledge, one journal completion |

### How to use the work records

The index above owns status, parent, depth, time window and evidence. Each record below supplies the work and acceptance criteria. Paths and tools in the records are inputs or proposed outputs. The evidence column records verification on the current game. Store future reports under `evidence/bell-lane/` or link to the relevant test and exact result. When something fails, record the cause, the condition for retry and any invalidated downstream evidence.

## 1 · One durable campaign save

**Integration** · W5, 1–2 active hours. Save integrator combines the schema, writer, migration and launch router. Load each legacy state, interrupt the next write, start again and issue the same command. Accept one readable generation, one effect and unchanged practice stores. Keep the recovery transcript and module paths.

### 1.1 · Define the saved decision

- **Specific** — Define a versioned Bell Lane record and validator in `game/bell-save.js` using the save and board agreements.
- **Measurable** — Round-trip street, route, combat, reaction and result fixtures unchanged. Reject unknown versions, impossible HP, bad cells and two active scenes. Keep the fixture assertions.
- **Achievable** — Save implementer with Node and the existing `Trials.restore` patterns. No prerequisites.
- **Relevant** — Preserves the next decision across every mode.
- **Time-bound** — Start and finish in W1. Allow 1–2 active hours.
- **Execution** — List fields, encode the fixtures, validate them and expose the reader to the other branches.

### 1.2 · Recover interrupted writes

- **Specific** — Adapt Lantern’s two-generation storage to an isolated Bell Lane key with checksums, verification and recovery messages.
- **Measurable** — Interrupt either slot, corrupt one or both, and simulate denied writes. Log recovery of the last good state or an explicit error preserving both bad copies. A failed write must never show success.
- **Achievable** — Save implementer with the in-memory storage doubles from `tests/trials.cjs`. Requires 1.1.
- **Relevant** — Protects the last playable turn when storage fails.
- **Time-bound** — After 1.1 passes, finish in W2. Allow 1–2 active hours.
- **Execution** — Write the older slot, read it back, inject each fault and inspect the stored bytes.

### 1.3 · Import existing progress

- **Specific** — Import `briarwick.demo.1` story values 0–3 as new, promised, discovered or reported. Retain position, mode, camera, HUD and spell settings. Mark prior route unknown.
- **Measurable** — Load all four old states twice and interrupt one import. Save the before/after comparison showing no regression, invented fight, duplicate entry or changed practice data.
- **Achievable** — Save implementer with `main.load`, `layout.js` and synthetic legacy records. Requires 1.2.
- **Relevant** — Carries existing players forward without fabricating history.
- **Time-bound** — After 1.2 passes, finish in W3. Allow 1–2 active hours.
- **Execution** — Read legacy data once, validate, commit to the new store and prefer the verified record on every later launch.

### 1.4 · Commit each action once

- **Specific** — Implement a single command writer accepting run, revision and request ID. Return the recorded receipt for an exact retry.
- **Measurable** — Submit a double tap, stale revision, changed payload under a reused ID and a retry after a lost reply. Keep a receipt trace with one mutation and one cost for the accepted request.
- **Achievable** — Save implementer with the trial commit pattern and Node storage doubles. Requires 1.2.
- **Relevant** — Stops duplicate actions and conflicting saves.
- **Time-bound** — After 1.2 passes, finish in W3. Allow 1–2 active hours.
- **Execution** — Serialize writes, compare the current version, run the transition on a copy and publish only after readback.

### 1.5 · Choose the correct session on launch

- **Specific** — Add startup routing in `main.init` to resume the saved scene, give an active quest priority over Lantern auto-resume and expose recovery choices.
- **Measurable** — Launch with neither save, each alone, both active, or a corrupt quest. Record the selected screen and retained keys. Require the intended session and no overwrite or silent reset.
- **Achievable** — Client implementer with `Lantern.resume`, browser storage and scene fixtures. Requires 1.3, 1.4.
- **Relevant** — Makes the correct session available after cold launch.
- **Time-bound** — After 1.3, 1.4 pass, finish in W4. Allow 1–2 active hours.
- **Execution** — Resolve the save before rendering, route via fixture views and verify the other mode remains available.

## 2 · One quest with a real choice

**Integration** · W7, 1–2 active hours. Quest integrator connects Mara, street, journal, branch selector and detour to the verified store. With a fixture for the fight destination, reach both branches from all three entrances. Turn back, save halfway through the detour and reach the goal exactly once. Keep the route traces.

### 2.1 · Define legal quest transitions

- **Specific** — Translate the outcome table into named quest states and permitted events in `game/bell-quest.js`, including ask, decline and report-later.
- **Measurable** — Enumerate legal and illegal events for every state. Save the transition table proving a path to closure, no early discovery or report and no unintentional dead end.
- **Achievable** — Quest implementer with `main.dialogue`, `journal` and Node. No prerequisites.
- **Relevant** — Defines where each choice leads before wiring controls.
- **Time-bound** — Start and finish in W1. Allow 1–2 active hours.
- **Execution** — Name states, enumerate event guards, walk all reachable paths and export the choice list.

### 2.2 · Talk to Mara

- **Specific** — Bind Mara’s opening conversation to legal choices. Offer two or three natural replies and accept recognized typed equivalents.
- **Measurable** — Compare taps with typed acceptance, questions, refusal and ambiguous input. Save transcripts showing only explicit acceptance creates a single promise. Ambiguity leaves the choice open.
- **Achievable** — Quest implementer with the current reply form and trial selection tests. Requires 2.1, 1.4.
- **Relevant** — Prevents accidental acceptance and unintended combat.
- **Time-bound** — After 2.1, 1.4 pass, finish in W4. Allow 1–2 active hours.
- **Execution** — Replace broad keyword matches with intent checks, dispatch through the writer and reopen the saved dialogue.

### 2.3 · Unify entrances to the trail

- **Specific** — Route Mara, Trail and Journal through one decision offering fight, go around or turn back. Carry a quest ID and origin into each branch.
- **Measurable** — Open all three entry points. Capture matching options and command payloads. Back and turn back must spend nothing. Starting practice must emit no quest event.
- **Achievable** — Client implementer with `main.act`, the journal and stub encounter handlers. Requires 2.2.
- **Relevant** — Joins the disconnected quest and combat entry points.
- **Time-bound** — After 2.2 passes, finish in W5. Allow 1–2 active hours.
- **Execution** — Update navigation, label practice clearly, test each destination and reject duplicate starts.

### 2.4 · Walk the alternate path

- **Specific** — Adapt the gold-hex path to a noncombat detour. Preserve obstacle cells, waypoints and undo. Use 5-foot steps and the wizard’s walking budget.
- **Measurable** — Walk a valid path over consecutive turns, try a blocked cell and reload midway. Keep a path trace showing one discovery request at the goal, no combat slot spent and no wolf removal.
- **Achievable** — Movement implementer with `navigation.js`, the current hex board and the 5e speed fixture. Requires 2.3, 3.1, 1.
- **Relevant** — Provides a genuine alternative to fighting.
- **Time-bound** — After 2.3, 3.1, 1 pass, finish in W6. Allow 2–3 active hours.
- **Execution** — Bind the quest route, price each step, persist committed movement and send a bypass result to the settlement interface.

### 2.5 · Return to the correct street location

- **Specific** — Persist the street origin, walking destination and return point for both routes. Connect the journal’s next action to the current quest state.
- **Measurable** — Use stick and tap, leave mid-walk and return through each route with fixture results. Record restored legal positions, next action and absence of repeated auto-dialogue.
- **Achievable** — Client implementer with `travel.js`, `walkPath` and the street camera controls. Requires 2.3, 1.
- **Relevant** — Keeps exploration continuous around the encounter.
- **Time-bound** — After 2.3, 1 pass, finish in W6. Allow 1–2 active hours.
- **Execution** — Store walk intent, checkpoint safe positions, restore camera and location, then test Back and journal navigation.

## 3 · Resumable 5e combat

**Integration** · W7, 1–2 active hours. Combat integrator connects the board, dice, transitions and controls to the store, using a recording settlement stub. Compare an ordinary and a restored fight through a reaction and final action. Require identical rolls, one outcome request and an unchanged practice run. Keep paired turn logs.

### 3.1 · Make rolls repeatable

- **Specific** — Give the existing `WolfRules` roll arguments a persisted draw source and a ledger of die size, result and command ID. Retain the current 5e movement and cost fixtures.
- **Measurable** — Replay identical seeded commands across a reload. Record identical dice and rule outputs, zero preview draws and all 13 existing wolf-rule tests passing.
- **Achievable** — Combat implementer with `tests/wolf-rules.cjs` and Node. No prerequisites.
- **Relevant** — Prevents an interrupted action from rerolling.
- **Time-bound** — Start and finish in W1. Allow 1–2 active hours.
- **Execution** — Capture existing cases, inject the draw source, save its position and compare continued and restored streams.

### 3.2 · Restore the wizard and board

- **Specific** — Build a board reader and writer for `encounter()` that bind the saved hero without resetting HP, slots, effects, actions or wolf position.
- **Measurable** — Rebuild a damaged, prone caster, a concentrating caster and an injured wolf. Save equality assertions for hex identity, blocked cells, legal targets, duration and budgets. Reject invalid occupancy.
- **Achievable** — Combat implementer with `WolfRules.setup`, `SpellPractice` and navigation fixtures. Requires 3.1, 1.1.
- **Relevant** — Restores a playable board with the original actor and costs.
- **Time-bound** — After 3.1, 1.1 pass, finish in W2. Allow 1–2 active hours.
- **Execution** — Separate fresh setup from restore, rebuild cell references and compare legal moves before and after reload.

### 3.3 · Resolve a player action before animation

- **Specific** — Convert movement, maneuvers and casting to saved player decisions. Include slot level, aim, route, committed segment, conditions and concentration.
- **Measurable** — Restart during aim, movement and immediately after casting. Save traces showing identical next actions, one committed cost and usage entry, no cost for cancellation and no duplicate effect.
- **Achievable** — Combat implementer with `WolfRules.cast`, `maneuver`, `WolfDuel.walk` and command fixtures. Requires 3.2, 1.4.
- **Relevant** — Detaches the outcome of a player action from the animation clock.
- **Time-bound** — After 3.2, 1.4 pass, finish in W4. Allow 2–3 active hours.
- **Execution** — Validate the intent, resolve to the next stable point, hand terminal results to a stub settlement and animate the receipt.

### 3.4 · Resume the wolf and reactions

- **Specific** — Replace the captured callbacks in `enemy` and `bite` with resumable wolf movement, attack, Shield decision and continuation records.
- **Measurable** — Interrupt normal and opportunity bites. Use and decline Shield, test a critical hit and a prone stop. Save paired traces showing the same attack, cost, remaining path, damage and actor after restart.
- **Achievable** — Combat implementer with `attackRoll`, `shieldSlot`, `bite`, `recover` and controlled draws. Requires 3.3.
- **Relevant** — Closes the lost reaction observed in 0.5.
- **Time-bound** — After 3.3 passes, finish in W5. Allow 2–4 active hours.
- **Execution** — Record the attack before prompting, restore both choices, stop invalid movement and advance the turn exactly once.

### 3.5 · Connect the quest battle controls

- **Specific** — Connect the quest fight to the actual hex HUD, action list, spell drawer, roll log and phase renderer. Keep rematches in practice.
- **Measurable** — Exercise sorting, filters, targeting, Back, pause and withdrawal. Save UI traces showing the correct actor and legal buttons, no retry in a quest and no escape from a pending hit.
- **Achievable** — Client implementer with `wolf-duel.js`, `combat.js`, `spellbook.js` and the shared route entry. Requires 3.4, 2.3, 1.
- **Relevant** — Uses the controls Joey already found intuitive.
- **Time-bound** — After 3.4, 2.3, 1 pass, finish in W6. Allow 1–3 active hours.
- **Execution** — Route quest inputs through saved commands, rebuild views from receipts and run practice regressions.

## 4 · Lasting consequences

**Integration** · W9, 1–2 active hours. Game integrator replaces the stubs with real settlement and views, and registers the modules in `game/build.cjs`. Run every outcome from acceptance to the next street or ending decision. Require the expected route and resources, no premature knowledge and one report when given. Keep the built test HTML and outcome report.

### 4.1 · Specify each ending

- **Specific** — Turn the player outcome table into expected result fixtures for victory, bypass, withdrawal, defeat and simultaneous fall, with pre-fight cancellation as a control.
- **Measurable** — Review a state diff for each case. Require explicit hero cost, wolf status, location, discovery, journal, witness and next choice fields. Save the fixtures and coverage list.
- **Achievable** — Quest implementer with the transition list and `world.js` outcome examples. Requires 2.1.
- **Relevant** — Defines the meaning of every exit, including a double fall.
- **Time-bound** — After 2.1 passes, finish in W2. Allow 1–2 active hours.
- **Execution** — Specify starting state and intended changes independently from settlement code, then compare to the table.

### 4.2 · Settle the final action

- **Specific** — Implement one settlement function used by both routes in the same write as the terminal action, replacing the quest’s generic return callback.
- **Measurable** — Inject failure before and after the final write for every fixture. Save diffs showing either the last decision or one whole result. Repeating the request must add no roll, charge, reward or journal entry.
- **Achievable** — State implementer with `Trials.step`, the command writer and outcome fixtures. Requires 4.1, 1.4, 3.2.
- **Relevant** — Prevents a win being saved without its consequences.
- **Time-bound** — After 4.1, 1.4, 3.2 pass, finish in W4. Allow 1–2 active hours.
- **Execution** — Derive the outcome, apply it to the candidate, store the receipt by encounter ID and replay duplicates.

### 4.3 · Handle re-entry and defeat

- **Specific** — Bind withdrawal, re-entry, the defeat screen and confirmed new-run action to the saved results. Preserve costs when changing routes.
- **Measurable** — Withdraw after a cast, reload, re-enter or bypass. Also reload each defeat, cancel a reset and confirm a fresh run. Keep traces proving no free refill, pending loss preserved and settings unchanged.
- **Achievable** — Client implementer with live route controllers and saved result fixtures. Requires 4.2, 2.4, 3.5.
- **Relevant** — Prevents opening a menu or switching routes from undoing a decision.
- **Time-bound** — After 4.2, 2.4, 3.5 pass, finish in W7. Allow 1–2 active hours.
- **Execution** — Remove quest retries, restore recorded resources and use a new run ID only after confirmation.

### 4.4 · Keep Mara’s knowledge separate

- **Specific** — Give the player and Mara separate facts. Store the report as an explicit dialogue event and let the player defer it.
- **Measurable** — Compare transcripts before discovery, after leaving without reporting, after reporting and after retry. Require no unreported specifics in Mara’s words or options and exactly one acknowledgement in history.
- **Achievable** — Quest implementer with the dialogue handler and local witness fixtures. Requires 4.2, 2.2.
- **Relevant** — Makes the conversation reflect what Mara actually learned.
- **Time-bound** — After 4.2, 2.2 pass, finish in W5. Allow 1–2 active hours.
- **Execution** — Define who observed each fact, generate allowed lines and guard the report against stale or premature submission.

### 4.5 · Show the aftermath

- **Specific** — Replace fixed street health and story text with saved HP, resources, route status, quest journal and a visible next step on return.
- **Measurable** — Compare street, result panel, battle and journal to the same record after every exit and report. Keep screenshots and value diffs with no contradictory totals, duplicated completion or early reveal.
- **Achievable** — Client implementer with `renderHUD`, the result panel and the integrated quest and combat views. Requires 4.3, 4.4, 2, 3.
- **Relevant** — Makes the impact of the player’s choice visible.
- **Time-bound** — After 4.3, 4.4, 2, 3 pass, finish in W8. Allow 1–2 active hours.
- **Execution** — Render public facts, revisit the route, reload each outcome and compare views with the saved result.

## 5 · Recovery and upgrade evidence

**Integration** · W13, 1–2 active hours. QA integrator matches the replay, browser, force-stop and upgrade reports to the same source revision and payload. Recheck the full regression suite, including unchanged practice modes and updater behavior. Every required matrix cell must have passing evidence. A skipped device check stays open. Keep a release checklist with fixture identities and results.

### 5.1 · Build a restart comparison harness

- **Specific** — Build a Node comparison harness in `tests/bell-replay.cjs` using the saved decision schema and an isolated store.
- **Measurable** — Replay equal fixtures and deliberately change one roll, cost, fact, cell or legal option. Keep control output showing all five mismatches detected, with animation-only differences ignored.
- **Achievable** — QA implementer with Node and disposable JSON fixtures. Requires 1.1.
- **Relevant** — Detects a run that looks restored but would play differently.
- **Time-bound** — After 1.1 passes, finish in W2. Allow 1–2 active hours.
- **Execution** — Capture the decision fields, compare two runs and prove the comparison fails on known mutations.

### 5.2 · Interrupt every consequential transition

- **Specific** — Run the comparison harness against both real routes, including the saved results and report. Inject process restart and interrupted-write cases.
- **Measurable** — Compare with uninterrupted play at each checkpoint in the restart table. Save a per-case matrix requiring zero unexplained differences and no duplicated event under a repeated command.
- **Achievable** — QA implementer with Node, the integrated modules, scripted draws and fault injection. Requires 5.1, 2, 3, 4.2, 4.3, 4.4.
- **Relevant** — Proves recovery independently of graphics and phone timing.
- **Time-bound** — After 5.1, 2, 3, 4.2, 4.3, 4.4 pass, finish in W8. Allow 1–3 active hours.
- **Execution** — Run each branch, restart before and after each commit, continue through its next decision and compare the traces.

### 5.3 · Play every route in the browser

- **Specific** — Extend `tests/play.cjs` and the wolf flows for the connected quest. Register the new checks in `tests/independent.sh --browser`.
- **Measurable** — Run all routes offline, including reporting later, re-entry and separate practice. Record a passing suite, no page errors and reachable controls through rotation at 320×568, 390×844 and 844×390.
- **Achievable** — QA implementer with local Playwright, Chromium, Sharp and disposable builds. Requires 4, 5.2.
- **Relevant** — Catches regressions where correct logic is unreachable by touch.
- **Time-bound** — After 4, 5.2 pass, finish in W10. Allow 1–3 active hours.
- **Execution** — Update old Journal navigation expectations, add quest flows, test Back and rerun the complete independent suite.

### 5.4 · Force-stop on Android

- **Specific** — Add a Bell Lane lifecycle test beside `tests/android-trials.py` for a disposable, offline Android installation.
- **Measurable** — Force-stop at each checkpoint in the restart table on API 35 and replay every route. Capture visible before/after screens and comparable state through a test-only fixture. Require matching decisions, costs, logs and no stall.
- **Achievable** — Android QA with existing emulator scripts. Provisional until a fresh test AVD, SDK, disposable signer and WebView are verified at setup. Requires 5.3.
- **Relevant** — Separates real process death from a browser refresh.
- **Time-bound** — After 5.3 passes, finish in W11. Allow 2–4 active hours. Allow additional elapsed time for emulator startup and unattended runs.
- **Execution** — Check the disposable target, install the test package, run the matrix and retain redacted evidence. Keep test hooks outside release builds.

### 5.5 · Upgrade through both save formats

- **Specific** — Build disposable upgrade pairs for legacy 0.5 → quest and quest → later quest. Exercise cancellation, successful installation and cleanup.
- **Measurable** — Record version and state comparisons for all four legacy story values and every checkpoint on a quest-capable upgrade. Require exact continuation, preserved settings, safe cancellation and only eligible installer files removed.
- **Achievable** — Android QA with the verified disposable environment and `tests/android-emulator.sh`. Use one test certificate across increasing fixture versions. Requires 5.4.
- **Relevant** — Checks both migration and mid-turn updates without assuming 0.5 saved an active fight.
- **Time-bound** — After 5.4 passes, finish in W12. Allow 2–4 active hours. Allow extra elapsed time for builds and installer runs.
- **Execution** — Build isolated fixtures, run the updater, verify the package, compare state and inventory unrelated files. Keep production credentials out.

## root · Bell Lane on Android

**Integration** · W14, 1–2 active hours. Release integrator checks the five accepted branches against the player goal. Replay a full quest with deferred reporting and a mid-fight restart. Confirm all routes, prior save migration and update recovery. Verify the candidate version and payload, then follow the delivery procedure below. Record the signed artifact, checksums and transfer result. Close only with passing evidence and an accepted or verified transfer. A blocked transfer leaves this row open.

## Release and continuation

- Use a disposable copy for all test installs. For the release candidate, increment both fields in [the manifest](../android/AndroidManifest.xml) before final validation. Preserve package, signing identity, WebView origin, legacy keys and settings. Use `bash private/android/build.sh` for a local build without delivery. Do not archive `private/`.
- Check the [full regression suite](../tests/independent.sh), Android proof and the exact release payload. The [release script](../android/release.sh) runs a smaller set of tests. For a finished playable update run `bash android/release.sh` once. Distinguish verified receipt, submitted transfer and blockage. Check any existing transfer before retrying. Installation is a separate observation.
- Reserve player feedback for one question after the whole quest works. **When you came back to Mara, could you tell what changed because of your choice?** Joey’s previous three phone checks remain recorded.
- On resumption, compare this index with the files and evidence, then run `python3 -B tests/bell-tree.py` from the project root. The checker lists eligible work. Use `planned`, `ready`, `in_progress`, `blocked`, `awaiting_verification` or `complete`. Update the row and actual evidence after each result. Keep stable IDs when revising a task. Record changes, map replaced IDs and reopen affected checks.
- **Revision 1** establishes the plan and baseline. No previous step-one IDs were superseded. All implementation tasks were initially open. At that point, the first open tasks were 1.1, 2.1 and 3.1.
- **Revision 2** closes the 25 tasks and six integrations. The next implementation milestone is the character sheet. The only outstanding device observation is actual receipt and installation on Joey’s phone.
