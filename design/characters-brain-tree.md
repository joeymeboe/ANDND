# Stage 2 · Characters and party

**Current playtest priority** · [Complete starting rules and party editing](production/death-house/creator.md). Defer portraits and models. The original Stage 2 checks below retain their narrower scope.

**Later campaign work** · [0.41 roster and responsibilities](production/creator41.md) · [Current results and limits](../evidence/production/01/campaign41.md). The original Bell Lane records below describe the earlier two-class test.

[Roadmap](../ROADMAP.md) · Brain Tree 5×2 · Revision 2 · ANDND 0.9

**First playable test** — Create a wizard or fighter and play the same Bell Lane quest. One sheet explains the numbers in Mara’s dialogue and the actions on the wolf board. Closing the app preserves the decision on screen. Existing players go straight back to their run.

**Stage acceptance** — Finish the quest as both classes. Recruit one companion on a separate run, rest, gain a level and reopen the app. The party, checks, equipment, available actions, HP, slots and limited uses must agree with a continuous run. Prove this with saved state comparisons, visible controls and an Android upgrade from a pending Shield prompt.

**Scope** — This is the stage 2 execution record. All 25 tasks and six integrations are specified, with 31 nodes and no unexpanded branches. The five branches have different outputs. Creation owns the saved identity. The sheet owns derived numbers. Equipment and spells own legal actions. Progression owns recovery and awards. Companions own membership and actor selection.

## Decisions in 0.9

- **Starting point** — Keep the existing level 5 encounter. Offer two supported single-class builds with editable defaults, then one milestone to level 6. This lets the player compare the two classes without changing the encounter at the same time. Task 1.1 verifies the 2014 5e rule sources and supported options before implementation. Track omissions and never present a partial feature as complete.
- **Scene** — An optional check in conversation can reveal a clue. Both outcomes leave the trail accessible. One original companion can participate in the check and wait outside the solo encounter. Task 5.1 defines eligibility for rest and awards. Mention the solo limit before entering battle.
- **After the report** — Inspect the new level on the sheet. Exercise later battle choices on disposable test fixtures since the current story ends here. Keep extra test screens out of the phone build.
- **Deferred** — Initiative and companion turns belong to stage 3. Shops, travel and a full world clock belong to stage 4. Campaign import and the live DM have their own stages. Keep the separate chat game paused. Use only original test content and synthetic evidence.

## Interfaces and inputs

These are reference agreements. Only IDs in **Needs** block a task. The [v2 quest](../game/party.js) contains actors, members, invitation, insight, camp and milestone. The original hp and book fields are checked against the hero. A v1 load is converted in memory. The next command writes the alternate slot.

- **Save** — [BellSave](../game/bell-save.js) and [BellDisk](../android/src/io/joey/briarwick/BellDisk.java) keep the same two storage slots. Add a schema version, stable hero ID, actor records by ID and ordered member IDs. Keep a single canonical resource balance per actor. Any battle copy must agree with it. Unknown versions or unreadable slots must never silently start a new run.
- **Commands** — [BellQuest](../game/bell-quest.js) continues to own run, revision, request ID, seed, receipts and outcome. Include actor and encounter IDs where relevant. Validate before any roll. Commit the choice, draws, cost and result together before display. A retry must recover the original result.
- **Views** — A pure profile built from the actor, rules version and equipment supplies the sheet, check breakdown and battle rules. Each action carries an actor ID, cost, legal targets and any reason it cannot be used. Revalidate on confirmation. Inspection alone cannot change the active actor.
- **Original dependencies in 0.8** — [WolfRules](../game/wolf-rules.js) and [WolfDuel](../game/wolf-duel.js) assume a wizard. [Bell UI](../game/bell-ui.js) displays a fixed HP cap and spell slots. [The spell model](../game/spell-practice.js) mixes preferences with slot accounting. Retain sorting and filters, and keep other practice data inactive. Use the [build guide](../game/BUILD.md), [earlier plan](bell-lane-brain-tree.md) and [upgrade results](../evidence/quest-only/android.log) as baselines.
- **Handoff** — Code lives under `game/`, automated coverage under `tests/` and reports under `evidence/characters/`. Each schedule row links to its evidence. Compare saved decisions, actor IDs, state, resources, logged draws, receipts and next legal actions. Ignore animation time. Record the actual files and result in the schedule. Check each release against the current build hash.

## Implementation

