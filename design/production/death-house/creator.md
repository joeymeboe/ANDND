# C · Build both adventurers for Death House

[Coordination](README.md) · Revision 1 · Active · Brain Tree 3×2

**Goal.** Create two legal level 1 characters on the phone, play their chosen abilities through an offline decision, and resume each sheet under the same rules. Three branches separate the rules, phone editing and actual party behavior. Two levels give nine SMART tasks and four integration checks. All 13 records are expanded. The project root here accepts the creator against disposable sessions. The combined Death House playthrough belongs to the [coordinated plan](README.md).

**Starting point.** Keep [#01](../01.md) and the [0.41 tests](../../../evidence/production/01/campaign41.md) as evidence for the current roster in 0.42. [Characters.creator](../../../game/characters.js) allows Human Fighter, Rogue and Wizard, seven background skill pairs, four ability methods, limited kits and one Wizard per party. The [reader](../../../campaign/dm-session40.cjs) pins three class IDs. The [host](../../../campaign/session-desktop40.cjs) selects the saved edition. [Concentration](../../../game/square.js) still has a shared field. No prior pass proves the expanded roster works.

**Coverage.** Implement the nonvisual parts of the [phone checklist](../phone-builder.md) and rows 1–3 of the [editor split](../creator41.md) for both slots. Use the 2014 core rules. Track Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock and Wizard. Track Dragonborn, Dwarf, Elf, Gnome, Half-Elf, Half-Orc, Halfling, Human and Tiefling with their applicable subraces and starting variants. Include every core starting background and its permitted customization, all granted and selected options, and every required level 1 class or subclass decision. Check optional rules against the campaign policy at 1.1. Include any option required by an enabled variant, including its starting feat. Record disputed options separately and keep the affected coverage open until resolved.

**Boundary.** C supplies the starting sheet to progression P. P owns subsequent awards and level changes. Keep portraits, model selection, detailed appearance, external imports, advanced multiclassing and regional play deferred. No forced picture, optional service, paid request, personal save, live device test or player approval is needed here. Use public, fictitious fixtures. Keep source text and private records outside shared output.

**Interface.** Extend the [current editor interface](../creator41.md#ui-contract) with an explicit new edition. At 1.1 publish named JSON examples of choices for `hero` and `ally`, rules revision, field IDs, prerequisites, allowed options and counts, grants, missing or invalid selections, and expected derived sheets. Put stable IDs on rules, features and items. Keep rolled evidence, the actor ID and original edition when reopening. The phone submits choices only. The desktop rebuilds values and rejects mismatches. These are proposed fields until 1.1 publishes the contract. Chat 2 uses samples without waiting for complete rules. Chat 1 owns shared runtime and proposes any new campaign reader change to Chat 3 for the combined build.

## Execution schedule

Provisional active effort is **102–247 hours**, including **14–32 hours** of integration. Work through W8 accounts for **66–153 hours**. Chat 2 owns 1.3 and branch 2, totaling 44–100 hours. Chat 1 owns all other rows, totaling 58–147 hours. Windows label work packages. Only Needs columns impose order. Start W1 and W5 in parallel when development is authorized. W6 can use W1 samples before W4. Use the [shared schedule](README.md) for competition with other trees. These low-confidence estimates exclude external waits. Re-estimate at W1 and after the first class family by counting missing mechanics, supported effects and evidence gaps. The reset is a scope checkpoint. Elapsed delivery depends on coverage, source questions and competing assignments.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Versioned roster and coverage matrix | — | W1 | 4–8 | complete | [Roster and fixtures](../../../evidence/production/death-house/roster43.md) |
| 1.2 | 1 | 2 | Origins, training, scores and equipment | 1.1 | W2 | 14–35 | complete | [Origin and gear](../../../evidence/production/death-house/integration43.md) |
| 1.3 | 1 | 2 | Class features and spell choices | 1.1 | W3 | 22–52 | complete | [Class checks](../../../evidence/production/death-house/classes43.md) |
| 1 | root | 1 | Derive the starting sheet | 1.1 1.2 1.3 | W4 | 4–10 | complete | [Starting profiles](../../../evidence/production/death-house/integration43.md) |
| 2.1 | 2 | 2 | Independent hero and companion editors | — | W5 | 4–8 | complete | [Editor trace](../../../evidence/production/death-house/creator-ui43.md) |
| 2.2 | 2 | 2 | Dependent controls and corrections | 1.1 2.1 | W6 | 10–22 | complete | [Editor and controls](../../../evidence/production/death-house/creator-ui43.md) |
| 2.3 | 2 | 2 | Party review and interrupted edits | 2.2 | W7 | 5–12 | complete | [Editor and controls](../../../evidence/production/death-house/creator-ui43.md) |
| 2 | root | 1 | Exercise the compact phone flow | 2.1 2.2 2.3 | W8 | 3–6 | complete | [Editor and controls](../../../evidence/production/death-house/creator-ui43.md) |
| 3.1 | 3 | 2 | Independent actions and resources | 1 | W9 | 16–44 | in_progress | [Original checks](../../../evidence/production/death-house/paired5.md) · [147 effects reconciled, Color Spray staged](../../../evidence/production/death-house/creator5/receipt.md#c31--actions-and-resources) |
| 3.2 | 3 | 2 | Edition-aware start and resume | 1 2 | W10 | 8–20 | complete | [Paired reader](../../../evidence/production/death-house/integration43.md) |
| 3.3 | 3 | 2 | Verify the expanded party matrix | 3.1 3.2 | W11 | 5–14 | planned | [144 pair and 288 role checks passed, 55 selections held](../../../evidence/production/death-house/creator5/receipt.md#c33--options-and-party-pairs) |
| 3 | root | 1 | Confirm party behavior across restart | 3.1 3.2 3.3 | W12 | 4–9 | planned | [17 cold reads and 10 refused retries passed before acceptance](../../../evidence/production/death-house/creator5/receipt.md#c3--restart) |
| root | — | 0 | Deliver the offline creator for integration | 1 2 3 | W13 | 3–7 | planned | [Staged candidate and remaining requirements](../../../evidence/production/death-house/creator5/receipt.md#croot--handoff) |

## Work records

### 1.1 · Versioned roster and coverage matrix

- **Specific** — Compare the core roster above against the existing creator. Publish the new edition, stable actor and option IDs, field dependencies, two sample drafts, expected sheets and a per-option index for Chat 2 and P.
- **Measurable** — Compare the index to the reviewed sources. Record all 12 classes, nine race families, subraces, backgrounds, variants, level 1 feature and spell choices with a source reference, applicability, implementation state and test target. Validate one legal and one rejected change for each actor in the examples.
- **Achievable** — Chat 1 using [the coverage tests](../../../tests/production-creator41.cjs), [#02](../02.md) and the local 2014 references. No prerequisites. Provisional optional rules require a source or recorded policy decision. Flag unresolved choices and investigate each gap.
- **Relevant** — This fixes the denominator for branch 1 and gives both downstream owners usable examples on the first handoff.
- **Time-bound** — Start at implementation start. Finish in W1, provisionally 4–8 active hours including review.
- **Execution** — Inventory each choice, identify unsupported actions, separate legacy behavior, check sample consistency, publish the revision and revise effort per family.

### 1.2 · Origins, training, scores and equipment

- **Specific** — Implement rule-driven race traits and subraces, background features, replacements, languages, tools, skills, ability adjustments and starting inventory. Account for class and background equipment, packs, selectable items, starting funds and purchases.
- **Measurable** — For each grant family compare an eligible build and a conflicting edit against independent expected totals. Record the base, adjustment, score, modifier, proficiencies and item ledger. Reject duplicate grants, excess purchases and simultaneous alternative packages. Confirm all four score methods preserve assignments and roll evidence.
- **Achievable** — Chat 1 using [score evidence](../../../evidence/production/01/scores41.md), [#04](../04.md), inventory rules and the W1 index. Requires 1.1.
- **Relevant** — Branch 1 needs a single origin for every bonus, item and proficiency before a class can rely on it.
- **Time-bound** — Start after prerequisites clear. Finish in W2, provisionally 14–35 active hours including checks.
- **Execution** — Trace grants to option IDs, apply legal replacements, compute the carried load, speed, currency and armor effects, then compare before and after changing a parent choice.

### 1.3 · Class features and spell choices

- **Specific** — Encode the level 1 choices and grants per class, including eligible subclass, style, Expertise, training, resource limits, casting ability, cantrips, learned spells, spellbook, preparation and slots. Supply action and effect IDs to branch 3.
- **Measurable** — Build one witness per indexed selection and compare the resulting feature, resource and casting lists to expected values. Reject a missing required decision, wrong list, excess choice or premature subclass. Save the option coverage and rejection report.
- **Achievable** — Chat 2 using [#03](../03.md), the existing creator and W1 input fixtures. Requires 1.1. Provisional effect coverage is resolved by matching every required option to an executable effect in W9.
- **Relevant** — The class must determine the sheet and the required choices that the editor requests.
- **Time-bound** — Start after prerequisites clear. Finish in W3, provisionally 22–52 active hours including checks.
- **Execution** — Group the index by feature and casting mechanism. Deliver a standalone choice catalog and example builds by class family as each is verified. Chat 1 consumes these in W4 and implements actual effects in W9. Keep unverified classes out of play.

## 1 · Derive the starting sheet

**Integration** — Chat 1 in W4, 4–10 active hours. Requires 1.1, 1.2, 1.3. Compose origins, grants and class rules for both actor IDs. Compare the phone preview and independent desktop reconstruction using the same source choices.

**Acceptance** — Pass when the coverage matrix has an expected sheet per legal option, every required choice is enforced and both sides agree on HP, saves, skills, AC, speed, initiative, carried load, attacks, resources and spell details. Record the revision, totals and rejected inputs.

### 2.1 · Independent hero and companion editors

- **Specific** — Build the compact themed two-member flow from the [current editor](../../../game/creator-ui.js), [stylesheet](../../../game/creator.css) and [layout study](../../../renders/compact-builder/README.md). Use current drafts and simulated extra choices. Keep only nonvisual controls.
- **Measurable** — At 320 and 390 pixels and enlarged text, change roles, use Back and reopen each draft. Capture the active field, values and focus. Pass when each editor returns to its caller, both characters remain distinct, primary actions stay reachable and no controls are clipped.
- **Achievable** — Chat 2 using [the isolated editor harness](../../../tests/production-creator-ui41.cjs) and disposable HTML. No prerequisites.
- **Relevant** — Branch 2 can establish usable phone navigation while Chat 1 inventories the roster.
- **Time-bound** — Start at implementation start. Finish in W5, provisionally 4–8 active hours including checks.
- **Execution** — Separate the two draft states, fit the compact controls, exercise nested Back behavior and preserve the exact selected actor.

### 2.2 · Dependent controls and corrections

- **Specific** — Bind the W1 examples to race, subrace, class, background, subclass, abilities, skills, tools, languages, class features, spell and gear controls. Include optional personality, ideals, bonds, flaws and alignment. Expose only applicable sections and itemize included grants.
- **Measurable** — Change each parent in the mocked drafts. Capture visible controls and corrected values. Pass when valid choices and dice persist, conflicts show a reason and a direct correction, required counts are visible and all affected totals match the fixture.
- **Achievable** — Chat 2 using the W1 example provider and W5 phone flow. Requires 1.1, 2.1. Production rules can follow when W10 connects both sides.
- **Relevant** — A player should see the real cost of a choice and know which decisions remain in branch 2.
- **Time-bound** — Start after prerequisites clear. Finish in W6, provisionally 10–22 active hours including checks.
- **Execution** — Render by option ID, distinguish grants and selections, expose the four score methods, test changes in both directions and surface unsupported content without allowing invalid play.

### 2.3 · Party review and interrupted edits

- **Specific** — Review both sheets with links to missing or conflicting choices. Preserve drafts through pairing cancellation and failed validation, and recover explicitly saved drafts after restart.
- **Measurable** — Interrupt each simulated start before commitment and compare the two actors on return. Record draft values and submission counts. Require no silent rerolls, party swaps, duplicate starts or changes to earlier saves. Show the exact unresolved field for each refusal.
- **Achievable** — Chat 2 using the isolated phone harness and [session flow](../../../game/session-ui.js) as a reference. Requires 2.2.
- **Relevant** — Branch 2 must protect edits so a lost connection does not cost the player either character.
- **Time-bound** — Start after prerequisites clear. Finish in W7, provisionally 5–12 active hours including checks.
- **Execution** — Preview derived values, follow each correction link, compare both roles, test a failed link, then reopen an explicit save in an isolated browser context.

## 2 · Exercise the compact phone flow

**Integration** — Chat 2 in W8, 3–6 active hours. Requires 2.1, 2.2, 2.3. Assemble the scoped UI and submit both fixtures to a fake receiver. Hand the UI, field mapping and browser evidence to Chat 1.

**Acceptance** — Pass when both phone widths allow a complete edit, correction, review and deliberate start with the exact expected two drafts and no derived or cosmetic state in the request. Capture the outgoing public fixture and review screens.

### 3.1 · Independent actions and resources

- **Specific** — Connect new sheet features to legal local checks, equipment, combat actions and effects. Bind costs, targets, durations, concentration, rest recovery and turn ownership to stable actor IDs. Support two casters, including two Wizards.
- **Measurable** — Exercise each indexed mechanical effect from its owning actor and check a rejected use. With two simultaneous casters, interrupt or replace one effect and verify only its owner's state changes as specified. Record per-actor actions, resources, duration and replay comparisons.
- **Achievable** — Chat 1 using [the existing tactical state](../../../game/square.js), [#03](../03.md) and the W4 sheet fixtures. Requires 1.
- **Relevant** — Selection is meaningful only when the chosen ability works for its actual owner in the party.
- **Time-bound** — Start after prerequisites clear. Finish in W9, provisionally 16–44 active hours including checks.
- **Execution** — Identify single-owner assumptions, implement effects by family, verify overlap, damage, cancellation and rest, and remove the single-Wizard restriction only for the verified edition. Preserve older replay behavior.

### 3.2 · Edition-aware start and resume

- **Specific** — Connect editor submissions, area validation, actor reconstruction, journal edition and paired response on a disposable session. Prepare a matching reader adapter proposal for Chat 3. Retain earlier 0.40 and 0.41/0.42 visits, drafts and bookmarks.
- **Measurable** — Open old and new fixtures side by side, interrupt a response and cold resume. Require matching actor IDs, sheets and next decision, a single commit, unchanged older records and rejection of unknown revisions or forged totals. Capture the comparison and exact adapter inputs.
- **Achievable** — Chat 1 using [the host](../../../campaign/session-desktop40.cjs), [the paired fixture](../../../tests/production-session40.cjs) and a public test reader. Requires 1, 2. Use the isolated adapter until the combined campaign check.
- **Relevant** — Branch 3 must keep the selected party under its original rules when play resumes.
- **Time-bound** — Start after prerequisites clear. Finish in W10, provisionally 8–20 active hours including checks.
- **Execution** — Bind the new revision to new parties, compare editor and host results, test mixed editions, re-read interrupted starts and deliver the adapter proposal without touching Chat 3's files.

### 3.3 · Verify the expanded party matrix

- **Specific** — Extend the earlier [option index](../../../evidence/production/01/options41.json) with coverage of each required start in both slots and a compact table of ordered class pairs. Include at least one actual check and one encounter decision for every class in each role.
- **Measurable** — Check all 144 ordered class pairs at the rules boundary with eligible race and background fixtures. Confirm every required option has a legal witness for both actor IDs. Record the expected and observed decisions, illegal alternatives and uncovered rows. Any unexplained gap prevents acceptance.
- **Achievable** — Chat 1 using the W1 index, W9 action fixtures, W10 host and existing creator harness. Requires 3.1, 3.2.
- **Relevant** — Branch 3 needs evidence for the complete roster beyond the eight previously supported pairings.
- **Time-bound** — Start after prerequisites clear. Finish in W11, provisionally 5–14 active hours including checks.
- **Execution** — Reuse unchanged evidence, vary one mandatory choice per witness, compare role reversals and run only representative combinations through the slower phone harness.

## 3 · Confirm party behavior across restart

**Integration** — Chat 1 in W12, 4–9 active hours. Requires 3.1, 3.2, 3.3. Play a newly supported non-Human pair and two casters in disposable paired sessions. Switch actors, resolve a decision and interrupt a confirmed effect before the reply returns.

**Acceptance** — Pass when both parties recover to the uninterrupted decision with identical costs, ownership, active effects and legal next actions, and the old party still opens. Record the roster coverage and restart comparisons.

## root · Deliver the offline creator for integration

**Integration** — Chat 1 in W13, 3–7 active hours. Requires 1, 2, 3. Reconcile the source matrix, phone requests and paired results under one revision. Hand P the verified starting sheets and Chat 3 the adapter examples for the shared campaign check.

**Acceptance** — Pass when both roles can use every required core starting option, all indexed effects have working evidence, all corrections and restores pass, and no provisional mandatory rule remains. Record the accepted revision, evidence links, exact scope and combined-build handoff in this schedule.

## Continuation

Continue 3.1 with the [current comparison](../../../evidence/production/death-house/creator5/matrix.json) and [remaining requirements](../../../evidence/production/death-house/creator5/receipt.md#remaining-22-effects). The unchanged game admitted 463 of 521 original choices. The staged Color Spray and Cleric availability changes admit 466. The candidate distinguishes a missing effect from a spell with no eligible subject. Preserve the [original examples](../../../evidence/production/death-house/class-coverage43.md). Reuse the current pair and restart results where the inputs match. Independent review and the affected grant checks are still required before accepting 3.1, 3.3, 3 and root. Regional travel, leveling beyond the dungeon, human play and API access do not gate C.
