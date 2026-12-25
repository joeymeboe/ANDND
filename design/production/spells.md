# Complete spell implementation through 7th level

[Priority 1](../../ROADMAP.md#priority-1--all-spells-through-7th-level) · [Production index](README.md) · [Four-chat execution](#four-chat-execution) · [Current handoff](spells-integration.md) · Brain Tree XX · Revision 4 · December 15, 2026 · Desktop registration complete, gameplay integration open

**Engine checkpoint.** All 479 spells register in the [desktop builder](../../campaign/spell-build/README.md). The [combined run](../../evidence/production/spells/engine-v3/receipt.md) added the 63 remaining handlers and preserved all 416 catalog rows from the [pilot](../../evidence/production/spells/engine-v2/receipt.md). The [review sheet](../../evidence/production/spells/engine-v3/review.csv) separates scene, grant and gameplay status. The isolated House casts and return are partial evidence. Keep live choices, existing saves and level acceptance separate.

## Player outcome

Either adventurer can choose, prepare and cast every spell their rules allow, from cantrips through **7th-level spells**, including expansions. The phone shows the legal options and cost. The desktop resolves the choice once. If the connection breaks, the player returns to the same decision or sees the result already paid for. A spell that changes the world still matters when the party returns.

**First playable check · 8.3.** On a disposable paired session, have one caster use a cantrip and the other maintain a spell. Preview a replacement, keep the original, then deliberately replace it. Drop the reply. Reopen and compare both sheets, the active effect and the next action with a clean run. Use a spell outside battle too. This catches integration mistakes before repeating work across the catalog.

**Final acceptance.** For every required ID, executable rules, legal access, real effects, costs, applicable modes, rejection and recovery must agree across the actual phone and host paths. Match the complete expected case set to passing evidence. Prove old saves and the current playtest survive a signed upgrade. Keep missing books, missing handlers, unresolved rulings and absent scene support visible until fixed. No percentage based on catalog entries can close this plan.

**Scope.** Spell level determines inclusion. Cover all 2014-rule classes and their spell-granting features, including those outside the current party. Use legal synthetic casters for levels beyond Death House. Preserve its level awards and regional hold. Keep additional base spell levels 8 and 9, wholesale character advancement, new adventures and Mystic outside this task. Mystic remains priority 2. Reuse the [2014 rules work](02.md) and [tactical plan](03.md). Their prior signoffs cover earlier batches only. This supplement leaves the original 32 schedules intact.

## Find a branch

| Branch | Work and handoff |
| --- | --- |
| [1 · Inventory](#11--map-the-source-books) | Reconcile original and expansion books against the release. Publish one worklist for each level. |
| [2 · Characters](#21--separate-spell-access-from-slots) | Determine who can use each spell, how they learn it and which resource pays. |
| [3 · Casting](#31--define-a-cast-request) | Validate timing, targets, components, scaling and interruptions. |
| [4 · Effects](#41--resolve-attacks-and-saves) | Resolve rolls, conditions, concentration, durations, movement and summons. |
| [5 · World](#51--connect-the-measured-battle-board) | Carry effects between the board, rooms, conversations and exploration. |
| [6 · Spell levels](#61--cantrips--prove-level-based-scaling-without-spending-slots) | Implement each spell and verify every legal use, grouped by base level. |
| [7 · Phone](#71--trace-phone-entry-and-return-paths) | Show legal choices, safe previews and concentration warnings. |
| [8 · Recovery and delivery](#81--pin-compatibility-fixtures) | Test the [first paired cast](#83--prove-a-first-playable-cast), interruptions, upgrades and the [final release](#root--deliver-playable-spells-through-7th-level). |

[Execution order](#schedule) · [Per-spell acceptance](#common-spell-checks) · [Resume work](#decisions-and-continuation)

## What the current code establishes

| Input | Finding and consequence |
| --- | --- |
| [0.46 inputs](../../evidence/production/31/source46.sha256) and [spell tables](../../game/spell-data.js) | The two definition arrays contain 56 unique IDs. Counts at levels 0 through 7 are **17, 29, 7, 3, 0, 0, 0, 0**. The three at level 3 are Counterspell, Fireball and Fly. The separate 69-ID action list includes 13 additional IDs. The three ritual IDs overlap. These are observations about lists, not a count of finished spells. |
| [Creation](../../game/creator-classes.js), [growth](../../game/creator-spells43.js), [advancement](../../game/advancement44.js), [release choices](../../game/house-choices43.js) | Ordinary spell growth checks character levels 2 and 3 and builds three slot columns. Some additional paths reach character level 5. [Class checks](../../evidence/production/classes44/verified.md) document the limits of those paths. The present House awards through character level 3. Verify eligibility separately from slot capacity. |
| [Tactical casting](../../game/creator-casting43.js), [board](../../game/tactics.js), [room fights](../../campaign/dm-house-battle43.cjs), [powers](../../campaign/session-powers43.cjs), [senses](../../campaign/session-senses43.cjs), [cards](../../campaign/session-cards44.cjs) | A spell may have one action in only one context. The [earlier review](../../evidence/production/death-house/class-coverage43.md) includes nonspell effects. Audit each applicable context and alternate grant independently. |
| [Client build](../../game/build.cjs), [host runtime](../../campaign/game-runtime.cjs), [desktop response](../../campaign/session-desktop40.cjs), [phone link](../../game/dm-link.js) | Check the campaign loaders. A practice screen cannot prove shipping behavior. Keep 512 actions and use the [active connection limits](../../campaign/reply-limits.cjs). The 192,000-byte session cap applies to file delivery. The linked encrypted input validator caps its wire string at 8,192 characters. Recheck the active transport and keep its limits separate from response size. |
| [Journal](../../campaign/session-journal40.cjs), [recovery](../../campaign/session-backup40.cjs), [signed input check](../../evidence/production/31/signed46.log) | Pin existing readers. Compare the actual release inputs again when work starts. A working directory can differ from the deployed host. |

## Scope decisions and interfaces

- **Rules sources.** Begin with the [2014 casting rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting), [classes](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes) and [spell reference](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells). These references alone cannot establish expansion coverage. Proposed scope is official 2014-compatible publications, including optional lists, settings and adventures. Include Xanathar’s and Tasha’s explicitly. Keep 2024 rewrites and unrelated homebrew distinct. Support existing project-specific grants of in-scope spells. Record disputed variants or unavailable sources with a concrete resolution step in 1.1 and 1.4. Source access is provisional. Resolve missing entries from available authorized rule references, or flag the precise book and missing clause for source review. Never shrink the denominator to available files.
- **Access.** Test ordinary full, half and partial casting, pact and exceptional resources. Include expansion casters such as Artificer, school restrictions, granted spells, items and alternate casting abilities. Build isolated spell profiles where a full class is unavailable. Test against real host validation. Keep any missing live path visible. Do not unlock unrelated classes, multiclass creation, rests or travel for this purpose.
- **Limits.** Use [project instructions](../../AGENTS.md). Use local Node, Python, synthetic maps, disposable saves and simulated services. No live provider call, credential check, campaign turn or use of a player save for testing. Keep private source material, journals, secret facts and tests out of the APK and shared logs. External waits may include source access, unresolved rules and phone receipts. No deadline or spending budget was supplied.

The following are proposed interfaces. The named task owns the final contract. Fixtures can use these descriptions now. Only the schedule’s Needs column blocks completion.

| Owner | Output | Consumers |
| --- | --- | --- |
| 1.3, 1.5 | Versioned spell identity and case format. Separate canonical ID, rules revision, source reference, alias, base level, variant, legal grants, context, casting parameters, expected state and rejection. | Catalog, character profiles, handlers, UI and coverage report |
| 2.1 | Actor profile keyed by seat and edition. Distinguish known, book, prepared, always available and special access. Name the funding pool, limits, refresh rule, ability and grant owner. | Eligibility, quote, payment and recovery |
| 3.1, 3.7 | Player supplies a choice, actor, decision version, mode, grant, slot and targets. Host derives a read-only quote, then validates and commits the operation with an ID. Bind paid costs, revealed rolls and outcomes to that ID. | Board, room, field, client and journal |
| 4.4, 4.5, 5.8 | Stable effect and source IDs, affected entities, concentration owner, timing, dependent effects, legal follow-up choices and visible facts. Translate actor and scene IDs explicitly. | Scene transitions, UI projection and saves |
| 8.2, 8.6 | Persist edition and next decision with the authoritative event history. Join public test evidence by spell ID, mode, grant, context, case, input revision and expected versus actual result. | Resume, coverage audit and release |

## Common spell checks

Apply these checks to **each entry** in 6.1–6.8. The named examples exercise difficult cases. The complete list comes from 1.4. Each spell belongs to its base level once, including all its upcast cases. Shared mechanics belong to branches 2–5. Level owners implement the definitions and unique exceptions, route defects back to shared owners and rerun affected consumers.

1. Confirm source, edition, class and special grants. For every legal grant route test entitlement and a corresponding denial. Check both party roles, normal selection and preparation where applicable. No book-only choice receives credit.
2. For each mode and applicable scene, compare the correct caster, action or time, trigger, components and consumption, targets and legal refusals with independent expected facts. Test both sides of relevant thresholds. Distinguish a canceled choice from paid failure.
3. Check base use, each legal higher rank through 7, cantrip character thresholds, attacks, saves, success, failure, scaling and exceptional outcomes where applicable. Retain independent roll and cost traces. Verify the result changes the next legal action or observation as prescribed.
4. Cover every applicable start, recurring action, end, removal and concentration change. Compare uninterrupted play with interruption and restoration, including a lost response after commitment. Rejected and duplicate requests cannot change state a second time.
5. Exercise the shipped client and host code with disposable scenes. Link all expected cases to matching results and record a source-based reason for each inapplicable case. An absent target in one room never excuses a missing mechanic. If a legal use requires unavailable data, keep it open and name the fact or handler needed.

[Independent replay checks](../../evidence/production/spells/overnight/common/recovery223.json) through N223 cover 470 of 479 IDs with at least one pair each. The [nine remaining cases](../../evidence/production/spells/overnight/common-compare-next/receipt.md) need reaction decisions or a destination. The other criteria above remain in place.

## Four-chat execution

**December 15 integration batch.** Chat 1 joined the registry, 14 duration and pool effects, eligibility, the reader and recovery. Chat 2 returned 18 world spells, Chat 3 returned 14 knowledge spells and the acquisition comparison, and Chat 4 returned 17 combat spells. All 63 are accounted for in the [roster](../../campaign/spell-build/integration/roster.json). The [handoff](spells-integration.md) supersedes previous queue assignments. Keep original dependencies and evidence.

**Revision 4 · Earlier split.** Joey authorized all four chats to resume. See the [review, handoffs and corrected estimates](spells-redistribution.md) and [effect assignments](spells-redistribution-r4.csv). Both writers have acknowledged R1 and R2. Chat 4 now owns the seven reserve effects. Keep the system and level review owners below.

**Revision 3 · December 14, 2026 · Previous launch.** Joey authorized all four roles. [Kickoff messages](spells-start.md) delivered to Chats 2–4. Preserve the 8 × 2 tree, all 73 IDs, original dependencies, estimates and receipts. The [schedule](#schedule) is the sole completion record.

**Decision.** Prove one playable sequence together, then expand in parallel with frequent integration. Give each calculation a single owner and a different chat an independent way to check it. The phases below overlap. No chat must wait for a whole phase to finish to prepare later work.

**Changes from Revision 2.** Chat 3 takes 1.8 from Chat 4. Chat 4 takes 4.1 and 4.2 from Chat 2. Chat 2 takes 5.4 and 5.7 from Chat 3. The level pairs and all other ownership stay fixed. At the paused checkpoint this changes tasks with open cross-chat prerequisites from 38 to 32 out of 61. The longest chain to 8.3 crosses owners three times, down from five. These counts measure dependency changes. Reviews and elapsed time are separate.

### Ownership

| Chat | Primary responsibility | Schedule IDs |
| --- | --- | --- |
| 1 | Integration, phone, persistence and release | 1.2 7.1 7.2 7.3 7.4 7.5 7.6 7.7 7.8 7 8.1 8.2 8.3 8.4 8.5 8.6 8.7 8.8 8 root 6.1 6.2 |
| 2 | Targeting, movement, knowledge and world integration | 3.4 4.6 5.1 5.2 5.3 5.4 5.5 5.6 5.7 5.8 5 6.4 6.7 |
| 3 | Sources, grants, inventory comparison, access and level coverage | 1.1 1.4 1.6 1.8 1 2.1 2.2 2.3 2.4 2.5 2.6 2.7 2.8 2 6 6.5 6.6 |
| 4 | Casting, roll resolution, damage, healing and ongoing effects | 1.3 1.5 1.7 3.1 3.2 3.3 3.5 3.6 3.7 3.8 3 4.1 4.2 4.3 4.4 4.5 4.7 4.8 4 6.3 6.8 |

**File boundaries.** A branch owner joins the listed children, even when another chat delivers a child. Each owner writes its tests and its own `evidence/production/spells/<ID>/` results. Keep historic receipts intact and add a revision subdirectory for changed inputs. One chat writes each shared file. Give its owner a patch and a failing example for changes across that boundary. Keep isolated work outside all game loaders until accepted.

- **Chat 1** owns this document, [integration notes](spells-integration.md), the project log, shared runtime, client, loaders, session files, journal, edition selection, build, service and release. Own `campaign/spell-replay.cjs`, the phone, compatibility, census and pilot fixtures, including `tests/spell-focus.cjs` for the client. Register reviewed contributions from the other chats here. No second writer to the paired session or release.
- **Chat 2** owns [world notes](spells-world.md), `game/spell-targets.js`, its tests and isolated geometry, movement and scene adapters, including knowledge and open choices under `campaign/spell-rulings/`. Put new adapters under `campaign/spell-world/` and corresponding tests under `tests/spell-world/`. Provide integration patches for existing board, room and session files.
- **Chat 3** owns [source notes](spells-dm.md), `campaign/dm-spell-*`, `campaign/spell-{access,known,preparation}.cjs`, `game/spell-progression.js` and their tests. Own `tests/spell-gap-report.cjs`, `tests/spell-levels.cjs`, the 1.8 worklist and the level rollup. Keep approved access rules separate from raw source hints.
- **Chat 4** owns [engine notes](spells-handoff.md), `campaign/spell-{library,decision,support,focus}.cjs`, `game/spell-{components,timing}.js`, their engine tests, the shared case format, source join and resolution of attacks, saves, damage and healing. Put new engine modules under `campaign/spell-engine/`. Keep one authoritative quote and payment path.

### Four simultaneous starts

These were the initial assignments. On restart use the [current pickup notes](spells-redistribution.md#what-the-receipts-establish) and reuse the existing evidence.

After launch, take the first independent action below. At each handoff, move to the next eligible task on that chat’s list. W numbers give a valid serial ordering. Independent tasks can overlap. **Needs** governs acceptance. A fixture, consumer draft or proposed patch can advance before its dependencies pass. Leave that row planned until the dependencies actually pass.

| Chat | First independent deliverable | First consumer and pass condition | Continue while waiting |
| --- | --- | --- | --- |
| 1 | Compare the [0.47 compatibility baseline](../../evidence/production/spells/8.1/receipt.md) and [shipping census](../../evidence/production/spells/1.2/receipt.md) with the [0.50 client and 50a host](../../evidence/production/dm50-format/checks.md). Review the existing [Back](../../evidence/production/spells/7.1/back.patch) and [Keep or Replace](../../evidence/production/spells/7.6/focus.patch) patches together on disposable inputs. | Give 4 an inventory adapter example and a disposable one-write journal boundary for 3.3/3.7. Give 2 the current public scene fields. Record drift and the smallest failing return path, or a pass at both phone widths with no debit. | Prepare the 7.3 quote view, 8.2 crash fixtures and 8.3 pilot from existing controls. No new row closes on compatibility review alone. |
| 2 | Continue [3.4](../../evidence/production/spells/3.4/receipt.md) with measured geometry. Separate caster-known cells and IDs from the full host result. | Give 4 a target query with fixtures for a valid selection, changed position and concealed target. Give 1 a preview pair indistinguishable with and without a hidden occupant. | Hand-score independent 4.1/4.2 expectations for 4. Prepare 5.1/5.3 adapters using the existing quote. Do not wait for 5.1 to finish 3.4. |
| 3 | Continue [1.4](../../evidence/production/spells/1.4/options.md) from the 479 IDs. Distinguish selectable modes from random outcomes. Reconcile the [1.6 draft](../../evidence/production/spells/1.6/review-draft.json) against independent grant lists. | Give 1 and 4 one allowed and one refused caster for the pilot, with the source and rule revision. Publish reviewed 1.6 separately and join it into 1.8 when eligible. | Continue other books, restricted grants and the existing 2.4/2.5 examples. Check the source interpretation of 2’s unusual choices. Keep drafts out of casting. |
| 4 | Continue [3.3](../../evidence/production/spells/3.3/receipt.md) using the existing 3.1 quote and 3.2 timing. Check occupied hands, focus substitution, exact value and consumption. | Give 1 and 2 a zero-spend quote, one accepted payment and a refused cast. Report any missing inventory fields to 1. Use disposable holdings while that adapter is pending. | Carry the quote into 3.5 and 3.6. Join 2’s targets for 3.7. Continue into 4.1 and 4.2 with 2’s independent expectations. Delay generalizing rare effects until the shared pilot runs. |

### Handoffs and order

**Phase 1 · Prove the whole path early.** Use the existing 1.5 cases, [3.1 quote](../../evidence/production/spells/3.1/receipt.md), [field pilot](../../evidence/production/spells/8.3/receipt.md) and [concentration trial](../../evidence/production/spells/7.6/receipt.md). Begin with the smallest disposable version the current inputs support. Do not wait for all 479 grant reviews. Mark unsupported portions as gaps. Only close 8.3 after 8.2, 5.1, 5.3, 7.4 and 7.6 pass.

| Shared check | Producers | Independent check and release of the next work |
| --- | --- | --- |
| Offer a legal cast | 3 supplies permitted and denied actors. 2 supplies ordered targets and caster-visible geometry. 4 combines 3.3, 3.4 and 3.5 with existing timing and grants. 1 prepares UI and the disposable journal boundary. | 1 verifies the same price and actor through both entries, zero preview costs, an unchanged hidden-occupant preview and a refused stale target. Keep quotes and hidden values on the host. |
| Cast and resolve | 4 implements 3.6 and 3.7 as each becomes eligible, then 4.1–4.5 in dependency order. Use a disposable writer for 3.7 before the final 8.2 reader. 2 brings the same events into 5.1 and 5.3. | 2 predicts the draw order, defenses and hit, miss and damage outcomes before running the engine. 1 verifies one legal debit even on a miss, zero debit for cancellation and no duplicate debit on replay. |
| Play through interruption | 1 joins the quote, aim and focus controls with 8.2. 2 supplies board and field scenes. 3 checks actor-specific grants. 4 supplies stable effect IDs and replayable rolls. | Exercise Fire Bolt alongside another caster’s concentration. Use Bless as a cost control. In the Guidance and Resistance trial, first keep Guidance, then replace it with Resistance. Drop the committed reply and reopen. Compare pools, rolls, active effects, sheets and next choices with a clean run. Include a Detect Magic ritual outside combat, both seats, 320 and 390 pixel widths, and Back. |

**Phase 2 · Parallel batches with continuous integration.** Level owners can prepare definitions and independently sourced expectations immediately. Before copying a mechanic across many spells, prove one representative casting on the paired path. The pilot validates common behavior only. A new family such as a persistent area, a summon or a reaction chain needs its own example and a rejected case. While a family is waiting for review, move to another eligible family. The existing level windows cover up to four straightforward spells or one complex spell.

- Chat 1 integrates a checked batch when it arrives, even if the other three are still working. Use the same input revision for producer and consumer. Check a changed boundary and one previously passing use of that shared rule. A failed join holds only the affected cases. Fix it once in the owning module and rerun dependent cases before expanding it.
- Chat 2 owns 4.6 and all of 5. Keep caster-relative knowledge and unusual decisions in the same scene as targeting. Give Chat 4 the affected IDs and movement events. Chat 3 checks source-sensitive choices and what should be disclosed. Chat 4 checks a moved or newly blocked target at commitment.
- Chat 3 proceeds from 1.4 to 1.6 and 1.8, then integrates 1. Advance 2.4–2.6 as soon as 1.6 allows, then 2.7, 2.8 and 2. Chat 1 compares the refreshed worklist with the pinned sources and client inputs independently. Chat 4 checks both an allowed and forbidden funding route. Do not infer rights from a definition.
- Chat 4 publishes one working handler example early. Prioritize the pilot’s transaction and effects before rare exceptions. Continue into nested interruptions, forms and cleanup. Chat 2 can supply geometry and hand-scored results while 4 works. Chat 1 takes 7.2 when access clears, proves 7.8 with the full list and pilot choices, and advances 8.4 and 8.5 as eligible.
- **Independent review.** Reuse independent expected cases for ordinary spells. For a shared rule change, new mechanic, disclosure boundary, durable write or disputed ruling, a different chat checks the relevant success and failure before other batches rely on it. For a Chat 1 persistence change, Chat 4 compares the resumed roll and payment history. For a Chat 1 preview change, Chat 2 checks visible information. Reviewers can use fixtures without owning the dependent production task. No round of approvals from all four chats is required.

**Phase 3 · Audit and release.** Close 6.1–6.8 only after **1, 2, 3, 4, 5, 7 and 8.3** and all applicable common checks. Chat 3 joins the eight level reports at 6. Chat 1 compares expected cases with results independently at 8.6. Look for missing IDs, untested grants or modes, duplicate evidence, stale inputs and invalid exclusions. Complete 8.7, 8.8, 8 and root in order. Follow the [release procedure](#verification-and-release-procedure) for each finished playable update. A partial pilot or isolated experiment is never a release.

### Level assignments

This table continues to assign whole-level review. Only the [listed effect modules and their cases](spells-redistribution.md#exact-transfers-proposed) can change writers under Revision 4, after acknowledgment.

Use [batch A](../../evidence/production/spells/1.8/receipt.md) as the provisional partition. Each chat takes two whole base levels. Counts refer to planning inputs. A batch can contain several straightforward spells or one complex spell. The rows for scene review still need legality and grant checks.

| Chat | Base levels | Tasks | IDs | Provisional batches | Scene review rows | First useful coverage |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 1 | Cantrips and 1st | 6.1, 6.2 | 125 | 107 | 411 | Fire Bolt, Bless, Detect Magic, first paired controls |
| 2 | 3rd and 6th | 6.4, 6.7 | 123 | 116 | 396 | Area, flight, counter and high-rank targeting cases |
| 3 | 4th and 5th | 6.5, 6.6 | 115 | 109 | 360 | Forms, destination rules, knowledge and world consequences |
| 4 | 2nd and 7th | 6.3, 6.8 | 116 | 108 | 375 | Repeated saves, unusual targets and Regenerate timing |
| Total | 0–7 | 8 | 479 | 440 | 1,542 | All IDs have one base-level owner |

The split balances provisional batches and keeps the pilot with integration. Clause complexity, source gaps and shared work still vary. Reassess after each owner has one straightforward and one complex result, using measured active effort separately from waits. Transfer a specific untouched batch only by recording the IDs, old and new writer, accepted input revision and acknowledgment in both notes before editing. The original level owner still verifies the whole level. See the [corrected workload forecast](spells-redistribution.md#workload-forecast).

- Put per-spell definitions and exceptions in `campaign/spell-levels/<base>/<canonical-id>.cjs`, matching fixtures under `tests/spell-levels/<base>/` and results under the level task’s evidence directory. Use `node tests/spell-levels.cjs --level 0` through `--level 7` for pickup against the pinned inputs. Do not edit a shared registry from a level batch. Chat 1 integrates loader changes. Chat 4 maintains the common handler contract and passes a concrete example to the other owners before new modules are registered. Reuse existing handlers, including the 13 support cases.
- Keep all upcasts and modes with the original ID. An alias never creates another spell. A level owner supplies the per-spell rule and cases. A shared mechanic has only its assigned writer. For unusual choices Chat 2 supplies the bounded ruling, Chat 3 checks the cited source and the level owner connects it. Chat 3’s expected case list and Chat 1’s independent audit must agree on the same edition, source and grants.
- **Provisional inputs.** The 0.47 comparison found 479 IDs, 18 aliases and 1,631 clause locations. The 639-group grant draft cannot confer access. The [edition decision](spells-integration.md#incoming-and-outgoing-handoffs) retains both Dragon+ options outside the 479 as custom story material pending a specific grant. A new grant file or changed digest invalidates the old comparison for current signoff. Chat 3 must retain its historical evidence, publish a reviewed refresh and identify affected cases. Recalculate this partition by base level if the accepted inventory changes. No silent omission or reset of unrelated results.

### Recording progress

The four notes act as shared inboxes. Active chats run `python3 -B tests/spells-tree.py --chat 1` with their own chat number at pickup, after publishing and before waiting. The read-only view collects outstanding requests from the four files and lists owned rows whose prerequisites are met. It cannot start a chat. Check incoming corrections and requests that unblock other work first, then continue with independent work. A waiting chat records the precise missing input and its next alternative. No manual forwarding by Joey or background polling is needed.

Write one line in the producer’s own notes for each handoff. For example, `- [ ] To 1,4 · 3.4 · targets-r2 — See receipt link for ordered and concealed cases. Check preview and payment.` Use the actual link and revision. Each receiver records the result and revision in its own notes. Send a correction back as an open line addressed to the producer if needed. The author changes the original box to `[x]` once all recipients have responded. This closes the request only. The same helper surfaces open outgoing requests for follow-up.

Use one concise entry in the writer’s notes per handoff. Include the task and batch IDs, input edition and digest, output paths, targeted check, expected and observed result, unresolved cases, next consumer and next eligible action. The receiver records acceptance of that exact revision or the smallest failing case in its own notes. Route defects to the writer, continue unaffected work and reopen only dependent evidence when inputs change. Chat 1 updates the schedule after checking the linked receipts and prerequisites. Never mark a whole row complete from a partial example. Enforce the [common checks](#common-spell-checks) on the actual phone and host paths.

If a needed source or ruling is missing, name the publication, clause and affected IDs. Check authorized local sources first. For unsettled decisions, compare relevant community rulings as Joey requested, cite the evidence and distinguish interpretation from the printed rule. Keep unresolved cases open. Preserve Death House advancement, prior saves, the installed 0.50 client and 50a service until a matched release is ready. Use synthetic offline fixtures and only the necessary checks. No live AI, account probes, manual retests or player saves for development.

## Schedule

**Shape.** N = 8 children per split and M = 2 levels below the root. Eight branches separate inventory, access, casting, effects, world, level coverage, phone and recovery. Branch 6 gives cantrips and each numbered level a separate owner. All **64 SMART leaves, 9 integrations and 73 nodes** are expanded. IDs encode membership. W1–W73 give one safe serial order for a single implementer. The work records below are grouped by branch. The level checks need working phone controls, so branch 7 tests those controls first with the full list, synthetic choices and the pilot spells. Implement and test individual spells as soon as their inputs exist. The level checks close only after the shared systems pass.

**Uncorrected active effort.** Every Hours cell and work window below is an initial, low-confidence estimate for one pass, including review. A single window per row totals **267–690 task hours plus 34–91 integration hours, or 301–781 active hours**. This is a sizing reference only. The full effort and elapsed duration are unknown. No comparable forecast-to-actual history was used. Track actual effort, calendar time and external waits separately.

**Provisional batch sizes.** For repeated work, use a window for up to one book or 20 definitions in inventory, one casting family in access, one linked behavior in the engine, or up to four straightforward spells or one complex spell per level window. Include tests. If an item overruns, record the remainder against the same ID. No row closes after a sample. Estimate remaining windows at 1.8 from the actual case list and recalibrate after the first simple and complex batches. Recheck broad integrations against the final volume. Keep the original forecast alongside measured results.

**Capacity and order.** Follow [Revision 4](spells-redistribution.md#how-to-resume-without-duplicate-work) after authorization. Each owner takes one eligible handoff or batch at a time. Shared runtime, journal, signing and deployment changes are serialized through Chat 1. A missing source holds affected cases open while other eligible work continues.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Map the source books | — | W1 | 3–7 | complete | [Result](../../evidence/production/spells/1.1/register.md) |
| 1.2 | 1 | 2 | Trace the shipping spell paths | — | W2 | 2–5 | complete | [Result](../../evidence/production/spells/1.2/receipt.md) · [0.50 comparison](../../evidence/production/spells/8.1/r3/receipt.md) |
| 7.1 | 7 | 2 | Trace phone entry and return paths | — | W3 | 2–5 | complete | [Result](../../evidence/production/spells/7.1/receipt.md) · [Back](../../evidence/production/spells/7.6/r3/receipt.md) |
| 8.1 | 8 | 2 | Pin compatibility fixtures | — | W4 | 2–5 | complete | [Result](../../evidence/production/spells/8.1/receipt.md) · [0.50 comparison](../../evidence/production/spells/8.1/r3/receipt.md) |
| 1.3 | 1 | 2 | Give each spell a stable identity | 1.1 1.2 | W5 | 3–7 | complete | [Result](../../evidence/production/spells/1.3/receipt.md) |
| 1.5 | 1 | 2 | Specify how to prove an effect | 1.3 | W6 | 3–6 | complete | [Result](../../evidence/production/spells/1.5/receipt.md) |
| 1.7 | 1 | 2 | Build independent spell fixtures | 1.5 | W7 | 3–8 | complete | [Result](../../evidence/production/spells/1.7/receipt.md) |
| 2.1 | 2 | 2 | Separate spell access from slots | 1.3 1.5 | W8 | 4–9 | complete | [Result](../../evidence/production/spells/2.1/receipt.md) |
| 3.1 | 3 | 2 | Define a cast request | 1.5 2.1 | W9 | 3–7 | complete | [Result](../../evidence/production/spells/3.1/receipt.md) |
| 2.2 | 2 | 2 | Implement ordinary slot progressions | 2.1 | W10 | 4–10 | complete | [Result](../../evidence/production/spells/2.2/receipt.md) |
| 2.3 | 2 | 2 | Handle pact and special resources | 2.1 | W11 | 4–9 | complete | [Result](../../evidence/production/spells/2.3/receipt.md) |
| 3.2 | 3 | 2 | Check turn and trigger timing | 3.1 1.7 | W12 | 4–10 | complete | [Result](../../evidence/production/spells/3.2/receipt.md) |
| 3.3 | 3 | 2 | Check casting components | 3.1 1.7 | W13 | 4–9 | complete | [Partial](../../evidence/production/spells/3.3/receipt.md) · [Components](../../evidence/production/spells/3.3/r3/receipt.md) · [Bundles](../../evidence/production/spells/3.3/r3/bundle.md) |
| 3.4 | 3 | 2 | Select legal targets and areas | 3.1 1.7 | W14 | 6–14 | complete | [Partial](../../evidence/production/spells/3.4/receipt.md) · [Measured](../../evidence/production/spells/3.4/world-r7/receipt.md) |
| 3.5 | 3 | 2 | Compute scaling and payment | 3.1 3.3 2.2 2.3 | W15 | 4–10 | complete | [Partial](../../evidence/production/spells/3.5/receipt.md) · [Scaling](../../evidence/production/spells/3.5/r3/receipt.md) |
| 3.6 | 3 | 2 | Run rituals and long casts | 3.2 3.3 3.5 | W16 | 4–10 | complete | [Partial](../../evidence/production/spells/3.6/receipt.md) · [Time](../../evidence/production/spells/3.6/r3/receipt.md) |
| 3.7 | 3 | 2 | Commit or reject one cast | 3.2 3.4 3.5 1.7 | W17 | 5–12 | complete | [Partial](../../evidence/production/spells/8.2/receipt.md) · [Transaction](../../evidence/production/spells/3.7/r3/receipt.md) |
| 4.1 | 4 | 2 | Resolve attacks and saves | 3.7 1.7 | W18 | 4–10 | complete | [Attacks](../../evidence/production/spells/4.1/r3/receipt.md) · [Repeated saves](../../evidence/production/spells/4.3/r3/receipt.md) · [Cold recovery](../../evidence/production/spells/8.2/r4/receipt.md) |
| 4.2 | 4 | 2 | Apply damage and healing | 4.1 | W19 | 5–12 | complete | [Area](../../evidence/production/spells/8.2/r3-burst/receipt.md) · [Damage](../../evidence/production/spells/4.2/r3/area.md) · [Saves](../../evidence/production/spells/4.2/r3/burst.md) · [Arithmetic](../../evidence/production/spells/4.1/r3/receipt.md) · [Paid miss](../../evidence/production/spells/8.2/r3-ray/receipt.md) |
| 4.3 | 4 | 2 | Track conditions and modifiers | 4.1 | W20 | 5–12 | complete | [Conditions](../../evidence/production/spells/4.3/r3/receipt.md) · [Turn end](../../evidence/production/spells/8.2/r4/receipt.md) · [Clock and conditions](../../evidence/production/spells/4.3/r5/receipt.md) · [Independent comparison](../../evidence/production/spells/8.2/r5-reader/receipt.md#shared-effects-review) |
| 4.4 | 4 | 2 | Own concentration per caster | 4.2 4.3 | W21 | 5–12 | complete | [Partial](../../evidence/production/spells/4.4/receipt.md) · [Clock and conditions](../../evidence/production/spells/4.3/r5/receipt.md) · [Independent comparison](../../evidence/production/spells/8.2/r5-reader/receipt.md#shared-effects-review) · [Optional save and payments](../../evidence/production/spells/8.2/r6-reader/receipt.md) |
| 4.5 | 4 | 2 | Advance durations and triggers | 4.3 3.6 | W22 | 5–12 | complete | [Recurring](../../evidence/production/spells/4.5/r3/contact.md) · [Clock and conditions](../../evidence/production/spells/4.3/r5/receipt.md) · [Independent comparison](../../evidence/production/spells/8.2/r5-reader/receipt.md#shared-effects-review) |
| 5.1 | 5 | 2 | Connect the measured battle board | 3.7 4.2 | W23 | 4–10 | complete | [Measured](../../evidence/production/spells/5.1/world-r16/receipt.md) · [Recovery](../../evidence/production/spells/8.2/r4/receipt.md) |
| 5.3 | 5 | 2 | Connect noncombat casting | 3.6 3.7 4.3 | W24 | 4–11 | complete | [Joined reader](../../evidence/production/spells/8.2/r5-reader/receipt.md) · [Review](../../evidence/production/spells/overnight/release68.md) |
| 7.3 | 7 | 2 | Choose mode and resource | 7.1 3.5 3.6 | W25 | 3–8 | complete | [Choice preview](../../evidence/production/spells/7.3/r3/phone.json) · [Payment checks](../../evidence/production/spells/7.3/r3/receipt.md) · [Joined reader](../../evidence/production/spells/8.2/r5-reader/receipt.md) · [House choices](../../evidence/production/spells/8.3/house-r8/receipt.md) · [0.66 review](../../evidence/production/spells/overnight/spell-review/receipt.md) |
| 7.4 | 7 | 2 | Aim and revise a cast | 7.3 3.4 | W26 | 4–11 | complete | [Visibility](../../evidence/production/spells/7.4/world-r8/checks.json) · [Review](../../evidence/production/spells/overnight/release67.md) · [Review](../../evidence/production/spells/overnight/area-ui/receipt.md) · [Review](../../evidence/production/spells/overnight/area-joined/receipt.md) |
| 7.6 | 7 | 2 | Confirm concentration replacement | 7.3 4.4 | W27 | 3–7 | complete | [Partial](../../evidence/production/spells/7.6/receipt.md) · [Field](../../evidence/production/spells/7.6/r3/receipt.md) · [House choices](../../evidence/production/spells/8.3/house-r8/receipt.md) · [0.66 review](../../evidence/production/spells/overnight/spell-review/receipt.md) · [Review](../../evidence/production/spells/overnight/focus-joined/receipt.md) · [Review](../../evidence/production/spells/overnight/field-quote/receipt.md) · [Review](../../evidence/production/spells/overnight/preview-89/receipt.md) · [Review](../../evidence/production/spells/overnight/house-consistency-92/receipt.md) · [Review](../../evidence/production/spells/overnight/preview-closure/receipt.md) |
| 8.2 | 8 | 2 | Persist resumable spell state | 8.1 3.7 4.4 4.5 | W28 | 5–12 | complete | [Partial](../../evidence/production/spells/8.2/receipt.md) · [Paid miss](../../evidence/production/spells/8.2/r3-ray/receipt.md) · [Journal](../../evidence/production/spells/8.2/r3/receipt.md) · [Turns and charges](../../evidence/production/spells/8.2/r4/receipt.md) · [Joined reader](../../evidence/production/spells/8.2/r5-reader/receipt.md) · [Optional save and payments](../../evidence/production/spells/8.2/r6-reader/receipt.md) · [House choices](../../evidence/production/spells/8.3/house-r8/receipt.md) · [Interrupted grant](../../evidence/production/spells/8.2/r7-ledger/receipt.md) · [Durable return](../../evidence/production/spells/engine-v3/transfer.md) · [0.66 review](../../evidence/production/spells/overnight/spell-review/receipt.md) |
| 8.3 | 8 | 2 | Prove a first playable cast | 8.2 5.1 5.3 7.4 7.6 | W29 | 4–10 | complete | [Partial](../../evidence/production/spells/8.3/receipt.md) · [0.51](../../evidence/production/spells/8.3/r3/receipt.md) · [Joined](../../evidence/production/spells/8.3/r3-joined/receipt.md) · [House choices](../../evidence/production/spells/8.3/house-r8/receipt.md) · [Measured cast](../../evidence/production/spells/engine-v3/admission.md) · [Enemy turn](../../evidence/production/spells/engine-v3/turns.md) · [Review](../../evidence/production/spells/overnight/playable-proof/receipt.md) |
| 1.4 | 1 | 2 | Enumerate the full spell list | 1.3 | W30 | 4–10 | complete | [IDs](../../evidence/production/spells/1.4/identity.md) · [Modes](../../evidence/production/spells/1.4/options.md) · [Parameters](../../evidence/production/spells/1.4/r3/parameters.md) · [Reprint audit](../../evidence/production/spells/1.4/r4-audit/receipt.md) · [Alternate printings](../../evidence/production/spells/1.4/r4/printings.md) |
| 1.6 | 1 | 2 | Map every legal grant | 1.4 | W31 | 4–9 | complete | [Index](../../evidence/production/spells/1.6/r3/receipt.md) · [Origins](../../evidence/production/spells/1.6/r8/receipt.md) · [Reconciliation](../../evidence/production/spells/1.6/phone-review-r8/receipt.md) |
| 1.8 | 1 | 2 | Classify every gap | 1.2 1.4 1.5 1.6 1.7 | W32 | 4–9 | complete | [Partial](../../evidence/production/spells/1.8/receipt.md) · [Refresh](../../evidence/production/spells/1.8/r3/receipt.md) · [Audit](../../evidence/production/spells/1.8/r3-audit/receipt.md) · [Gap table](../../evidence/production/spells/1.8/r8/receipt.md) · [Independent inventory](../../evidence/production/spells/1.8/phone-r8/receipt.md) |
| 1 | root | 1 | Authoritative spell inventory | 1.1 1.2 1.3 1.4 1.5 1.6 1.7 1.8 | W33 | 3–8 | complete | [Source reconciliation](../../evidence/production/spells/1.4/r4-audit/receipt.md) · [Grant reconciliation](../../evidence/production/spells/1.6/phone-review-r8/receipt.md) · [Independent inventory](../../evidence/production/spells/1.8/phone-r8/receipt.md) |
| 2.4 | 2 | 2 | Validate known spells and retraining | 2.2 2.3 1.6 | W34 | 4–10 | complete | [Partial](../../evidence/production/spells/2.4/receipt.md) · [Learning](../../evidence/production/spells/2.4/r4/receipt.md) · [Bonus swaps](../../evidence/production/spells/2.4/r13/receipt.md) · [Review](../../evidence/production/spells/overnight/grant-review/receipt.md) |
| 2.5 | 2 | 2 | Handle preparation and spellbooks | 2.2 1.6 | W35 | 4–10 | complete | [Partial](../../evidence/production/spells/2.5/receipt.md) · [Scroll study](../../evidence/production/spells/2.5/r4/receipt.md) · [School records](../../evidence/production/spells/2.5/r13/receipt.md) · [Review](../../evidence/production/spells/overnight/grant-review/receipt.md) |
| 2.6 | 2 | 2 | Resolve exceptional grants | 2.1 1.6 | W36 | 4–10 | complete | [Item grants](../../evidence/production/spells/2.6/r3/receipt.md) · [Settlement](../../evidence/production/spells/8.2/r4/receipt.md) · [Features](../../evidence/production/spells/2.6/r10/receipt.md) · [Optional save and payments](../../evidence/production/spells/8.2/r6-reader/receipt.md) · [Review](../../evidence/production/spells/overnight/grant-review/receipt.md) |
| 2.7 | 2 | 2 | Preserve balances through changes | 2.2 2.3 2.4 2.5 2.6 | W37 | 4–9 | complete | [Balances](../../evidence/production/spells/2.7/r3/receipt.md) · [Review](../../evidence/production/spells/overnight/grant-join/receipt.md) |
| 2.8 | 2 | 2 | Build eligible test casters | 2.7 1.7 | W38 | 3–8 | complete | [Casters](../../evidence/production/spells/2.8/r3/receipt.md) · [Review](../../evidence/production/spells/overnight/grant-join/receipt.md) |
| 2 | root | 1 | Legal access and resources | 2.1 2.2 2.3 2.4 2.5 2.6 2.7 2.8 | W39 | 3–8 | complete | [Review](../../evidence/production/spells/overnight/grant-join/receipt.md) |
| 3.8 | 3 | 2 | Resolve nested interruptions | 3.6 3.7 | W40 | 5–12 | complete | [Counters](../../evidence/production/spells/3.8/r3/receipt.md) · [Recovery](../../evidence/production/spells/7.7/r3/receipt.md) |
| 3 | root | 1 | Authoritative casting sequence | 3.1 3.2 3.3 3.4 3.5 3.6 3.7 3.8 | W41 | 4–10 | complete | [Interrupt sample](../../evidence/production/spells/3.8/r3/receipt.md) · [W41](../../evidence/production/spells/3/r4/receipt.md) · [Comparison](../../evidence/production/spells/3/r4-integration/receipt.md) |
| 4.6 | 4 | 2 | Resolve movement and persistent areas | 3.4 4.2 4.5 | W42 | 6–15 | complete | [Flight](../../evidence/production/spells/4.6/world-r10/trace.json) · [Landing](../../evidence/production/spells/8.2/r4/receipt.md) · [Area cleanup](../../evidence/production/spells/4.6/world-r34/joined.json) · [Review](../../evidence/production/spells/overnight/movement-proof/receipt.md) |
| 4.7 | 4 | 2 | Control forms and created actors | 4.3 4.5 | W43 | 6–16 | complete | [Review](../../evidence/production/spells/overnight/effect-actors/receipt.md) |
| 4.8 | 4 | 2 | End or suppress linked effects | 3.8 4.4 4.5 4.6 4.7 | W44 | 5–14 | complete | [Review](../../evidence/production/spells/overnight/effect-actors/receipt.md) |
| 4 | root | 1 | Deterministic spell effects | 4.1 4.2 4.3 4.4 4.5 4.6 4.7 4.8 | W45 | 5–13 | complete | [Review](../../evidence/production/spells/overnight/effect-join/receipt.md) |
| 5.2 | 5 | 2 | Connect room encounters | 3.7 4.2 | W46 | 4–11 | complete | [Rooms](../../evidence/production/spells/5.2/world-r16/receipt.md) · [Recovery](../../evidence/production/spells/8.2/r4/receipt.md) |
| 5.4 | 5 | 2 | Protect knowledge and social effects | 5.3 4.5 | W47 | 5–14 | complete | [Review](../../evidence/production/spells/overnight/world-join/receipt.md) |
| 5.5 | 5 | 2 | Change objects and places | 5.3 4.6 | W48 | 5–14 | complete | [Terrain](../../evidence/production/spells/5.5/world-r13/inputs.sha256) · [Shelter](../../evidence/production/spells/5.5/world-r15/inputs.sha256) · [Review](../../evidence/production/spells/overnight/world-join/receipt.md) |
| 5.6 | 5 | 2 | Move between locations safely | 5.3 4.6 | W49 | 5–14 | complete | [Destinations](../../evidence/production/spells/5.6/world-r14/inputs.sha256) · [Review](../../evidence/production/spells/overnight/world-join/receipt.md) |
| 5.7 | 5 | 2 | Resolve unusual and open choices | 1.8 5.3 4.7 | W50 | 6–16 | complete | [Referrals](../../evidence/production/spells/8.6/r3-matrices/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-review/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-next/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-final/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-world/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-link/receipt.md) · [Review](../../evidence/production/spells/overnight/household/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-join/receipt.md) · [Review](../../evidence/production/spells/overnight/referral-close/receipt.md) |
| 5.8 | 5 | 2 | Carry effects across contexts | 5.1 5.2 5.3 5.4 5.5 5.6 5.7 4 | W51 | 5–14 | complete | [Journey](../../evidence/production/spells/5.8/world-r5/boundary.json) · [Review](../../evidence/production/spells/overnight/context-join/receipt.md) · [Review](../../evidence/production/spells/overnight/context-join/N138/receipt.md) |
| 5 | root | 1 | World and encounter continuity | 5.1 5.2 5.3 5.4 5.5 5.6 5.7 5.8 | W52 | 4–12 | complete | [Review](../../evidence/production/spells/overnight/context-join/N138/receipt.md) |
| 7.2 | 7 | 2 | Browse and prepare spells | 7.1 2.4 2.5 2.6 | W53 | 4–10 | complete | [Review](../../evidence/production/spells/overnight/preparation-next/receipt.md) · [Review](../../evidence/production/spells/overnight/large-menus/receipt.md) |
| 7.5 | 7 | 2 | Preview likely outcomes safely | 7.3 4.1 4.2 | W54 | 4–10 | complete | [Estimates](../../evidence/production/spells/7.5/r3/receipt.md) · [Flat damage](../../evidence/production/spells/7.5/world-r26/public.json) · [0.66 review](../../evidence/production/spells/overnight/spell-review/receipt.md) · [Review](../../evidence/production/spells/overnight/release68.md) · [Review](../../evidence/production/spells/overnight/focus-joined/receipt.md) · [Review](../../evidence/production/spells/overnight/preview-89/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-90/receipt.md) · [Review](../../evidence/production/spells/overnight/preview-closure/receipt.md) · [Review](../../evidence/production/spells/overnight/blade-213/receipt.md) · [Review](../../evidence/production/spells/overnight/release97.md) · [Review](../../evidence/production/spells/overnight/release98.md) |
| 7.7 | 7 | 2 | Resume reactions and ongoing choices | 7.1 3.8 4.5 | W55 | 4–10 | complete | [Phone counters](../../evidence/production/spells/7.7/r3/receipt.md) · [Joined reader](../../evidence/production/spells/8.2/r5-reader/receipt.md) · [Later actions](../../evidence/production/spells/7.7/r5/receipt.md) · [Optional save and payments](../../evidence/production/spells/8.2/r6-reader/receipt.md) · [Review](../../evidence/production/spells/overnight/reaction-resume/receipt.md) |
| 7.8 | 7 | 2 | Keep large spell lists usable | 7.2 7.4 7.5 7.6 7.7 5.8 1 | W56 | 4–11 | complete | [Review](../../evidence/production/spells/overnight/large-menus/receipt.md) · [Review](../../evidence/production/spells/overnight/phone-join/receipt.md) |
| 7 | root | 1 | Usable phone spell controls | 7.1 7.2 7.3 7.4 7.5 7.6 7.7 7.8 | W57 | 3–8 | complete | [Review](../../evidence/production/spells/overnight/phone-join/receipt.md) |
| 8.4 | 8 | 2 | Recover nested and long-lived effects | 8.2 3.8 5.8 7.7 | W58 | 5–13 | complete | [Review](../../evidence/production/spells/overnight/nested-recovery/receipt.md) · [Review](../../evidence/production/spells/overnight/context-join/N138/receipt.md) |
| 8.5 | 8 | 2 | Restore backups and older readers | 8.1 8.4 | W59 | 4–10 | complete | [Review](../../evidence/production/spells/overnight/backup-readers/receipt.md) · [Review](../../evidence/production/spells/overnight/context-join/N138/receipt.md) |
| 6.1 | 6 | 2 | Cantrips · Prove level-based scaling without spending slots | 1 2 3 4 5 7 8.3 | W60 | 3–9 | in_progress | [Fire Bolt](../../evidence/production/spells/6.1/r3-fire-bolt/receipt.md) · [Registration and scene holds](../../evidence/production/spells/engine-v3/receipt.md) · [Review](../../evidence/production/spells/overnight/early-casts/receipt.md) · [Review](../../evidence/production/spells/overnight/early-more/receipt.md) · [Review](../../evidence/production/spells/overnight/early-board/receipt.md) · [Review](../../evidence/production/spells/overnight/early-field/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-join/receipt.md) · [Review](../../evidence/production/spells/overnight/initiative/receipt.md) · [Review](../../evidence/production/spells/overnight/house-usable-91/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.2 | 6 | 2 | 1st level · Make early combat and ritual choices work | 1 2 3 4 5 7 8.3 | W61 | 4–11 | in_progress | [Goodberry](../../evidence/production/spells/6.2/r3-goodberry/receipt.md) · [Reader examples](../../evidence/production/spells/engine-v3/receipt.md) · [Review](../../evidence/production/spells/overnight/early-reach/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-next/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-riders/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-room/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-defence/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-control/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-pool/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/rank-one-more/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-86/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-one-87/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-one-88/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/house-gates-91/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/release93.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) · [Review](../../evidence/production/spells/overnight/release94.md) · [Review](../../evidence/production/spells/overnight/release95.md) · [Review](../../evidence/production/spells/overnight/release96.md) · [Five outstanding Cleric grants](../../evidence/production/spells/overnight/house-234/receipt.md) |
| 6.3 | 6 | 2 | 2nd level · Support repeat saves and unusual targets | 1 2 3 4 5 7 8.3 | W62 | 4–12 | in_progress | [Partial](../../evidence/production/spells/6.3/r3/receipt.md) · [Review](../../evidence/production/spells/overnight/images-join/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.4 | 6 | 2 | 3rd level · Connect area effects, counters and flight | 1 2 3 4 5 7 8.3 | W63 | 4–12 | in_progress | [Matrix](../../evidence/production/spells/6.4/world-r12/matrix.json) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.5 | 6 | 2 | 4th level · Cross the current data boundary | 1 2 3 4 5 7 8.3 | W64 | 5–15 | in_progress | [Partial](../../evidence/production/spells/6.5/r3/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.6 | 6 | 2 | 5th level · Sustain complex world changes | 1 2 3 4 5 7 8.3 | W65 | 5–16 | in_progress | [Partial](../../evidence/production/spells/6.6/r3/receipt.md) · [Fifth-level casts](../../evidence/production/spells/6.6/r4/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-revival/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.7 | 6 | 2 | 6th level · Verify high-level funding and timing | 1 2 3 4 5 7 8.3 | W66 | 5–16 | in_progress | [Matrix](../../evidence/production/spells/6.7/world-r12/matrix.json) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6.8 | 6 | 2 | 7th level · Verify the entire upper boundary | 1 2 3 4 5 7 8.3 | W67 | 6–18 | in_progress | [Partial](../../evidence/production/spells/6.8/r3/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-paid/receipt.md) · [Review](../../evidence/production/spells/overnight/paid-170.md) · [Review](../../evidence/production/spells/overnight/paid-177.md) · [Review](../../evidence/production/spells/overnight/rank-turns/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-hundred/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-heights/receipt.md) · [Review](../../evidence/production/spells/overnight/common/receipt.md) · [Review](../../evidence/production/spells/overnight/rank-revival/receipt.md) · [Review](../../evidence/production/spells/overnight/common-access/receipt.md) |
| 6 | root | 1 | All eight spell levels | 6.1 6.2 6.3 6.4 6.5 6.6 6.7 6.8 | W68 | 4–12 | planned | [First comparison](../../evidence/production/spells/6/r3/receipt.md) |
| 8.6 | 8 | 2 | Audit every playable case | 6 7 8.3 8.4 | W69 | 5–14 | planned | [Referral audit](../../evidence/production/spells/8.6/r3-matrices/receipt.md) |
| 8.7 | 8 | 2 | Check the current playtest | 8.5 8.6 | W70 | 4–10 | planned | — |
| 8.8 | 8 | 2 | Qualify matching phone and host inputs | 8.7 | W71 | 3–8 | planned | — |
| 8 | root | 1 | Recoverable paired candidate | 8.1 8.2 8.3 8.4 8.5 8.6 8.7 8.8 | W72 | 4–10 | planned | — |
| root | — | 0 | Deliver playable spells through 7th level | 1 2 3 4 5 6 7 8 | W73 | 4–10 | planned | — |

## Verification and release procedure

**Reuse first.** Check [growth](../../tests/production-growth-spells43.cjs), [casting](../../tests/production-casting43.cjs), [two casters](../../tests/production-two-casters43.cjs), [rooms](../../tests/room-classes44.cjs), [cards](../../tests/session-cards44.cjs), [rest](../../tests/session-rest44.cjs), [host](../../tests/classes-host44.cjs), [client](../../tests/classes-client44.cjs), [capacity](../../tests/production-session-capacity40.cjs) and [phone layout](../../tests/classes-ui44.cjs) against current inputs. Extend gaps with focused offline fixtures. Reuse unchanged evidence. For affected navigation, follow [interaction consistency](../interaction-consistency.md) and run `node tests/square-steady-ui.cjs` and `node tests/interior-controls.cjs`. Test the current campaign UI separately from those historical fixtures.

**Release during implementation.** For each finished playable update follow [AGENTS.md](../../AGENTS.md) in the same task. Check `python3 -B android/publish.py --status` before considering a resend. Increment both manifest fields for a new version, preserve package, storage and signing identity, test the paired inputs, then use `bash android/release.sh` once and check the receipt. Keep the host compatible with the enrolled client and saved readers. Report blocked, submitted or verified accurately. A previously verified matching release can supply the root receipt. Never send a duplicate to close a row. Planning, isolated fixtures and incomplete experiments do not trigger releases.

## Decisions and continuation

Revision 1 expands the three Priority 1 roadmap items. Branch 1 owns inventory, branches 2–7 implement and prove play, and branch 8 with the root owns continuity and delivery. This is the authoritative schedule for the expansion of [03](03.md). It does not close the open [Death House creator](death-house/creator.md) or [progression](death-house/progression.md) checks automatically.

Run `python3 -B tests/spells-tree.py` from the project root before resuming. The [validator](../../tests/spells-tree.py) checks records and order only. Compare existing receipts to real files, reopen stale results and refresh eligible rows. Record status and the actual linked output in the schedule. Use `planned`, `ready`, `in_progress`, `blocked`, `awaiting_verification` or `complete`. For blocked work record the missing input and restart condition. Keep sanitized evidence under `evidence/production/spells/<ID>/` with inputs, expected and observed results, outstanding batches, original estimate, actual time and affected dependents. Preserve prior ID mappings if the structure changes.

Revision 1 implementation started with Chat 3 and Chat 4. See the [consumer handoff](spells-handoff.md) before continuing. Schedule completion applies to each stated output. In particular, host contracts and isolated rules tests do not close phone, journal, paired candidate or per-spell coverage. Rows with partial evidence may have preparatory work while their acceptance dependencies are still open. All integration records require their child outputs, the stated join and a passing receipt. Rerun affected consumers after repairs and retain unrelated valid evidence.

## Work records

### 1.1 · Map the source books

- **Specific** — Give the catalog a source register covering the core books, Xanathar’s, Tasha’s and a sweep of other 2014 expansion, setting and adventure spell lists.
- **Measurable** — Cross-check two independent publication indexes. Save a difference report with edition, usable citation, inclusion reason or explicit missing input for every candidate. No silent exclusions.
- **Achievable** — Rules implementer using 2014 references and project book requests. No prerequisites.
- **Relevant** — Bounds the search beyond the free list.
- **Time-bound** — Start at kickoff. Finish the first pass in W1 (3–7 active hours, uncorrected).
- **Execution** — Separate reprints from new titles, record source access and assign unresolved books for follow-up.

### 1.2 · Trace the shipping spell paths

- **Specific** — Produce a reproducible ID census of the phone and desktop inputs for the gap report.
- **Measurable** — Compare both loaders, tables, extra allowed IDs, rituals and class lists. Save hashes and set differences. Require every observed ID to have an origin, including any release drift.
- **Achievable** — QA tester using release hashes, game runtime and build inputs. No prerequisites.
- **Relevant** — Prevents the practice demo or a menu label passing for support.
- **Time-bound** — Start at kickoff. Finish the first pass in W2 (2–5 active hours, uncorrected).
- **Execution** — Pin the current snapshot, extract IDs locally, trace creator to resolver and flag mismatches.

### 1.3 · Give each spell a stable identity

- **Specific** — Publish the versioned definition format, legacy alias map and a reader for downstream tables.
- **Measurable** — Round-trip reprints, renamed IDs and a conflicting revision. Save fixtures proving one canonical entry per rules version, no name collision and unchanged old lookups.
- **Achievable** — Rules implementer using source register and census. Requires 1.1, 1.2.
- **Relevant** — Keeps historical meaning across editions.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W5 (3–7 active hours, uncorrected).
- **Execution** — Define keys, normalize names, pin superseded rules and reject ambiguous lookups.

### 1.4 · Enumerate the full spell list

- **Specific** — Deliver cited rows by base level, school, tags and source with every mode and scaling clause indexed for the level owners.
- **Measurable** — Reconcile each book against an independently read contents list. Save counts by level and edition, including aliases. Require zero missing entries, duplicate active keys or unresolved source gaps for closure.
- **Achievable** — Rules implementer using source register and definition reader. Requires 1.3.
- **Relevant** — Defines the denominator for all eight levels.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W30 (4–10 active hours, uncorrected).
- **Execution** — Transcribe structured facts in source batches, compare totals and carry inaccessible references as open exceptions.

### 1.5 · Specify how to prove an effect

- **Specific** — Give implementers a case format for costs, target, trigger, resolution, end state, observable facts and rejected actions.
- **Measurable** — Encode a cantrip, a ritual and a persistent effect. Remove each required field in turn. Save schema results showing all valid cases accepted and all damaged cases detected.
- **Achievable** — Rules implementer using definition reader and 2014 casting references. Requires 1.3.
- **Relevant** — Makes very different spells comparable without reducing them to damage.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W6 (3–6 active hours, uncorrected).
- **Execution** — Draft expected events from the sources before coding handlers, include branches and mark inapplicable checks with reasons.

### 1.6 · Map every legal grant

- **Specific** — Hand the character system a matrix of class, subclass, feature, ancestry, feat, item and other exceptional access by edition and minimum eligibility.
- **Measurable** — Compare both directions of every source list. Save missing and extra edges. Require zero unexplained differences and a documented route even for spells with no ordinary class grant.
- **Achievable** — Rules implementer using spell list and source class tables. Requires 1.4.
- **Relevant** — Separates an available spell from a right to cast it.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W31 (4–9 active hours, uncorrected).
- **Execution** — Index restricted and optional lists, distinguish expanded choices from automatic grants and review exceptions against their source.

### 1.7 · Build independent spell fixtures

- **Specific** — Supply deterministic actor, scene, clock and expected-event fixtures for both seats and each resolution context.
- **Measurable** — Run one case twice and inject a wrong cost, wrong actor and leaked clue. Save results proving identical replays and detection of all three errors.
- **Achievable** — QA tester using case format and public test boards. Requires 1.5.
- **Relevant** — Lets engine work proceed without player data or a paid DM.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W7 (3–8 active hours, uncorrected).
- **Execution** — Choose fixed rolls and hand-derived outcomes, isolate temporary sessions and publish the reusable comparison runner.

### 1.8 · Classify every gap

- **Specific** — Give each level owner a worklist by ID, mode, legal context, shared mechanic, verified evidence and remaining blocker.
- **Measurable** — Left-join from the complete source list. Save the exception report and count table. Require one row per expected case, a single level owner and no verified claim without matching versioned evidence.
- **Achievable** — QA tester using ID census, grants, fixtures and prior receipts. Requires 1.2, 1.4, 1.5, 1.6, 1.7.
- **Relevant** — Keeps missing and book-only entries visible in every total.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W32 (4–9 active hours, uncorrected).
- **Execution** — Distinguish absent, book-only, partial, unverified and proven. Assign batches by complexity and recalculate the outstanding effort.

### 1 · Authoritative spell inventory

- **Method** — Merge the register, ID map, grant matrix, effect cases, fixtures and gap report into one versioned source list. Issue per-level worklists with a reproducible input digest.
- **Acceptance** — Independently recount each source and level. Save a reconciliation report showing one owner per case, all aliases linked, no unresolved sources and a visible status for every missing effect.
- **Responsibility** — Rules lead after all eight children pass. Allow W33 (3–8 active hours, uncorrected) for integration and verification.

### 2.1 · Separate spell access from slots

- **Specific** — Supply a per-actor casting profile recording character and class levels, casting ability, grant, preparation, permitted spell levels and resource pools.
- **Measurable** — Serialize two differently trained casters with the same spell and a noncaster. Save profiles showing separate abilities and balances, no implied grant from a slot and lossless reload.
- **Achievable** — Rules implementer using current growth tables and definition keys. Requires 1.3, 1.5.
- **Relevant** — Removes three-column assumptions before extending progression.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W8 (4–9 active hours, uncorrected).
- **Execution** — Define the new edition reader, translate disposable fixtures and keep the original reader pinned.

### 2.2 · Implement ordinary slot progressions

- **Specific** — Give full, half and partial casters source-based slot maxima and learning limits at all boundaries relevant to levels 0–7.
- **Measurable** — Compare each progression with independently entered tables immediately before and after each unlock. Save differences and require exact equality, including paths never reaching rank seven.
- **Achievable** — Rules implementer using class tables and casting profiles. Requires 2.1.
- **Relevant** — Prevents broad access through a high character level alone.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W10 (4–10 active hours, uncorrected).
- **Execution** — Load progression tables, derive proficiency and casting modifiers, and test higher-level synthetic profiles without awarding levels.

### 2.3 · Handle pact and special resources

- **Specific** — Supply separate pact slots, high-level arcanum uses and feature-specific casting counters to payment and rest.
- **Measurable** — Exercise a short rest, long rest, depleted pact pool and an independent rank-six or seven use. Save balances with exactly the permitted refreshes and no conversion into ordinary slots.
- **Achievable** — Rules implementer using Warlock rules, rest reducer and grant fields. Requires 2.1.
- **Relevant** — Supports casters whose uses follow different clocks.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W11 (4–9 active hours, uncorrected).
- **Execution** — Map recovery policies to the granting feature, implement debits and reject substitution of the wrong resource.

### 2.4 · Validate known spells and retraining

- **Specific** — Deliver legal learn, retain and swap choices for known casters, including subclass and school restrictions.
- **Measurable** — Replay valid advancement and try duplicate, too-high, restricted and excessive swaps for each path. Save option sets and require exact source counts with unchanged history on rejection.
- **Achievable** — Rules implementer using grant matrix and growth choices. Requires 2.2, 2.3, 1.6.
- **Relevant** — Maintains legal known lists as characters grow.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W34 (4–10 active hours, uncorrected).
- **Execution** — Derive candidates from grants, apply replacements in order and compare accepted choices to rebuilt history.

### 2.5 · Handle preparation and spellbooks

- **Specific** — Give prepared casters and Wizards distinct learned, copied, prepared, always-ready and ritual-access sets.
- **Measurable** — Try legal and illegal copying, changed ability, full capacity, a preparation change at the wrong time and an unprepared ritual. Record set and cost comparisons with no unauthorized additions or lost mandatory spells.
- **Achievable** — Rules implementer using preparation limits and spellbook rules. Requires 2.2, 1.6.
- **Relevant** — Keeps selection rules independent of spell execution.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W35 (4–10 active hours, uncorrected).
- **Execution** — Implement source-specific limits, copy requirements and windows, then rebuild choices after rest and reload.

### 2.6 · Resolve exceptional grants

- **Specific** — Give payment a source-specific right to cast from ancestry, feat, item, scroll, subclass, Tarocchi or other listed exception.
- **Measurable** — Use a spell with two origins. Revoke one, swap holder, exhaust a charge and try an unearned grant. Save the eligibility trace showing only valid routes, correct ability and independent costs.
- **Achievable** — Rules implementer using grant matrix, gear and class packs. Requires 2.1, 1.6.
- **Relevant** — Supports outside-list spells without letting a special grant authorize everything.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W36 (4–10 active hours, uncorrected).
- **Execution** — Attach provider, restrictions and owner to each route, revalidate ownership and compare against the grant matrix.

### 2.7 · Preserve balances through changes

- **Specific** — Deliver resource reconciliation for advancement, grant loss, interrupted rest and legitimate recovery in both seats.
- **Measurable** — Spend before a level change, cancel a rest, finish it and replay it. Save exact before and after snapshots. No duplicate refresh, negative pool or effect on the other actor may occur.
- **Achievable** — Rules implementer using actor profiles and progression history. Requires 2.2, 2.3, 2.4, 2.5, 2.6.
- **Relevant** — Protects spending between adventures and levels.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W37 (4–9 active hours, uncorrected).
- **Execution** — Match pools by stable grant, carry spent uses and apply only source-authorized resets once.

### 2.8 · Build eligible test casters

- **Specific** — Provide test-only characters covering every casting path and every reachable spell level to phone and host tests.
- **Measurable** — Derive each sheet from legal inputs, try the adjacent ineligible level and swap seats. Save the coverage table. Require exact eligibility, no fixture in production and no change to House awards.
- **Achievable** — QA tester using profiles, grants and fixture runner. Requires 2.7, 1.7.
- **Relevant** — Exercises high ranks before the campaign reaches them.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W38 (3–8 active hours, uncorrected).
- **Execution** — Generate fixtures from independent class expectations, include special lists and negative controls, then verify host reconstruction.

### 2 · Legal access and resources

- **Method** — Rebuild both sheets from grant histories and expose a single query for available spells, limits and valid payment routes. Compare all reachable thresholds using the test casters.
- **Acceptance** — Save an eligibility matrix with exact class and exception results, independent balances through rest and advancement and no high-rank unlock from an unrelated pool.
- **Responsibility** — Rules lead after all eight children pass. Allow W39 (3–8 active hours, uncorrected) for integration and verification.

### 3.1 · Define a cast request

- **Specific** — Give all clients one versioned request and read-only quote for actor, grant, mode, slot, targets, trigger and decision revision.
- **Measurable** — Quote twice, change seat or revision and submit forged totals. Save serialized quotes showing identical legal costs, zero preview writes and rejection of invalid input.
- **Achievable** — Engine implementer using session commands and casting profiles. Requires 1.5, 2.1.
- **Relevant** — Gives each entry point the same authoritative decision.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W9 (3–7 active hours, uncorrected).
- **Execution** — Specify minimal player choices, derive remaining facts on the host and publish valid and rejected examples.

### 3.2 · Check turn and trigger timing

- **Specific** — Produce an action scheduler for actions, bonus actions, reactions, readied casts and out-of-turn windows.
- **Measurable** — Try each legal order, a forbidden follow-up, a missed trigger and a declined reaction. Record turn traces with only the correct actor charged at the correct point.
- **Achievable** — Engine implementer using turn stack and fixed event traces. Requires 3.1, 1.7.
- **Relevant** — Prevents duplicate actions and illegal turn combinations.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W12 (4–10 active hours, uncorrected).
- **Execution** — Model trigger ownership and expiry, suspend the interrupted action and return control exactly once.

### 3.3 · Check casting components

- **Specific** — Return component availability, focus substitutions, equipment restrictions and a material payment plan to the quote.
- **Measurable** — Compare speech blocked, hands occupied, valid focus, exact value, insufficient value and consumed versus reusable supplies. Save item diffs matching the source with zero preview loss.
- **Achievable** — Engine implementer using inventory, equipment and source tags. Requires 3.1, 1.7.
- **Relevant** — Stops illegal casts and accidental material loss.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W13 (4–9 active hours, uncorrected).
- **Execution** — Check each requirement against current actor and environment, bind real item IDs and defer spending to commitment.

### 3.4 · Select legal targets and areas

- **Specific** — Supply one ordered target query for self, creatures, objects, points, linked targets and shaped areas in supported scenes.
- **Measurable** — Compare hand-marked cells and eligible IDs for boundary range, height, cover, corners, obscurity, blocked path and repeated targets. Record exact set matches without hidden UI markers.
- **Achievable** — World implementer using square maps, room facts and target clauses. Requires 3.1, 1.7.
- **Relevant** — Keeps spatial legality identical in preview and play.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W14 (6–14 active hours, uncorrected).
- **Execution** — Separate sight from path requirements, calculate geometry and allegiance filters, then test occupancy changes.

### 3.5 · Compute scaling and payment

- **Specific** — Return a resolved cast level, effect parameters, pool ID and debit schedule for every funded or free route.
- **Measurable** — Compare base, each higher legal slot through seven, an undersized slot, free use and cantrip threshold. Save parameter and debit vectors with zero illegal quotes or double charges.
- **Achievable** — Engine implementer using grant profiles and cost plans. Requires 3.1, 3.3, 2.2, 2.3.
- **Relevant** — Keeps scaling and payment tied to the correct resource.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W15 (4–10 active hours, uncorrected).
- **Execution** — Implement per-clause scaling for counts, targets, duration and outcomes, then compare character-level and slot-level changes separately.

### 3.6 · Run rituals and long casts

- **Specific** — Deliver resumable casting progress including ritual eligibility, elapsed time, interruption and completion.
- **Measurable** — Exercise prepared and book-based rituals, a standard long cast, interruption before completion and restart. Save time, action and resource ledgers matching the chosen route exactly once.
- **Achievable** — Engine implementer using clock, preparation rules and payment schedule. Requires 3.2, 3.3, 3.5.
- **Relevant** — Allows spells outside a single combat turn.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W16 (4–10 active hours, uncorrected).
- **Execution** — Create pending work with actor, start and remaining time, recheck conditions at boundaries and settle the correct costs.

### 3.7 · Commit or reject one cast

- **Specific** — Provide one host transaction carrying validated costs, target set, roll references and effect events into history.
- **Measurable** — Cancel before commitment, move a target, replay a command and interrupt during write. Record state digests. Invalid requests change nothing and accepted requests debit once even on a legal miss.
- **Achievable** — Engine implementer using quote, session revision and deterministic tape. Requires 3.2, 3.4, 3.5, 1.7.
- **Relevant** — Makes all future effects safe to retry through a read-only resume.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W17 (5–12 active hours, uncorrected).
- **Execution** — Revalidate mutable inputs, stage costs and outcomes together, persist once and compare duplicate responses.

### 3.8 · Resolve nested interruptions

- **Specific** — Supply resumable reaction and counter chains with distinct already-paid and pending costs.
- **Measurable** — Replay countered, counter-countered, refused and expired chains at each prompt. Save stack snapshots with exactly one final outcome per request, correct payments and original turn restored.
- **Achievable** — Engine implementer using pending turns and committed events. Requires 3.6, 3.7.
- **Relevant** — Distinguishes declining a preview from a paid spell that is stopped.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W40 (5–12 active hours, uncorrected).
- **Execution** — Bind interruptions to their exact cause, apply source ordering, unwind the stack and compare uninterrupted history.

### 3 · Authoritative casting sequence

- **Method** — Join quotes, timing, geometry, components, scaling and nested triggers at a single commit boundary. Dispatch a fixed synthetic effect to the next branch.
- **Acceptance** — Run one cast from each timing group plus a nested interruption. Preserve the ordered trace showing identical preview and commit inputs, a single legal charge and no mutation from invalid requests.
- **Responsibility** — Engine lead after all eight children pass. Allow W41 (4–10 active hours, uncorrected) for integration and verification.

### 4.1 · Resolve attacks and saves

- **Specific** — Provide per-target attacks, ability checks, saving throws, automatic outcomes and repeated saves to effect handlers.
- **Measurable** — Force both sides of thresholds, criticals, advantage cancellation, willing targets and repeat saves. Keep a hand-scored roll ledger with exact DC, modifiers, draw order and results.
- **Achievable** — Engine implementer using cast events and roll fixtures. Requires 3.7, 1.7.
- **Relevant** — Provides deterministic branches for every resolver.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W18 (4–10 active hours, uncorrected).
- **Execution** — Separate caster and target rolls, assign stable roll IDs and reuse recorded results after suspension.

### 4.2 · Apply damage and healing

- **Specific** — Resolve shared and separate rolls, multiple damage types, defenses, healing, temporary HP and failure at zero for all affected actors.
- **Measurable** — Compare mixed resistance, immunity, vulnerability, rounding, capped healing, temporary HP and downed targets. Save per-target arithmetic with exact final HP and no second application.
- **Achievable** — Engine implementer using roll ledger and life-state reducers. Requires 4.1.
- **Relevant** — Makes numerical spell results meaningful to later turns.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W19 (5–12 active hours, uncorrected).
- **Execution** — Order modifiers by source, apply the existing life-state transition once and publish a public-safe result.

### 4.3 · Track conditions and modifiers

- **Specific** — Give attack, movement, skill, defense and action queries source-bound conditions, bonuses, penalties and suppression.
- **Measurable** — Apply overlapping identical and distinct effects, immunity and removal in reverse order. Save derived-stat snapshots with correct stacking and exact baseline restored.
- **Achievable** — Engine implementer using turn events and existing condition checks. Requires 4.1.
- **Relevant** — Prevents lingering effects after a spell ends.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W20 (5–12 active hours, uncorrected).
- **Execution** — Attach effect IDs to each change, recalculate on demand and isolate separate casters.

### 4.4 · Own concentration per caster

- **Specific** — Deliver independent concentration records, replacement timing, damage checks, incapacitation and voluntary release.
- **Measurable** — Run two owners, multiple damage events, a refused switch, a failed save and lost consciousness. Save effect links and roll counts. Only the correct owner’s dependents may end.
- **Achievable** — Engine implementer using two-caster fixtures, damage events and payment boundary. Requires 4.2, 4.3.
- **Relevant** — Avoids one party member dropping another’s spell.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W21 (5–12 active hours, uncorrected).
- **Execution** — Bind one concentration source per owner, test replacement at the rule-defined instant and cascade cleanup by ID.

### 4.5 · Advance durations and triggers

- **Specific** — Schedule start, end, delay, repeat, reactivation, expiry and indefinite effects across turn and exploration time.
- **Measurable** — Cross one boundary in small steps and in one jump, pause there and resume. Save identical event order, expiry and remaining uses with no extra tick or invented elapsed time.
- **Achievable** — Engine implementer using campaign clock, turn stack and effect IDs. Requires 4.3, 3.6.
- **Relevant** — Keeps persistent effects stable outside initiative.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W22 (5–12 active hours, uncorrected).
- **Execution** — Assign a due point and unique occurrence to each trigger, reconcile clock units and process only due events.

### 4.6 · Resolve movement and persistent areas

- **Specific** — Apply forced movement, barriers, movable areas, difficult terrain and entry or stay effects to actual positions.
- **Measurable** — Trace entry, re-entry, start inside, blocked displacement, vertical crossing and an area moved onto a stationary actor. Save position maps and trigger counts matching each source clause.
- **Achievable** — World implementer using legal shapes, occupancy and event clock. Requires 3.4, 4.2, 4.5.
- **Relevant** — Makes continuing geometry affect actual play.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W42 (6–15 active hours, uncorrected).
- **Execution** — Register footprints and movement causes, evaluate contacts in order and remove footprints at termination.

### 4.7 · Control forms and created actors

- **Specific** — Supply identity-preserving form changes, summoned units, control rights, independent pools and removal to encounter and scene adapters.
- **Measurable** — Run two summons, a controller change, lost form and expiry during a pending action. Save roster diffs showing correct active sheet, turn order, overflow rules and zero orphaned actors.
- **Achievable** — Engine implementer using actor sheets, turns and duration records. Requires 4.3, 4.5.
- **Relevant** — Extends spell effects beyond existing party records.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W43 (6–16 active hours, uncorrected).
- **Execution** — Keep original actors keyed, issue temporary identities, apply source-specific overrides and restore legal control.

### 4.8 · End or suppress linked effects

- **Specific** — Give dispelling, removal, temporary suppression and special exceptions a common cleanup interface.
- **Measurable** — Test several sources on one target, unequal spell levels, suppression then return and dismissal twice. Save dependency graphs showing correct survivors, restored effects and no duplicate cleanup.
- **Achievable** — Engine implementer using active effect graph and source rules. Requires 3.8, 4.4, 4.5, 4.6, 4.7.
- **Relevant** — Ensures a spell can end without corrupting unrelated actions.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W44 (5–14 active hours, uncorrected).
- **Execution** — Select affected effects by rule, evaluate level tests, detach dependencies in order and recheck pending choices.

### 4 · Deterministic spell effects

- **Method** — Replay a mixed encounter combining a condition, shared roll, two concentrating casters, a changed form and a persistent area. Remove sources in different legal orders.
- **Acceptance** — Save event and state comparisons against manually scored checkpoints. Require the expected final actors, HP, occupancy, controls and durations with no dangling links or replay differences.
- **Responsibility** — Engine lead after all eight children pass. Allow W45 (5–13 active hours, uncorrected) for integration and verification.

### 5.1 · Connect the measured battle board

- **Specific** — Route measured-board casting through shared rules, replacing local target-count and rank assumptions in the new reader.
- **Measurable** — Play one split-target cast, a miss, a high-slot test and a blocked selection. Save board and host diffs showing identical legal outcomes, positions and balances.
- **Achievable** — Engine implementer using Tactics, creator casting and scene events. Requires 3.7, 4.2.
- **Relevant** — Makes existing tactical controls reach the shared engine.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W23 (4–10 active hours, uncorrected).
- **Execution** — Translate board coordinates and actors, dispatch events once, then compare to independent board expectations.

### 5.2 · Connect room encounters

- **Specific** — Give room combat the same cast choices and resolutions when supported by room facts. Add any missing facts required for spatial effects.
- **Measurable** — Run comparable board and room cases with known distances and a missing-geometry case. Save outcomes matching when equivalent, with missing facts flagged before spending.
- **Achievable** — World implementer using House battle reader and synthetic room geometry. Requires 3.7, 4.2.
- **Relevant** — Stops support on one board being generalized to all fights.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W46 (4–11 active hours, uncorrected).
- **Execution** — Map stable room occupants, measure required geometry and resolve missing anchors before crediting affected spells.

### 5.3 · Connect noncombat casting

- **Specific** — Offer valid exploration, travel, dialogue and rest-time casts through the same decision and cost system.
- **Measurable** — Exercise an allowed interaction, wrong actor, disallowed rest, changed scene and interrupted duration. Save state diffs matching eligible effects only and no invented rest or award.
- **Achievable** — World implementer using session powers, clock and public scene fixtures. Requires 3.6, 3.7, 4.3.
- **Relevant** — Keeps utility spells usable without entering battle.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W24 (4–11 active hours, uncorrected).
- **Execution** — Expose timing and authorized targets, invoke the shared transaction and return to the original decision.

### 5.4 · Protect knowledge and social effects

- **Specific** — Resolve detection, identification, communication, illusions and influence using per-actor evidence, languages and permitted perceptions.
- **Measurable** — Seed a known clue and a private marker. Compare blocked, successful, resisted and expired views for caster, ally and bystander. Save sanitized comparisons proving only entitled discoveries and memories persist.
- **Achievable** — World implementer using witness rules, session senses and synthetic secrets. Requires 5.3, 4.5.
- **Relevant** — Lets information spells reveal exactly what was earned.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W47 (5–14 active hours, uncorrected).
- **Execution** — Define observable facts per mode, bind witnesses and durations, then test deception and later recall.

### 5.5 · Change objects and places

- **Specific** — Deliver creation, repair, locks, destruction, terrain changes and temporary shelters as reversible or lasting world changes.
- **Measurable** — Try invalid materials, carried versus loose items, a changed passage and return after expiry. Save map and inventory diffs with correct ownership, navigability and no duplication.
- **Achievable** — World implementer using scene graph, inventory and measured obstacles. Requires 5.3, 4.6.
- **Relevant** — Gives environmental spells real consequences.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W48 (5–14 active hours, uncorrected).
- **Execution** — Identify mutable properties and their source, commit mutations and invalidate affected routes without automatically crossing.

### 5.6 · Move between locations safely

- **Specific** — Resolve short relocation, long-distance travel, alternate destinations, return and off-map stays for eligible travelers.
- **Measurable** — Use fixture maps for valid, occupied, uncertain, restricted and return destinations. Save destination, passenger and time traces. Require rule-correct outcomes and no new live regional access.
- **Achievable** — World implementer using passage anchors, route policy and synthetic destinations. Requires 5.3, 4.6.
- **Relevant** — Tests travel magic without widening the current scenario.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W49 (5–14 active hours, uncorrected).
- **Execution** — Separate campaign limits from spell restrictions, resolve destination uncertainty once and carry belongings and ongoing effects across authorized transitions.

### 5.7 · Resolve unusual and open choices

- **Specific** — Deliver spell-specific handlers for open descriptions, remote questions, complex commands, restoration and other clauses left by generic effects.
- **Measurable** — Test each residual clause with distinct valid inputs and a contradictory one. Save adjudication traces showing meaningful different legal outcomes, bounded disclosure and no silent generic success.
- **Achievable** — World implementer using unassigned clauses, public choice fixtures and host authority. Requires 1.8, 5.3, 4.7.
- **Relevant** — Stops unusual spells being reduced to text or a generic animation.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W50 (6–16 active hours, uncorrected).
- **Execution** — Inventory residuals, encode legal choices or an explicit offline adjudication path, verify the committed result and keep genuinely unresolved mechanics open.

### 5.8 · Carry effects across contexts

- **Specific** — Give saves and UI one transfer format for active effects, controlled actors, pending reactions, changed rooms and witnessed knowledge.
- **Measurable** — Traverse exploration, a room fight, a measured fight and return in legal fixture sequences. Record uninterrupted and resumed digests with identical remaining time, actors, effects and resources.
- **Achievable** — World implementer using all scene adapters and the integrated effect engine. Requires 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 4.
- **Relevant** — Closes gaps between separate runtime paths.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W51 (5–14 active hours, uncorrected).
- **Execution** — Export stable identities, translate the next scene, reconcile pending turns and compare both directions.

### 5 · World and encounter continuity

- **Method** — Apply the same effects through each applicable adapter and take them through a room change, battle, discovery and return. Rejoin controlled actors and event references by ID.
- **Acceptance** — Save one cross-context transcript per supported transition class and all rejection reasons. Require exact continuity of effects, observations and payments with zero private disclosure or unauthorized outward crossing.
- **Responsibility** — World lead after all eight children pass. Allow W52 (4–12 active hours, uncorrected) for integration and verification.

### 6.1 · Cantrips · Prove level-based scaling without spending slots

- **Specific** — Implement every base level 0 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Compare Fire Bolt at each character scaling boundary, a utility choice such as Prestidigitation on a legal object and a missed attack. Require the expected dice or object change, with no slot debit. Save the level 0 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 0 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Separates actor scaling from upcasting.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W60 (3–9 active hours, uncorrected).
- **Execution** — Bind at-will actions, resolve every utility mode and vary character level independently of class access. Repeat batches until the level has no uncovered clause.

### 6.2 · 1st level · Make early combat and ritual choices work

- **Specific** — Implement every base level 1 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Split Magic Missile across targets, compare Detect Magic with and without a legal ritual route and try replacing concentration. Require correct assignments, elapsed time, slot changes and a preserved effect on cancel. Save the level 1 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 1 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Closes the most common early adventure gaps.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W61 (4–11 active hours, uncorrected).
- **Execution** — Implement multi-target choices, reactions and ritual alternatives, then compare exploration and battle payment. Repeat batches until the level has no uncovered clause.

### 6.3 · 2nd level · Support repeat saves and unusual targets

- **Specific** — Implement every base level 2 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Try Hold Person with eligible and ineligible targets, a later save and a larger legal slot. Check a changed lock with Knock. Require exact target counts, release timing and object state. Save the level 2 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 2 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Covers persistent control and environmental changes.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W62 (4–12 active hours, uncorrected).
- **Execution** — Bind targeting restrictions and duration clauses, then exercise additional targets, repeat saves and noncreature effects. Repeat batches until the level has no uncovered clause.

### 6.4 · 3rd level · Connect area effects, counters and flight

- **Specific** — Implement every base level 3 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Exercise Fireball on a boundary, a Counterspell chain and loss of Fly. Compare exact affected cells, reaction debits and legal final positions to the hand-scored cases. Save the level 3 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 3 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Extends the three existing data entries into full source coverage.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W63 (4–12 active hours, uncorrected).
- **Execution** — Port the existing entries through the shared engine, implement omitted spells and verify countered and uninterrupted paths. Repeat batches until the level has no uncovered clause.

### 6.5 · 4th level · Cross the current data boundary

- **Specific** — Implement every base level 4 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Run Polymorph through reversion and Dimension Door with a passenger and an invalid arrival. Require correct restored sheets, passenger placement and source-specific failure costs. Save the level 4 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 4 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Proves higher ranks can change form and location without losing identity.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W64 (5–15 active hours, uncorrected).
- **Execution** — Add definitions from the independent list, resolve form and travel clauses and compare outcomes before and after a scene change. Repeat batches until the level has no uncovered clause.

### 6.6 · 5th level · Sustain complex world changes

- **Specific** — Implement every base level 5 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Try Wall of Force with a changed route and Animate Objects with varied object sizes. Compare blocked cells, control limits, turns and cleanup exactly to independent cases. Save the level 5 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 5 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Exercises persistent geometry and many controlled entities.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W65 (5–16 active hours, uncorrected).
- **Execution** — Wire object budgets, orders, barriers and removal, then stress occupied areas and controller loss. Repeat batches until the level has no uncovered clause.

### 6.7 · 6th level · Verify high-level funding and timing

- **Specific** — Implement every base level 6 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Compare Heal on an injured target and an ineligible one, Chain Lightning with secondary targets and a delayed Contingency trigger. Require exact HP, target graph, stored state and trigger count. Save the level 6 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 6 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Requires high-rank effects beyond a larger damage number.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W66 (5–16 active hours, uncorrected).
- **Execution** — Resolve special funding by eligibility, implement dependent targets and stored releases, then restart before the trigger. Repeat batches until the level has no uncovered clause.

### 6.8 · 7th level · Verify the entire upper boundary

- **Specific** — Implement every base level 7 entry, core and expansion, in all applicable contexts. Hand the coverage audit the per-ID cases and receipts from the common spell checks.
- **Measurable** — Try Teleport with controlled destination rolls, Forcecage with an escape attempt and Resurrection with missing versus valid prerequisites. Compare destination, restrictions, life state and consumption. Reject an unauthorized rank-eight grant. Save the level 7 matrix. All required cases must pass the common spell checks.
- **Achievable** — Rules implementer using level 7 worklist, shared resolvers and test casters. Requires 1, 2, 3, 4, 5, 7, 8.3.
- **Relevant** — Demonstrates actual seventh-level decisions without lifting the House cap.
- **Time-bound** — Start after prerequisites clear. Finish each batch in W67 (6–18 active hours, uncorrected).
- **Execution** — Bind travel, confinement and return-to-life clauses, exercise ordinary and exceptional grants where eligible and test the final supported boundary. Repeat batches until the level has no uncovered clause.

### 6 · All eight spell levels

- **Method** — Union all eight level matrices by canonical key and base level. Reconcile cross-level scaling and shared mechanics against the frozen inventory. Recheck earlier users of changed handlers.
- **Acceptance** — Save totals by source, level, grant and scene. Require exactly the expected ID and case sets, all receipts current, no skipped spell, and zero book-only, partial or unresolved cases.
- **Responsibility** — Rules lead after all eight children pass. Allow W68 (4–12 active hours, uncorrected) for integration and verification.

### 7.1 · Trace phone entry and return paths

- **Specific** — Give UI work a phone flow map for either seat from creation, preparation, sheet, field, combat and reaction back to the opener.
- **Measurable** — Walk a disposable client at 320×568 and 390×844. Save screen pairs and a return table with every entry, actor, cost, Back destination and existing inconsistency marked.
- **Achievable** — UI implementer using creator, growth and session screens. No prerequisites.
- **Relevant** — Identifies where a shared spell choice must behave alike.
- **Time-bound** — Start at kickoff. Finish the first pass in W3 (2–5 active hours, uncorrected).
- **Execution** — Inspect both widths, record the starting panel and trace cancel, confirm and resume before changing controls.

### 7.2 · Browse and prepare spells

- **Specific** — Present selectable, granted, prepared, book-only and unavailable spells with level, source and the actual reason for each restriction.
- **Measurable** — Compare each list against host eligibility for two classes at both widths. Save ID sets showing no missing or extra option, preserved drafts and independent selection limits.
- **Achievable** — UI implementer using phone flow map and rebuilt grant sets. Requires 7.1, 2.4, 2.5, 2.6.
- **Relevant** — Lets the player make legal choices as the list grows.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W53 (4–10 active hours, uncorrected).
- **Execution** — Group and filter by level and source, surface remaining decisions and return to the same selection after edits.

### 7.3 · Choose mode and resource

- **Specific** — Give all casting entries one selector for cast method, slot, variants, material costs and funded alternatives.
- **Measurable** — Choose the same spell from two entries at both widths, switch mode then back out. Save quote comparisons showing identical costs, actor and zero spending.
- **Achievable** — UI implementer using cast quotes, ritual flags and resource labels. Requires 7.1, 3.5, 3.6.
- **Relevant** — Avoids accidental slot or item selection.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W25 (3–8 active hours, uncorrected).
- **Execution** — Request available modes from the host, refresh the quote on change and invalidate stale choices.

### 7.4 · Aim and revise a cast

- **Specific** — Support direct and label taps, list selection, target order, repeated targets, area orientation, undo and safe cancellation.
- **Measurable** — Run both widths with a tap, approach, rotation, interrupted walk and return. Record chosen IDs, footprints and scenery frames matching host legality without unintended casts or crossings.
- **Achievable** — UI implementer using target query and interaction checks. Requires 7.3, 3.4.
- **Relevant** — Keeps targeting consistent with movement and object interaction.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W26 (4–11 active hours, uncorrected).
- **Execution** — Use one target binding per object and label, reserve control space and restore the previous mode on Back.

### 7.5 · Preview likely outcomes safely

- **Specific** — Show expected damage or healing, known success chance, duration, area, scaling and costs where knowable before spending.
- **Measurable** — Compare hand-scored cases, then change only a hidden defense. Save visible previews with exact permitted estimates or explicit uncertainty, identical hidden-case output and no RNG or state change.
- **Achievable** — UI implementer using visible quote, hand-calculated outcomes and hidden-state fixtures. Requires 7.3, 4.1, 4.2.
- **Relevant** — Implements the requested preview without revealing secrets.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W54 (4–10 active hours, uncorrected).
- **Execution** — Derive public ranges from permitted facts, label assumptions, suppress unknowable odds and compare all entry points.

### 7.6 · Confirm concentration replacement

- **Specific** — Name the current spell and new choice, offer Keep or Replace and bind the answer to that caster and active effect.
- **Measurable** — Try Keep, Back, stale Replace and confirmed Replace with two casters. Record actions, slots and focus. Only a valid confirmation may start replacement, once and for the correct actor.
- **Achievable** — UI implementer using owner effect links and quote. Requires 7.3, 4.4.
- **Relevant** — Implements Joey’s concentration failsafe.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W27 (3–7 active hours, uncorrected).
- **Execution** — Show the warning before commitment, preserve the original panel on cancel and revalidate against the host before casting.

### 7.7 · Resume reactions and ongoing choices

- **Specific** — Display reaction, decline, retarget, repeat, dismiss and remaining duration controls with the proper seat and caller.
- **Measurable** — Interrupt each kind of prompt and resume, including a declined reaction. Save screen and history pairs with matching prompt, remaining actions and turn owner and no duplicate cast.
- **Achievable** — UI implementer using pending trigger stack and effect clock. Requires 7.1, 3.8, 4.5.
- **Relevant** — Keeps multi-turn spells controllable after a disconnect.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W55 (4–10 active hours, uncorrected).
- **Execution** — Render pending choices from the session, return through nested panels and clear expired actions.

### 7.8 · Keep large spell lists usable

- **Specific** — Supply paging or staged choices, readable text fallback and accessible phone controls across every spell flow.
- **Measurable** — At both widths traverse the largest legal lists and target sets, lose the frame and resume. Record byte counts, action counts and reachable IDs. All options must remain reachable within current transport limits without clipping.
- **Achievable** — UI implementer using full catalog, capacity fixtures and session projection. Requires 7.2, 7.4, 7.5, 7.6, 7.7, 5.8, 1.
- **Relevant** — Protects high-level turns from response overflow.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W56 (4–11 active hours, uncorrected).
- **Execution** — Measure encoded requests and replies, split large queries at stable boundaries and test last-page focus and return.

### 7 · Usable phone spell controls

- **Method** — Exercise preparation to result, a canceled confirmation, a declined reaction and a resumed area selection on both screen sizes and both seats with a matched host.
- **Acceptance** — Keep screen pairs, accessible action IDs, byte counts and event records showing matching costs, safe previews, correct Back behavior, reachable choices and no clipped controls.
- **Responsibility** — UI lead after all eight children pass. Allow W57 (3–8 active hours, uncorrected) for integration and verification.

### 8.1 · Pin compatibility fixtures

- **Specific** — Give recovery tests a versioned set of disposable old and current plays with spell choices, paid balances and pending turns.
- **Measurable** — Open each with its own reader twice. Store public input hashes and normalized summaries matching between runs with no production writes or private records.
- **Achievable** — QA tester using release manifest, reader history and public tests. No prerequisites.
- **Relevant** — Provides a reliable control for future save changes.
- **Time-bound** — Start at kickoff. Finish the first pass in W4 (2–5 active hours, uncorrected).
- **Execution** — Identify supported editions, recreate public examples, freeze expected decisions and mark any unreproducible case.

### 8.2 · Persist resumable spell state

- **Specific** — Define a new session edition preserving grants, item charges, payments, pending casts, focus links, durations, choices and roll references.
- **Measurable** — Restart before and after each transaction boundary, inject a broken link and reopen an old fixture. Save normalized digests. Valid plays retain the exact next decision and invalid state fails safely.
- **Achievable** — Engine implementer using journal, edition selector, cast IDs and effect clock. Requires 8.1, 3.7, 4.4, 4.5.
- **Relevant** — Gives every spell a durable state transition.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W28 (5–12 active hours, uncorrected).
- **Execution** — Encode records by version, validate ownership, restore via the pinned reader and compare with uninterrupted history.

### 8.3 · Prove a first playable cast

- **Specific** — Give the level owners a reproducible client-to-host example covering a cantrip, a concentration spell, a replacement and one noncombat use.
- **Measurable** — Run both seats at both widths, cancel once, confirm once and drop a reply. Save screenshots and event digests matching the expected payment, focus and next turn without an extra roll.
- **Achievable** — QA tester using two-seat fixtures, phone selector and paired host. Requires 8.2, 5.1, 5.3, 7.4, 7.6.
- **Relevant** — Exposes integration errors before processing whole spell levels.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W29 (4–10 active hours, uncorrected).
- **Execution** — Use temporary public scenes and existing eligible grants, resume by reading state and carry defects to the owning task.

### 8.4 · Recover nested and long-lived effects

- **Specific** — Deliver fault-injection cases for reactions, repeated effects, forms, travel, elapsed time and delayed consequences.
- **Measurable** — Disconnect each side of a decision, replay an old request and advance a clock boundary twice. Save diffs showing no divergent roll, resource, owner, expiry, location or next action.
- **Achievable** — QA tester using journal, pending choices and all scene transitions. Requires 8.2, 3.8, 5.8, 7.7.
- **Relevant** — Tests the longest state chains that immediate casts miss.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W58 (5–13 active hours, uncorrected).
- **Execution** — Mark checkpoints in a clean history, interrupt one at a time and compare resumed and control trajectories.

### 8.5 · Restore backups and older readers

- **Specific** — Supply compatibility results for independent restores, an app upgrade, earlier parties and invalid or mismatched content.
- **Measurable** — Restore each supported fixture in a fresh profile and compare decisions and balances. Save hashes showing unchanged originals, preserved edition and safe rejection of corrupt or wrong-edition restores.
- **Achievable** — QA tester using backup reader, edition fixtures and interrupted runs. Requires 8.1, 8.4.
- **Relevant** — Protects existing players while the new rules evolve.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W59 (4–10 active hours, uncorrected).
- **Execution** — Copy fixtures, upgrade the isolated client, restore backups separately and compare old and new reader behavior.

### 8.6 · Audit every playable case

- **Specific** — Publish an independent coverage report joining every required spell and mode to character access, host, client and recovery tests.
- **Measurable** — Inject one missing ID, one stale receipt and a spell present in only one applicable context. Save detection results and a clean rerun with all levels reconciled and zero unexplained exceptions.
- **Achievable** — QA tester using frozen source register, level results and full phone flows. Requires 6, 7, 8.3, 8.4.
- **Relevant** — Prevents catalog-only or narrowly tested entries from closing the project.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W69 (5–14 active hours, uncorrected).
- **Execution** — Regenerate expected keys from sources, run the independent comparison and return defects to their owning branches.

### 8.7 · Check the current playtest

- **Specific** — Give packaging a focused regression report for both party members, the current adventure, interactions and unrelated class actions.
- **Measurable** — Use synthetic party saves and compare legal growth, interruption, return, card use, stable movement and closed exits at both widths. Save test receipts with unchanged awards, no extra crossing and no lost choice.
- **Achievable** — QA tester using paired client, historical tests and current campaign policy. Requires 8.5, 8.6.
- **Relevant** — Keeps spell expansion from changing scenario progression or controls.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W70 (4–10 active hours, uncorrected).
- **Execution** — Select impacted checks, reuse matching results, run the interaction checks in the verification procedure and investigate any changed state.

### 8.8 · Qualify matching phone and host inputs

- **Specific** — Hand off a reproducible paired candidate with exact inputs, intended version, upgrade path and rollback-compatible reader selection.
- **Measurable** — Use an isolated build and matched host. Record hashes, package identity and payload audit. Require startup, cast and resume on that pair, safe version mismatch, no private inputs, test fixtures or retired demos shipped.
- **Achievable** — Release implementer using release scripts, manifest, load lists and client regression report. Requires 8.7.
- **Relevant** — Establishes which build actually passed.
- **Time-bound** — Start after prerequisites clear. Finish the first pass in W71 (3–8 active hours, uncorrected).
- **Execution** — Compare upstream changes, stage the reader and client together, exercise an isolated upgrade and freeze the verified inputs before delivery.

### 8 · Recoverable paired candidate

- **Method** — Reconcile the source report, player flows, compatibility runs, interruptions and actual candidate hashes. Stage the matching host and run the signed-input readiness checklist with one release owner.
- **Acceptance** — Save a candidate manifest linked to current passing receipts. Reject missing tests, obsolete hashes, changed progression, incompatible readers or extra package content. A disposable build alone provides no phone receipt.
- **Responsibility** — Release lead after all eight children pass. Allow W72 (4–10 active hours, uncorrected) for integration and verification.

### root · Deliver playable spells through 7th level

- **Method** — Reconcile the eight signed-off outputs, repeat the joined public journey on the matched build and follow the delivery procedure in this plan. Bind the spell report, host revision, APK digest and phone receipt to one release.
- **Acceptance** — Require exact inventory equality, accepted and rejected play from both seats, restored state identical to control, unchanged earlier plays and current signed inputs. Record the matching ZeroTier VERIFIED or INSTALLED receipt before closing. PUBLISHED stays awaiting_verification. Report installation and physical gameplay only when observed.
- **Responsibility** — Release lead after all eight children pass. Allow W73 (4–10 active hours, uncorrected) for integration and verification.