- [Rule coverage and four worked examples](character-rules.md) define the supported human wizard and Champion fighter. [Character rules](../game/characters.js) and [the sheet](../game/character-ui.js) use one profile. A low-level actor and the same actor after advancement own the same gear. The supported wizard catalogue has nine leveled spells.
- [Party](../game/party.js) owns eligibility, shared Insight, independent resources, game hours and per-actor milestone claims. [Quest commands](../game/bell-quest.js) validate revision, run and receipt before changing [the save](../game/bell-save.js). Recruitment stays available through the first visit to the gate. Waiting members keep their own gear and miss rest or award events they sit out.
- [Combat rules](../game/wolf-rules.js) and [the encounter controller](../game/wolf-duel.js) consume the equipped hero profile. A board sheet is read-only. Closing it keeps the exact target, route or pending reaction. Only the hero enters the encounter. Companion turns and initiative belong to stage 3.
- Windows and active hours below are original planning estimates. Implementation and verification ran in parallel where the interfaces permitted. The table records the dependency order for acceptance. The evidence links identify completed checks.

## Execution schedule

Read the rows in order. A window is one work item, including verification. Its start requires completed dependencies and the proposed implementer becoming available. Finish within its listed effort range after starting, barring external waits. A parent requires all five children plus any other listed inputs. Window 18 is the first playable comparison, window 24 adds recovery and advancement, and window 31 checks the whole stage.

**Capacity estimate** — One developer can perform the roles serially. Proposed active effort is **105–197 hours** including **20–38 hours** for integration. The first comparison accounts for **64–120 hours** of that total. At six active hours per workday, allow roughly 18–33 working days for the stage before outside delays. These are low-confidence engineering estimates, with no supplied deadline or budget. Re-estimate after the rule audit and the first migration. No parallel staffing or calendar promise is assumed.

**Waits** — Assume local source, Node, Chromium, disposable Android fixtures and the existing signing process are available when needed. No outside wait is assumed for local work. Record actual delays separately for missing rule access, unavailable emulator resources or phone connectivity. A device wait cannot stand in for verification. Automatic detection depends on the same receive folder in KDE Connect and ANDND.

| ID | Parent | Depth | Outcome | Needs | Window | Active hours | Status | Evidence or blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Define the supported wizard and fighter builds | — | W1 | 4–7 | complete | [Four examples](../evidence/characters/rules.log) |
| 1.2 | 1 | 2 | Give each character one saved identity | 1.1 | W2 | 4–7 | complete | [Identity and save rejection](../evidence/characters/party-archives.log) |
| 2.1 | 2 | 2 | Calculate ability and proficiency totals | 1.1 | W3 | 3–5 | complete | [Skill and save totals](../evidence/characters/rules.log) |
| 3.1 | 3 | 2 | Validate owned and equipped items | 1.1 1.2 2.1 | W4 | 4–7 | complete | [Ownership and equipment](../evidence/characters/rules.log) |
| 3.2 | 3 | 2 | Separate learned and prepared spells | 1.1 1.2 2.1 | W5 | 4–7 | complete | [Preparation and limits](../evidence/characters/rules.log) |
| 2.2 | 2 | 2 | Derive combat statistics | 1.1 2.1 3.1 3.2 | W6 | 3–6 | complete | [Level and kit profiles](../evidence/characters/combat.log) |
| 1.3 | 1 | 2 | Build a valid character draft | 1.2 2.1 2.2 3.1 3.2 | W7 | 3–6 | complete | [414 build combinations](../evidence/characters/rules.log) |
| 1.4 | 1 | 2 | Preserve the original wizard | 1.2 2.2 3.1 3.2 | W8 | 4–8 | complete | [36 archived checkpoints](../evidence/characters/party-archives.log) |
| 1.5 | 1 | 2 | Confirm a new hero on mobile | 1.3 1.4 | W9 | 4–8 | complete | [Confirm and cancel](../evidence/characters/new-ui.log) |
| 1 | root | 1 | Create or resume a hero | 1.1 1.2 1.3 1.4 1.5 | W10 | 2–4 | complete | [Creation and migration](../evidence/characters/checks.log) |
| 3.3 | 3 | 2 | Resolve actions by class | 1 2.2 3.1 3.2 | W11 | 4–7 | complete | [Class resource traces](../evidence/characters/combat-traces.json) |
| 2.3 | 2 | 2 | Read the sheet from play | 1 2.2 | W12 | 3–6 | complete | [Read-only sheets](../evidence/characters/matrix.log) |
| 2.4 | 2 | 2 | Use a skill in conversation | 1 2.1 2.3 | W13 | 3–6 | complete | [Miss, tie, pass and retries](../evidence/characters/party-archives.log) |
| 3.4 | 3 | 2 | Resume class actions without replaying costs | 1 3.3 | W14 | 5–10 | complete | [Interrupted actions](../evidence/characters/combat.log) |
| 3.5 | 3 | 2 | Show only usable class controls | 2.3 3.3 3.4 | W15 | 4–8 | complete | [Mobile combat](../evidence/characters/combat-ui.log) |
| 3 | root | 1 | Play the wolf encounter with either build | 3.1 3.2 3.3 3.4 3.5 1 | W16 | 3–6 | complete | [Both heroes won and reported](../evidence/characters/combat-ui.log) |
| 2.5 | 2 | 2 | Compare the sheet to actual outcomes | 2.3 2.4 3 | W17 | 3–5 | complete | [Cross-view comparison](../evidence/characters/matrix.log) |
| 2 | root | 1 | First playable test with two classes | 2.1 2.2 2.3 2.4 2.5 1 3 | W18 | 4–7 | complete | [Two class playthroughs](../evidence/characters/checks.log) |
| 4.1 | 4 | 2 | Define safe recovery points | 1 2 3 | W19 | 2–4 | complete | [Availability and cooldown](../evidence/characters/party-archives.log) |
| 4.4 | 4 | 2 | Earn one milestone | 1 2 3 | W20 | 2–4 | complete | [Single report award](../evidence/characters/party-archives.log) |
| 4.2 | 4 | 2 | Spend recovery dice on a short rest | 4.1 | W21 | 3–6 | complete | [Healing and recovery](../evidence/characters/new-ui.log) |
| 4.3 | 4 | 2 | Complete a long rest and prepare spells | 4.1 3.2 | W22 | 3–6 | complete | [Preparation on re-entry](../evidence/characters/new-ui.log) |
| 4.5 | 4 | 2 | Preview and apply a level gain | 4.4 2.2 3.2 | W23 | 5–10 | complete | [Level 6 encounter fixtures](../evidence/characters/combat.log) |
| 4 | root | 1 | Advance and recover without resetting the quest | 4.1 4.2 4.3 4.4 4.5 2 3 | W24 | 3–5 | complete | [Advancement and rests](../evidence/characters/checks.log) |
| 5.1 | 5 | 2 | Give a companion an independent record | 1 2 3 4 | W25 | 3–5 | complete | [Separate actor ownership](../evidence/characters/party-archives.log) |
| 5.2 | 5 | 2 | Recruit through the quest | 5.1 2.4 | W26 | 3–5 | complete | [Invitation and membership](../evidence/characters/new-ui.log) |
| 5.3 | 5 | 2 | Inspect both party sheets | 5.1 2.3 | W27 | 3–5 | complete | [Party sheets](../evidence/characters/ally-sheet.png) |
| 5.4 | 5 | 2 | Let a companion contribute to a check | 5.2 5.3 2.4 | W28 | 3–5 | complete | [Actor and roll](../evidence/characters/insight.png) |
| 5.5 | 5 | 2 | Carry the party through recovery and advancement | 5.2 5.3 4 | W29 | 3–6 | complete | [Roster eligibility](../evidence/characters/party-archives.log) |
| 5 | root | 1 | Keep a consistent party across sessions | 5.1 5.2 5.3 5.4 5.5 4 | W30 | 2–4 | complete | [Party and reloads](../evidence/characters/checks.log) |
| root | — | 0 | Characters and party in Bell Lane | 1 2 3 4 5 | W31 | 6–12 | complete | [Android](../evidence/characters/android.log) · [Delivery](../TESTING.md) · [Hashes](../ANDND-0.9-SHA256.txt) |

## 1 · Create or resume a hero

**Integration** — Proposed save integrator in W10 after all inputs pass. Allow 2–4 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4, 1.5.

Combine the draft, validation and migration paths with the existing quest writer. Start both classes from empty storage, cancel replacement of an old run and reopen an imported pending decision.

**Acceptance** — Pass when each fresh hero matches the review, cancellation preserves both slots and the old decision appears exactly once. Archive the creation, migration and reload comparison as the input to play tests.

### 1.1 · Define the supported wizard and fighter builds

- **Specific** — Write a 2014 5e support table for level 5 wizard and fighter builds and one level gain. Cover origin, background, class choices, equipment, proficiency, HP, spell preparation, class uses and recovery. Mark unsupported features explicitly.
- **Measurable** — Independently work out both starting sheets and both next levels. Each allowed choice has a rule reference, expected numbers and a legal continuation. Record all four examples and any legacy differences.
- **Achievable** — Proposed rules editor using the current wizard constants, spell list and the 2014 rule references in the build guide. **Provisional** — Check the class and recovery sources before enabling any choice. No prerequisites.
- **Relevant** — Creation needs playable choices and a checkable standard for every consumer.
- **Time-bound** — W1, at implementation start. Allow 4–7 active hours through verification.
- **Execution** — Check source access first. Verify the proposed scope against the 2014 rules, count eligible spells and enumerate legal choices. Resolve any catalogue gaps before freezing fixtures.

### 1.2 · Give each character one saved identity

- **Specific** — Define versioned JSON for the hero, actor table, party membership, owned resources, effects and pending choices inside the existing quest. Validate actor references, run IDs, revision and receipt ownership.
- **Measurable** — Round-trip a hero and a second actor through both generations. Reject duplicate IDs, unknown owners, missing references and stale revisions without changing the last valid bytes. Record diffs and rejection reasons.
- **Achievable** — Proposed save developer using BellSave, BellDisk and synthetic quest frames. Requires 1.1.
- **Relevant** — Every new hero needs a durable identity that later systems can reference safely.
- **Time-bound** — W2, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Extend validation and readback on a copy. Simulate a torn write, corrupt one slot and then both. Fail safely when neither can be trusted.

### 1.3 · Build a valid character draft

- **Specific** — Build an uncommitted draft from name, class, origin and background choices, scores, skills, kit and any applicable spells. Return a validated candidate or field-level errors.
- **Measurable** — Build both examples and change class midway. Require matching actor data, no leftover wizard choices on the fighter and no writes for rejected names, invalid arrays or missing picks. Record draft snapshots.
- **Achievable** — Proposed character developer using the actor schema and supported choices. Requires 1.2, 2.1, 2.2, 3.1, 3.2.
- **Relevant** — The player should see a usable build and understand what still needs a choice.
- **Time-bound** — W7, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Apply defaults, clear invalidated selections and show the derived preview. Test class changes and edited drafts against the fixtures.

### 1.4 · Preserve the original wizard

- **Specific** — Translate version 1 saves into a stable legacy wizard, retaining the current quest, HP, slots, spell usage, seed, receipts, pending reactions and combat snapshots. Record defaults for fields absent in the old game.
- **Measurable** — Compare street, dialogue, detour, result, spell preview and Shield saves on both sides of migration. Require identical decisions, resources and draws, including a second load. Record before and after data and a failed migration with recoverable originals.
- **Achievable** — Proposed save developer using the archived APKs and the existing replay tests to capture fresh disposable 0.6 and 0.7 quest fixtures. Requires 1.2, 2.2, 3.1, 3.2.
- **Relevant** — Existing players must continue at the same decision without creating a new character.
- **Time-bound** — W8, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Version the decoder, convert in memory and validate before committing to the alternate slot. Keep a legacy rules profile wherever a new default would alter a pending outcome.

### 1.5 · Confirm a new hero on mobile

- **Specific** — Open creation on a fresh install or an explicit new quest. Provide defaults, editable choices, a final summary and one confirmed commit. Resume any existing run automatically.
- **Measurable** — On a narrow phone and in landscape, go back, cancel, rotate, close before confirming and double-tap confirm. Require an intact prior run or exactly one new run with the reviewed hero. Record screenshots and revision counts.
- **Achievable** — Proposed interface developer using Bell UI, the draft builder and touch browser tests. Requires 1.3, 1.4.
- **Relevant** — Starting or replacing a quest must be a deliberate, reversible choice until confirmation.
- **Time-bound** — W9, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Wire the existing New quest entry. Persist the new run and hero together. Test denied writes and verify no hidden practice path returns.

## 2 · First playable test with two classes

**Integration** — Proposed playtest integrator in W18 after all inputs pass. Allow 4–7 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 2.5, 1, 3.

Combine the sheet, calculation functions and dialogue with the two playable builds. Run Bell Lane offline for each, including a force-stop, both trail routes across runs and an upgrade from the old wizard.

**Acceptance** — Pass when the matrix agrees, the legacy Shield prompt uses its original draw and both classes can finish with no unrelated screens. Archive browser and emulator reports, then apply the release procedure below for this first test.

### 2.1 · Calculate ability and proficiency totals

- **Specific** — Implement a pure function for six ability modifiers, proficiency bonus, skill checks and saving throws. Keep the source of each bonus visible to the sheet and dialogue.
- **Measurable** — Compare every total to the worked examples. Include a negative modifier, odd score, trained and untrained skills and duplicate proficiency sources. Save the expected and actual breakdowns with zero differences.
- **Achievable** — Proposed rules developer using Node and the four worked sheets. Requires 1.1.
- **Relevant** — The sheet must explain the exact modifier used for a check.
- **Time-bound** — W3, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Translate the rule table into functions. Run boundary fixtures, vary a single score and verify only affected totals change.

### 2.2 · Derive combat statistics

- **Specific** — Produce a shared read-only profile of HP cap, armor class, speed, attack bonuses, damage terms, spell difficulty, resource limits and applicable class features.
- **Measurable** — Compare both classes at both levels against independently calculated stats. Swap one kit and one ability score. Record a zero-difference report and prove recomputation never restores spent resources.
- **Achievable** — Proposed rules developer using worked sheets, equipment and spell inputs. Requires 1.1, 2.1, 3.1, 3.2.
- **Relevant** — Sheet values must drive the encounter without fixed wizard assumptions.
- **Time-bound** — W6, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Compose the providers. Distinguish current resources from limits. Test changes of armor, levels and modifiers on injured characters.

### 2.3 · Read the sheet from play

- **Specific** — Open one sheet from the hero readout in the street and on the board. Show identity, abilities, skill and save totals, HP, defenses, gear, features and relevant spell resources. Keep it read-only during encounters.
- **Measurable** — Compare visible values for both classes to the saved profile at 320 and 390 pixels wide and in landscape. Verify scrolling, Back and rotation return to the same choice without spending anything. Save screenshots and field diffs.
- **Achievable** — Proposed interface developer using the hero readout, Bell UI and Playwright. Requires 1, 2.2.
- **Relevant** — Players need a concise way to check their build without adding unrelated menus.
- **Time-bound** — W12, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Reuse the current panel interaction. Test long names, depleted resources, overflow and closing during a pending choice.

### 2.4 · Use a skill in conversation

- **Specific** — Add one optional, scripted skill check to Mara’s conversation. Show the acting hero and modifier, persist the result, and let either outcome continue to the trail.
- **Measurable** — Force a pass, a miss and a tie at the difficulty. Check each displayed total against the sheet formula. Repeat the request and reload in dialogue. Require one roll, one result and no early quest report. Save transcripts with receipts.
- **Achievable** — Proposed quest developer using Mara’s dialogue commands and the campaign die stream. Requires 1, 2.1, 2.3.
- **Relevant** — The sheet must govern decisions outside combat while preserving both routes.
- **Time-bound** — W13, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Choose a nonessential clue and record its difficulty. Commit the draw and clue together. Exercise the button and any accepted typed equivalent.

### 2.5 · Compare the sheet to actual outcomes

- **Specific** — Build a regression matrix for sheet, conversation, combat bar, journal and restored hero. Include equipment changes, spent class resources, skill checks and a pending reaction.
- **Measurable** — Compare each displayed modifier, resource, available action and resolved roll to its independent expectation. Require zero unexplained differences for both builds and a detected failure when a test fixture lies about one bonus. Save the matrix.
- **Achievable** — Proposed test developer using independent worked examples, journal, dialogue and battle traces. Requires 2.3, 2.4, 3.
- **Relevant** — A matching display and outcome is the core proof that one sheet controls play.
- **Time-bound** — W17, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Capture each view before and after a reload. Compare normalized state and visible labels, perturb one value in a disposable test and rerun clean.

## 3 · Play the wolf encounter with either build

**Integration** — Proposed combat integrator in W16 after all inputs pass. Allow 3–6 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 3.5, 1.

Join inventory, preparations, legality, battle restoration and touch controls. Play an equipped fighter and a prepared wizard from the street to the result, with an interruption and a withdrawal.

**Acceptance** — Pass when every committed cost matches its preview, saved attack and reaction prompts resume, and both builds can still bypass the wolf. Preserve action logs and before and after snapshots for the sheet comparison.

### 3.1 · Validate owned and equipped items

- **Specific** — Define a small catalogue for the two starting kits. Give each item an ID and owner. Derive equipment contributions and supply legal equip and unequip commands on the street.
- **Measurable** — Switch between valid kits and verify item counts, equipped IDs and contributions after reload. Reject conflicting hand use, another actor’s item and a mid-fight swap with unchanged bytes. Save transition traces.
- **Achievable** — Proposed inventory developer using actor fixtures and Node. Requires 1.1, 1.2, 2.1.
- **Relevant** — Gear must affect the correct hero and remain consistent after a restart.
- **Time-bound** — W4, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Map kit options to actor data. Validate changes before commit. Replay each change twice and compare inventories.

### 3.2 · Separate learned and prepared spells

- **Specific** — Adapt the existing list to read known spells, cantrips, prepared IDs, slot maxima and current slots per actor. Expose preparation validation for creation and rest.
- **Measurable** — Load each wizard example and compare eligibility and slots to its fixture. Reject unknown or excess preparations, preserve cantrips and distinguish spent slots from unavailable spells. A fighter receives no wizard actions. Save the eligibility matrix.
- **Achievable** — Proposed spell developer using SpellData, SpellPractice and the rule fixtures. Requires 1.1, 1.2, 2.1.
- **Relevant** — Spell choices need to follow the character through creation, combat and rest.
- **Time-bound** — W5, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Compare the catalogue with 1.1. Add only required supported entries. Split preference data from costs and rerun sorting and filtering tests.

### 3.3 · Resolve actions by class

- **Specific** — Expose the legal actions, targets, costs and outcomes for each build on the existing hex grid. Cover the fighter’s attack sequence and supported limited features alongside wizard casting and shared movement.
- **Measurable** — Use fixed draws for hit, miss, critical result, invalid target, spent action and a partial attack sequence. Match the fixture amounts and reject unaffordable or wrong-class choices without a draw. Save action and resource traces.
- **Achievable** — Proposed combat developer using WolfRules and the two created heroes. Requires 1, 2.2, 3.1, 3.2.
- **Relevant** — Choosing a different class must change real decisions in the same encounter.
- **Time-bound** — W11, after prerequisites clear. Allow 4–7 active hours through verification.
- **Execution** — Replace wizard-only eligibility checks with actor rules. Feed the same profile to preview and resolution. Compare the resulting draw count and available actions.

### 3.4 · Resume class actions without replaying costs

- **Specific** — Persist acting ID, remaining attacks, reactions, prepared spell targets, pending choices and resource costs. Replace hardcoded wizard checks in the board validator and preserve the legacy pending attack.
- **Measurable** — Interrupt a fighter between attacks, a wizard at Shield and either actor after spending a feature. Compare to uninterrupted play through withdrawal and return. Require identical HP, slots, uses, rolls, positions and next actions. Save replay diffs.
- **Achievable** — Proposed combat developer using WolfDuel snapshots and BellQuest receipts. Requires 1, 3.3.
- **Relevant** — Equipment and spell choices only matter if a restart keeps their exact cost.
- **Time-bound** — W14, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Bind encounter state to the actor and validate every projection. Reconstruct pending actions from prior draws, test duplicate requests and reject mismatched snapshots.

### 3.5 · Show only usable class controls

- **Specific** — Connect equipment selection on the street and class-specific actions in battle. Show cost, target and preview before commitment. Retain sorting and filtering for prepared wizard spells and explain unavailable choices.
- **Measurable** — Use touch to change a kit, attack as a fighter and cast as a wizard. Verify fighter screens omit wizard controls, cancel costs nothing, and switching filters never changes a preparation or cost. Save screenshots and before and after state.
- **Achievable** — Proposed interface developer using the combat bar, spell drawer and touch tests. Requires 2.3, 3.3, 3.4.
- **Relevant** — Both builds must be playable using the existing small-screen layout.
- **Time-bound** — W15, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Connect buttons to the legal-action list. Test Back, empty selections, rotation, movement and withdrawing from either build.

## 4 · Advance and recover without resetting the quest

**Integration** — Proposed progression integrator in W24 after all inputs pass. Allow 3–5 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 4.5, 2, 3.

Combine the rest clock, short and long recovery, report award and advancement. For each class withdraw injured, rest, finish the quest, level and reopen the app. Also test a migrated completed quest.

**Acceptance** — Pass when all resources, time, report flags and earned choices match the expected ledger, repeated inputs cause no second award and restored actions match the new sheet. Archive replay and mobile results.

### 4.1 · Define safe recovery points

- **Specific** — Add a minimal saved elapsed-time counter, rest history and eligibility function for a safe Bell Lane stop. Reject rests while walking, defeated, on the board or awaiting a decision.
- **Measurable** — Check each scene and the instants before, at and after the allowed interval. Cancellation and reopening must never advance time. Save the eligibility table and unchanged-state checks.
- **Achievable** — Proposed quest developer using the scene list, clock fields and 1.1 recovery table. Requires 1, 2, 3.
- **Relevant** — Recovering resources must be an intentional action with consistent timing.
- **Time-bound** — W19, after prerequisites clear. Allow 2–4 active hours through verification.
- **Execution** — Choose the street stop, model game time independently of the device clock, validate boundary inputs and expose a reason for each refusal.

### 4.2 · Spend recovery dice on a short rest

- **Specific** — Offer the supported short-rest choices at the safe stop. Track remaining Hit Dice, healing, eligible feature refreshes and wizard recovery choices in a saved transaction.
- **Measurable** — Use seeded injured, healthy, exhausted and capped cases for both heroes. Match the rule table, preserve unrelated resources and prove reload or a repeated request cannot reroll a die. Save the draw and resource ledger.
- **Achievable** — Proposed rules developer using the recovery table and the saved die stream. Requires 4.1.
- **Relevant** — A player needs a controlled way to recover between attempts.
- **Time-bound** — W21, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Preview eligible choices. Commit each draw before displaying it and restore any unfinished choice. Complete the time change and refreshes exactly once.

### 4.3 · Complete a long rest and prepare spells

- **Specific** — Complete an eligible long rest with the class-specific resource changes in 1.1. Allow a wizard to review and change preparations on the resulting sheet.
- **Measurable** — Compare both injured builds with precomputed recovery values. Test the cooldown, interrupted preparation, invalid selection and duplicate confirmation. Require the correct elapsed time, no extra refresh and a matching spell drawer on return. Save resource diffs.
- **Achievable** — Proposed rules developer using the rest clock, preparation validator and class limits. Requires 4.1, 3.2.
- **Relevant** — The player should be able to prepare for the next attempt without resetting the quest.
- **Time-bound** — W22, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Apply a single recovery receipt. Persist any preparation choice separately from the completed rest. Reopen and compare the board to the sheet.

### 4.4 · Earn one milestone

- **Specific** — Grant one pending advancement for completing the report to Mara by either route. Key the award to the run and event. Keep a path to claim it on an imported completed quest.
- **Measurable** — Report after victory, detour and deferred dialogue. Revisit, repeat and reload the command. Require one award per completed run and none for withdrawal, defeat or unreported discovery. Save the award ledger and journal diff.
- **Achievable** — Proposed quest developer using BellQuest report receipts and the journal. Requires 1, 2, 3.
- **Relevant** — Players should be able to advance without being forced to fight or repeat a finished quest.
- **Time-bound** — W20, after prerequisites clear. Allow 2–4 active hours through verification.
- **Execution** — Attach eligibility to the report transition. Reconcile older completed runs on first read. Verify duplicate and stale commands cannot change the award.

### 4.5 · Preview and apply a level gain

- **Specific** — Offer a preview of the next level, including supported class choices, HP, proficiencies, gear dependencies, spell options, limits and remaining uses. Commit accepted choices and consume the milestone together.
- **Measurable** — Level both classes, cancel once and interrupt before and after confirmation. Require both next-level fixtures to match, preserve injuries and spent uses according to 1.1, and reject a second claim. Save per-field diffs and receipts.
- **Achievable** — Proposed character developer using the milestone receipt, four worked sheets and creation validators. Requires 4.4, 2.2, 3.2.
- **Relevant** — Advancement must change meaningful capabilities without granting an unintended rest.
- **Time-bound** — W23, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Build a candidate, show deltas and validate all dependent picks. Compare the recalculated sheet and legal-action list in a disposable post-level encounter.

## 5 · Keep a consistent party across sessions

**Integration** — Proposed party integrator in W30 after all inputs pass. Allow 2–4 active hours including verification. Requires 5.1, 5.2, 5.3, 5.4, 5.5, 4.

Join recruitment, the roster, sheet inspection, skill choice and progression. Compare a solo run with a recruited run, including waiting, rejoining, rest and a force-stop between advancement choices.

**Acceptance** — Pass when roster, ownership, actor-specific rolls, awards and remaining choices match uninterrupted runs. Record a two-actor fixture for stage 3 with no second turn enabled in this build.

### 5.1 · Give a companion an independent record

- **Specific** — Define one original companion using a supported build, a stable ID, recruitment state and a roster separate from the acting hero. Specify who may receive rewards or rest at each membership change.
- **Measurable** — Round-trip invited, active and waiting records. Reject duplicate IDs, a missing leader and shared inventory references. Mutating companion fixtures must leave hero data unchanged. Save serialized examples and membership rules.
- **Achievable** — Proposed party developer using the actor schema and validated starter builds. Requires 1, 2, 3, 4.
- **Relevant** — A companion needs an enduring identity before any interaction can refer to them.
- **Time-bound** — W25, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Document the proposed party policy, instantiate a separate actor and enforce one active companion in this test. Check removal and rejoining against the same ID.

### 5.2 · Recruit through the quest

- **Specific** — Offer one optional introduction before speaking with Mara. Keep the invitation available until entering the trail. Support decline, recruit, wait and rejoin at the safe stop. Record the decision in the quest journal without blocking solo play.
- **Measurable** — Exercise every choice, duplicate taps and a restart at the invitation. Require at most one active companion, one entry per real change and unchanged quest and report options for a solo hero. Save transcripts and roster snapshots.
- **Achievable** — Proposed quest developer using Bell Lane dialogue and the party record. Requires 5.1, 2.4.
- **Relevant** — Recruitment must be understandable and optional within the current scenario.
- **Time-bound** — W26, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Add contextual dialogue only when eligible. Use existing command receipts and verify later rejoining restores the same actor.

### 5.3 · Inspect both party sheets

- **Specific** — Add companion selection inside the existing sheet when recruited. Label whose values are shown, show their kit and resources and keep the controlled hero unmistakable.
- **Measurable** — Switch sheets after changing hero gear and spending a resource. Verify both sets of values after rotation, Back, reload and waiting. Require no ownership leak and no selector in a fresh solo run. Save screenshots and resource diffs.
- **Achievable** — Proposed interface developer using the sheet controls and per-actor gear model. Requires 5.1, 2.3.
- **Relevant** — Players need to know which character owns a choice and what it costs.
- **Time-bound** — W27, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Bind inspection to actor ID. Clear invalid selections on membership changes. Test identical display names and ensure reading another sheet never changes who acts.

### 5.4 · Let a companion contribute to a check

- **Specific** — Offer the recruited companion as the actor for the optional conversation check. Persist their ID and modifier on the result. Keep the wolf duel explicitly solo with a clear explanation.
- **Measurable** — Run the same scripted check as each eligible actor in separate saves. Require the selected total and one draw, prohibit a second attempt by switching actors, and hide the choice for a waiting companion. Save check receipts and board actor lists.
- **Achievable** — Proposed quest developer using the shared check resolver and active roster. Requires 5.2, 5.3, 2.4.
- **Relevant** — Party membership should affect play before multi-actor combat arrives.
- **Time-bound** — W28, after prerequisites clear. Allow 3–5 active hours through verification.
- **Execution** — Filter by eligibility and show who will roll. Resolve through the existing check. Verify the hero still takes the solo turn and no companion resource is consumed by it.

### 5.5 · Carry the party through recovery and advancement

- **Specific** — Apply recovery and advancement to eligible members using the same character rules. Persist member-specific costs, pending choices and historical eligibility so switching membership cannot duplicate rewards.
- **Measurable** — Run active and waiting cases through both rests, a milestone, a forced close between member choices and rejoining. Match the membership policy for each actor, retain distinct inventories and block repeated grants. Save per-actor ledgers.
- **Achievable** — Proposed party developer using the membership policy, rest ledger and milestone receipts. Requires 5.2, 5.3, 4.
- **Relevant** — Progression should keep a recruited party coherent across sessions.
- **Time-bound** — W29, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Snapshot eligible IDs at each event. Apply per-actor receipts, resume unfinished picks and compare against a continuous run.

## root · Characters and party in Bell Lane

**Integration** — Proposed release integrator in W31 after all inputs pass. Allow 6–12 active hours including verification. Requires 1, 2, 3, 4, 5.

Run the full offline browser and Android suite with both classes and solo and recruited variants. Compare an old pending Shield upgrade, an interrupted advancement and a fresh install. Verify each resulting sheet against dialogue, legal battle actions and the journal, using a disposable encounter for the post-report levels.

**Acceptance** — Pass when all five integrations have current evidence, zero unexplained state differences remain and the signed build contains only the active test. Execute the documented release procedure, record the APK and HTML hashes and actual delivery status. Keep phone receipt open unless independently confirmed.

## Release and continuation

- At every finished playable update run the relevant rules, browser, migration, storage and disposable Android checks, including `bash tests/independent.sh --browser`. Validate the current scope in the compiled build. Follow [Android delivery](../android/README.md), increase both manifest versions before testing the candidate, retain the package, keys and signer, and run `bash android/release.sh` once after tests pass. Keep private files out of archives. Record verified, submitted or blocked separately from installed. Investigate an existing submission before retrying.
- **Current state** — All 25 tasks and six integrations passed for 0.9. Both the [browser](../evidence/characters/checks.log) and [offline Android](../evidence/characters/android.log) runs exercised the released game bytes. The Android upgrade restored a pending Shield, then a fighter and recruited wizard finished the quest and claimed separate level gains through process stops. The clean install finished with a solo wizard. The release used the 0.8 signing certificate. KDE Connect accepted one share. Joey confirmed the automatic banner and played the fighter on his phone. [Player feedback](../TESTING.md) identified the solo encounter as the main limit on the companion’s usefulness. The proposed first stage 3 test gives the player control of both party members.
- **Resume** — Read this record, reconcile evidence with the actual files and run `python3 -B tests/characters-tree.py`. The check validates the document only. Maintain one status per row using `planned`, `ready`, `in_progress`, `blocked`, `awaiting_verification` or `complete`. Record a blocker and its resolution condition or the actual evidence path in the last column. A parent needs its own passing integration evidence.
- **Revision history** — Revision 1 established the stage 2 IDs. Revision 2 implemented the same 31 nodes and preserved all IDs. Preserve IDs on later edits, map replacements and reopen affected dependencies whenever rules, save semantics or test assumptions change. Update estimates and the current state at each meaningful checkpoint.
