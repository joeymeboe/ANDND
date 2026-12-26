# Mystic and Mystic Expansion

[Priority 2 in the backlog](../../ROADMAP.md#priority-2--mystic-and-mystic-expansion) · [Production index](README.md) · Revision 3 · December 15, 2026 · **Desktop previews through level 5**

[Run receipt](../../evidence/production/mystic/v1/receipt.md) · [Review by Order and power](../../evidence/production/mystic/v1/review.csv) · [Builder guide](../../campaign/character-build/mystic/README.md)

**December 16, 2026 · Eleven-Order run.** Joey excluded Clairvoyant from this level 5 pass. [Class engine v2 evidence](../../evidence/production/character-engines/mystic5/receipt.md) covers all 110 selected progression steps, a compact editor check and 592 desktop power cases. The broader twelve-Order milestone below stays open. Levels 4–5 use test awards and leave House progression unchanged.

## What counts as playable

Create either adventurer as a Mystic, choose any of twelve Orders, learn powers from both sources and see exactly what a decision costs before confirming it. Move between exploration and combat, get interrupted mid-decision and resume on phone or desktop with the same choices, effects and remaining psi. A player with two Mystics controls each independently.

**One milestone for both sources.** All twelve Orders have equal priority. The milestone is levels 1–5. Keep Death House awards through level 3, with disposable level entitlements for 4 and 5. Close #4 at playable level 5. Later growth follows the [all-class sequence](../../TODO.md) after priority work. A listed but unusable ability keeps its coverage row open. No source package can be dropped to make a release appear complete.

**Brain Tree XX** resolves to **6 × 2**. Six deliverables cover the class, six original Orders, six expansion Orders, powers, shared mechanics and player verification. Each has six children. This gives each Order an independent acceptance check and keeps the five discipline families and the talent library separate from class grants. All **36 SMART tasks and 7 integrations** are expanded, including the root, for **43 records**. The schedule below owns status and evidence for this item. Existing backlog priorities and the original 32 schedules are unchanged.

| Requirement | Observable acceptance | Responsible records |
| --- | --- | --- |
| R1 · Build and advance | Reconstruct legal starting equipment, learning and every common feature at its earned level in both seats. | 1, 6.1, 6.3 |
| R2 · Twelve Orders | Each Order passes its own grants, special mechanics, choices and denial cases without another Order's privileges. | 2, 3, 6.3 |
| R3 · All reachable powers | Both sources reconcile down to each focus, talent, option, cost and nested outcome. The game resolves every eligible effect in its allowed contexts. | 4, 5, 6.4 |
| R4 · Progression boundaries | Verify all five levels. During this milestone no Mystic can advance past 5, and the campaign still grants only earned advances. | 1.3, 6.3, 6.5 |
| R5 · Continuity | Both clients preserve identity, state and hidden information through cancellation, recovery, rest and an interrupted decision. Matched device evidence accompanies final acceptance. | 5, 6, root |

## Find the work

[Execution schedule](#execution-schedule) · [Interface agreements](#agreements-between-branches) · [Next actions](#decisions-and-continuation)

| Branch | Contents |
| --- | --- |
| [1 · Class](#11--establish-the-2017-class-reference) | Source review, starting choices, common features, known powers and advancement |
| [2 · Original Orders](#21--avatar--initiative-and-armor) | Avatar, Awakened, Immortal, Nomad, Soul Knife and Wu Jen |
| [3 · Expansion Orders](#31--ascetic--unarmed-techniques-and-resonance) | Ascetic, Blade, Unbound, Exorcist, Faceless and Clairvoyant |
| [4 · Powers](#41--activate-every-eligible-talent) | Talents and five discipline families, with both sources in each family |
| [5 · Runtime](#51--define-actor-owned-proposals-and-receipts) | Costs, focus, effects, space, knowledge and persistent decisions |
| [6 · Verification](#61--choose-an-order-and-advance-on-a-phone) | Phone controls, the 120 character checks, effect coverage, recovery and delivery |

## Starting evidence and open decisions

- **Base rules.** Use the [2017 playtest document](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf), especially pages 2–10 and 27–28, with ANDND's 2014 rules. The baseline below excludes Order bonuses. Verify it again at 1.1 before using it as the test oracle. Do not substitute a newer psionic class.
- **Expansion.** Use [Xhevo's Mystic Expansion article](https://www.nexusmods.com/baldursgate3/articles/390) for the additional Orders and powers. Its published overview and indexed sections were available for planning. The full page could not be read end to end here. Its overview identifies 31 disciplines. That number is a reconciliation starting point. At 1.2 verify the complete lists, including referenced card effects, spirit capabilities, random outcomes, form actions and any additional talents. Record a specific unresolved dependency wherever a description alone does not establish how to run an effect.
- **Source handling.** Capture edition, section and identifiers with original implementation notes. Keep private source text and traces outside the client. Implement mechanics in ANDND without importing mod code or game assets. The UA governs shared progression. Apply documented expansion exceptions at their stated scope. For ambiguous rules follow the [project review procedure](first-session.md), preserve competing readings privately and hold only the affected decision. In particular, distinguish the activation limit for a discipline from other feature expenditures, daily renewal from a rest, and raw dice from modified outcomes.
- **Existing project.** [0.46](../../PROJECT_LOG.md) is the planning baseline. The [previous class checks](../../evidence/production/classes44/verified.md) cover growth, room and board differences, Android-sized controls and replay. The [current advancement table](../../game/advancement44.js) separates a 20-level ceiling from supported paths. Mystic needs a new path and grants. Preserve pre-Mystic readers and the separate legacy trial. Check for a newer baseline when implementation starts.
- **Boundaries.** No regional access, new awards, invented rest permission, multiclass rules, additional models or live AI work. Rest and information checks use authorized disposable fixtures if the House lacks the necessary event. Missing campaign permission and missing mechanics are separate findings. A fixture proves mechanics only. No testing with player saves, account credentials or real speech.

| Class level | Proficiency | Base talents | Base disciplines | Maximum psi | Discipline limit |
| --- | --- | --- | --- | --- | --- |
| 1 | +2 | 1 | 1 | 4 | 2 |
| 2 | +2 | 1 | 1 | 6 | 2 |
| 3 | +2 | 2 | 2 | 14 | 3 |
| 4 | +2 | 2 | 2 | 17 | 3 |
| 5 | +3 | 2 | 3 | 27 | 5 |

**Example acceptance case.** A level-three Mystic with 14 psi can use a three-point discipline option. Preview and cancellation leave 14. A valid confirmation leaves 11. Restoring the receipt still shows 11. A four-point option must be refused despite the available balance. In a separate eligible fixture, completing a long rest restores the pool. The other adventurer's points never change. See the [class table and spending rules](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=3).

## Agreements between branches

The following are proposed interfaces. Their producer checks them against the active reader before implementation. They are reference inputs for planning, so a consumer can prepare fixtures without waiting for a future release.

| Owner | Input and output | Consumers and safeguards |
| --- | --- | --- |
| 1.1 and 1.2 | Each reference row has a source revision, page or heading, stable ID, type, family, grants, level or cost restrictions, named effects, contexts and unresolved fields. | 1.5 and 2–4 join by ID. Preserve separate variants under a name collision. Indexing an unknown is allowed. Marking its gameplay complete is forbidden. |
| 1.3–1.6 | [Creator](../../game/creator-classes.js), [gear](../../game/creator-gear.js) and [growth](../../game/creator-growth43.js) consume a versioned build and ordered picks. Return legal choices, derived profile, training and owned resources. | 2 and 3 supply typed grants. 6 reads the same valid menus. Keep permanent grants, temporary benefits and expendable balances distinct. |
| 2 and 3 | Each Order supplies its additional choices, feature triggers, eligibility and state transitions at the reviewed level. | 5 owns shared resolution. The Order definition never writes a journal, grants an award or supplies dice. |
| 4 | Each power supplies activation timing, targets, legal prices, modifiers, save or attack, effect, duration, concentration, termination and evidence key. | A family describes provenance and restricted picks. Do not restrict general learning to that family by default. Apply the Intelligence-based DC and attack formula wherever the rule uses them. |
| 5.1–5.3 | A proposal binds reader version, actor, decision revision, granted ability, price tier, funding and permitted targets. The game recomputes all legality and records actual debits, rolls and effects once. | Keep a single psychic focus independent from concentration. A talent costs no psi and offers no focus. Share one concentration slot with spells, honor overlap and replacement rules, and record exact end triggers. |
| 5.4–5.6 | [Tactics](../../game/tactics.js), [room encounters](../../campaign/dm-house-battle43.cjs), [exploration](../../campaign/session-powers43.cjs), [rest](../../campaign/session-rest43.cjs) and the [desktop session](../../campaign/session-desktop40.cjs) transfer only authorized state and timing. | The [journal](../../campaign/session-journal40.cjs) owns commits. Store trusted event IDs, effect owner, target, expiry, consumed triggers and random results. Project only currently permitted labels and decisions to clients. |
| 6 | [Creator UI](../../game/creator-ui.js) and [campaign client](../../game/campaign-app.js) use the same offer and receipt. | Reuse the [interaction conventions](../interaction-consistency.md), [host tests](../../tests/classes-host44.cjs) and [mobile checks](../../tests/classes-ui44.cjs). Distinguish a browser viewport, Android emulator, physical device, published update and installed result. |

**Spell coordination.** The [spells item](../../ROADMAP.md#priority-1--all-spells-through-7th-level) belongs to the other chat. It owns spell definitions and shared spell behavior. For each explicit reference, Mystic records the spell ID and version, eligible targets, exception to ordinary costs or components, result and timing. The Mystic adapter owns the grant and pays only the specified resource. It may reuse an effect without granting the spell. Use synthetic adapters to develop independently. Replace each stand-in with the corresponding verified effect before accepting that row. Missing spell support blocks only that consumer and its dependent checks. No whole-spell-project completion gate.

Use the [spell plan's interfaces](spells.md#scope-decisions-and-interfaces) as reference specifications. Speak with Dead in 3.4 is one example. Map the spell plan's identity and case keys (1.3 and 1.5) to the Mystic source register, its offer and commit fields (3.1 and 3.7) to 5.1, and its concentration, timing and transition fields (4.4, 4.5 and 5.8) to 5.3 and 5.6. The shared service resolves the referenced effect once. The Mystic adapter supplies the special grant. Test that this route grants no general casting access.

**Coverage method.** Start from the [UA family index](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=10) and [expansion overview](https://www.nexusmods.com/baldursgate3/articles/390). The five original family counts are 8, 9, 10, 5 and 8. The respective expansion counts are 6, 6, 6, 6 and 7. Treat the 71 index entries as candidates, reconcile revisions and duplicates, then count individual effects. Never assume one discipline equals one action. For a variable price, implement each legal tier through five and deny gaps. Check grants and exceptional effects separately before excluding a higher-cost mode. Repeat the same coverage method in small mixed-source batches. Keep each branch open until all its eligible rows pass.

| Coverage field | Required result |
| --- | --- |
| Identity | Exact source, Order or family, power, mode, price, minimum level, role, context and rules revision. |
| Positive case | Expected and observed offer, confirmation, action and resource change, dice, affected subjects, duration and final outcome. Use a known input and an independently derived expectation. |
| Negative case | Invalid grant, payment, target, timing or replay. No unauthorized change, random draw or hidden information. Distinguish a legal failed attack or save from an invalid action. |
| Continuity | Before and after state, interrupted and uninterrupted histories, expiration and cleanup. Effects valid only in specific contexts need a documented reason for exclusions. |
| Result | Passing evidence, an explicit source exclusion, or an open gap with its owner and resolution. A missing definition, blocked test or unsupported effect cannot count as a pass. |

## Execution schedule

**Uncorrected estimates.** All work windows below are original forecasts for one implementer rotating between the proposed roles. No comparable estimate-to-actual calibration is available. Total active effort is **374–861 hours**, including **30–73 hours** for the seven integrations. Work through the synthetic runtime join at W14 accounts for **88–193 hours**. The proposed sequence through the original Order join at W33 accounts for **286–647 hours** including interleaved expansion and power work. These are planning allowances for development and focused verification. No delivery date or spending budget was supplied.

**Timing is provisional.** Re-estimate after reconciling the source tables and measuring an original and an expansion case in each effect family. Preserve these forecasts beside actual effort. Confidence is lower for nested effects, forms, summons and device access. Elapsed time depends on work availability, source access, individual shared effects, integration and access to a suitable device. Those waits are unknown and excluded from active hours. No parallel speedup is assumed.

**Reading the schedule.** Each W number is one proposed work window. The Needs column lists completion dependencies. Only the entries with no prerequisites are ready at revision 1. Independent work may proceed if any specific input is delayed. Interleave source sets, reserve the shared writer and device for one operator at a time, and use the same acceptance standard for both sets. The final column describes expected outputs until evidence is linked.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Planned handoff or evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Establish the 2017 class reference | — | W1 | 3–6 | complete | [Class through 5](../../campaign/character-build/mystic/ua-class/receipt.md) and [power index](../../campaign/character-build/mystic/ua-powers/receipt.md). Later progression deferred. · [0.66 review](../../evidence/production/spells/overnight/mystic-review/receipt.md) |
| 1.2 | 1 | 2 | Reconcile the expansion with the base rules | — | W2 | 5–12 | complete | [Expansion review](../../campaign/character-build/mystic/expansion/receipt.md) and [open decisions](../../evidence/production/mystic/v1/review.csv). Full source confirmation pending. · [Review](../../evidence/production/spells/overnight/mystic-bridge/receipt.md) |
| 5.1 | 5 | 2 | Define actor-owned proposals and receipts | — | W3 | 4–8 | complete | [Resource decisions](../../campaign/character-build/mystic/ledger.cjs) and [offline replay](../../evidence/production/mystic/v1/checks.json). Scene target coverage remains. · [Review](../../evidence/production/spells/overnight/mystic-bridge/receipt.md) |
| 1.3 | 1 | 2 | Represent five levels and gate playable grants | 1.1 | W4 | 4–8 | complete | Advancement rows and boundary tests · [Review](../../evidence/production/spells/overnight/mystic-review/n67/receipt.md) |
| 1.4 | 1 | 2 | Build the starting sheet and equipment | 1.1 1.3 | W5 | 5–10 | complete | [Both starting sheets and legal kits](../../evidence/production/spells/overnight/mystic-gear-next/receipt.md) · [0.69](../../evidence/production/spells/overnight/release69.md) |
| 1.5 | 1 | 2 | Validate learned and bonus powers | 1.1 1.2 1.3 | W6 | 6–12 | complete | Learning and replacement validator · [Review](../../evidence/production/spells/overnight/mystic-bridge/receipt.md) |
| 5.2 | 5 | 2 | Enforce psi spending, focus and recovery | 1.3 5.1 | W7 | 8–16 | complete | Point ledger and focus transitions · [Review](../../evidence/production/spells/overnight/mystic-pools/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-resource-join/receipt.md) |
| 5.3 | 5 | 2 | Resolve effects and shared concentration | 5.1 5.2 | W8 | 12–28 | complete | Typed effect resolver and clocks · [Review](../../evidence/production/spells/overnight/mystic-pools/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-omens-more/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-concentration-join/receipt.md) |
| 5.4 | 5 | 2 | Validate space, movement and controlled entities | 5.1 | W9 | 10–24 | complete | Measured target and placement service · [Review](../../evidence/production/spells/overnight/mystic-measure/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-space-join/receipt.md) |
| 5.5 | 5 | 2 | Restrict perception, communication and testimony | 5.1 | W10 | 8–18 | complete | Subject and observer contract · [Review](../../evidence/production/spells/overnight/mystic-measure/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-senses-join/receipt.md) |
| 1.6 | 1 | 2 | Apply the common level features | 1.3 1.4 5.2 5.5 | W11 | 6–12 | complete | Common feature lifecycle · [Review](../../evidence/production/spells/overnight/mystic-common-join/receipt.md) |
| 1 | root | 1 | Reconstruct the base Mystic | 1.1 1.2 1.3 1.4 1.5 1.6 | W12 | 3–7 | complete | Class contract and replayed sheets · [Review](../../evidence/production/spells/overnight/mystic-foundation-join/receipt.md) |
| 5.6 | 5 | 2 | Connect the desktop, room and board writers | 5.2 5.3 5.4 5.5 | W13 | 10–22 | complete | Joined runtime and recovery trace · [Review](../../evidence/production/spells/overnight/mystic-writer-join/receipt.md) |
| 5 | root | 1 | Verify the shared psionics runtime | 5.1 5.2 5.3 5.4 5.5 5.6 | W14 | 4–10 | complete | Joined synthetic action trace · [Review](../../evidence/production/spells/overnight/mystic-foundation-join/receipt.md) |
| 6.1 | 6 | 2 | Choose an Order and advance on a phone | 1 5.1 | W15 | 8–16 | complete | Creator and growth controls · [Review](../../evidence/production/spells/overnight/mystic-phone-join/receipt.md) |
| 6.2 | 6 | 2 | Show focus, prices, targets and pending choices | 5 6.1 | W16 | 10–22 | planned | Phone and desktop power controls |
| 2.1 | 2 | 2 | Avatar — initiative and armor | 1.4 1.5 5.4 | W17 | 3–6 | complete | Avatar grant and encounter cases · [Review](../../evidence/production/spells/overnight/mystic-avatar-join/receipt.md) |
| 3.1 | 3 | 2 | Ascetic — unarmed techniques and resonance | 1.4 1.5 5.2 5.3 | W18 | 6–12 | complete | Ascetic attack and healing traces · [Review](../../evidence/production/spells/overnight/mystic-next-join/receipt.md) |
| 4.1 | 4 | 2 | Activate every eligible talent | 1.1 1.2 5.1 5.3 5.4 5.5 | W19 | 8–18 | complete | Talent manifest and zero-cost cases · [Review](../../evidence/production/spells/overnight/mystic-talents-join/receipt.md) |
| 2.2 | 2 | 2 | Awakened — investigate a held object | 1.4 1.5 5.3 5.5 | W20 | 8–18 | complete | Investigation and sensor scenarios · [Review](../../evidence/production/spells/overnight/mystic-blade-join/awakened/receipt.md) |
| 3.2 | 3 | 2 | Blade — switch styles and pay for techniques | 1.4 1.5 5.2 5.4 | W21 | 8–18 | in_progress | Style and maneuver matrix · [Review](../../evidence/production/spells/overnight/mystic-blade-join/receipt.md) |
| 4.2 | 4 | 2 | Apply Avatar disciplines from both sources | 1.1 1.2 5.2 5.3 5.4 | W22 | 18–42 | in_progress | Avatar family coverage · [Review](../../evidence/production/spells/overnight/mystic-avatar-join/avatar/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-208/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-211/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-214/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-225/receipt.md) |
| 2.3 | 2 | 2 | Immortal — durability and recurring protection | 1.4 1.5 5.3 | W23 | 4–8 | complete | Immortal defense matrix · [Review](../../evidence/production/spells/overnight/mystic-orders-join/immortal/receipt.md) |
| 3.3 | 3 | 2 | Unbound — deterministic surge outcomes | 1.5 5.2 5.3 5.4 | W24 | 14–32 | in_progress | Surge table and replay corpus · [Review](../../evidence/production/spells/overnight/mystic-orders/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-expansion-join/unbound/receipt.md) |
| 4.3 | 4 | 2 | Apply Awakened disciplines from both sources | 1.1 1.2 5.2 5.3 5.5 | W25 | 22–52 | in_progress | Awakened family coverage · [Review](../../evidence/production/spells/overnight/mystic-avatar-join/awakened/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-231/receipt.md) |
| 2.4 | 2 | 2 | Nomad — temporary training and return reaction | 1.4 1.5 5.2 5.4 | W26 | 7–15 | complete | Nomad history and reaction tape · [Review](../../evidence/production/spells/overnight/mystic-orders-join/nomad/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-orders-join/nomad-guard/receipt.md) |
| 3.4 | 3 | 2 | Exorcist — wards, spirits and communication | 1.5 5.2 5.3 5.4 5.5 | W27 | 16–36 | in_progress | Spirit roster, ward and witness receipts · [Review](../../evidence/production/spells/overnight/mystic-expansion-join/exorcist/receipt.md) |
| 4.4 | 4 | 2 | Apply Immortal disciplines from both sources | 1.1 1.2 5.2 5.3 5.4 | W28 | 22–54 | in_progress | Immortal family coverage · [Review](../../evidence/production/spells/overnight/mystic-disciplines-188/immortal/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-201/movement/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-206/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-211/receipt.md) · [Bestial Claws](../../evidence/production/spells/overnight/mystic-235/receipt.md) · [Soul Harvest and Souleater](../../evidence/production/mystic/soul-reaper/receipt.md) |
| 2.5 | 2 | 2 | Soul Knife — hands, parry and enhancements | 1.4 1.5 5.2 5.3 | W29 | 6–12 | in_progress | Soul Knife equipment and timing cases · [Review](../../evidence/production/spells/overnight/mystic-orders-join/soul-knife/receipt.md) |
| 3.5 | 3 | 2 | Faceless — social checks and reversible forms | 1.4 1.5 5.3 5.4 5.5 | W30 | 12–28 | in_progress | Form overlays and social checks · [Review](../../evidence/production/spells/overnight/mystic-expansion-join/faceless/receipt.md) · [Check adapter](../../evidence/production/mystic/faceless-check/receipt.md) |
| 4.5 | 4 | 2 | Apply Nomad disciplines from both sources | 1.1 1.2 5.2 5.3 5.4 5.5 | W31 | 18–46 | in_progress | Nomad family coverage · [Review](../../evidence/production/spells/overnight/mystic-disciplines-188/nomad/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-222/receipt.md) |
| 2.6 | 2 | 2 | Wu Jen — elemental resistance exception | 1.4 1.5 5.2 5.3 | W32 | 4–9 | in_progress | Wu Jen damage decision table · [Review](../../evidence/production/spells/overnight/mystic-orders-join/wu-jen/receipt.md) |
| 2 | root | 1 | Verify the six original Orders | 2.1 2.2 2.3 2.4 2.5 2.6 1 5 | W33 | 4–10 | planned | Original Order integration report |
| 3.6 | 3 | 2 | Clairvoyant — cards, omens and die floors | 1.5 5.1 5.2 5.3 | W34 | 12–28 | in_progress | Independent card state and roll cases · [Review](../../evidence/production/spells/overnight/mystic-orders/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-omens/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-omens-more/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-expansion-join/clairvoyant/receipt.md) |
| 3 | root | 1 | Verify the six expansion Orders | 3.1 3.2 3.3 3.4 3.5 3.6 1 5 | W35 | 6–14 | planned | Expansion integration report |
| 4.6 | 4 | 2 | Apply Wu Jen disciplines from both sources | 1.1 1.2 5.2 5.3 5.4 | W36 | 24–58 | in_progress | Wu Jen family coverage · [Review](../../evidence/production/spells/overnight/mystic-disciplines-194/wu-jen/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-201/grasp/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-201/movement/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-211/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-214/receipt.md) · [Review](../../evidence/production/spells/overnight/mystic-218/receipt.md) |
| 4 | root | 1 | Reconcile the complete power library | 4.1 4.2 4.3 4.4 4.5 4.6 1 5 | W37 | 6–14 | planned | Unified power and option index · [Review](../../evidence/production/spells/overnight/mystic-disciplines-194/rollup/receipt.md) |
| 6.3 | 6 | 2 | Rebuild all 120 character milestones | 1 2 3 6.1 | W38 | 6–14 | planned | [110 selected steps passed](../../evidence/production/character-engines/mystic5/progression.json). Clairvoyant outside this run. |
| 6.4 | 6 | 2 | Verify every power in its legal contexts | 2 3 4 5 6.2 | W39 | 14–36 | planned | [592 rows reviewed](../../evidence/production/character-engines/mystic5/powers.json). 115 held. Gameplay coverage remains open. |
| 6.5 | 6 | 2 | Recover the same decision across versions | 5 6.2 6.3 6.4 | W40 | 8–20 | planned | Cold restore and compatibility receipts |
| 6.6 | 6 | 2 | Qualify a matched phone and desktop candidate | 6.3 6.4 6.5 | W41 | 5–12 | planned | Candidate and device evidence |
| 6 | root | 1 | Approve the player journey | 6.1 6.2 6.3 6.4 6.5 6.6 | W42 | 4–10 | planned | Matched candidate review |
| root | — | 0 | Accept Mystic and Mystic Expansion together | 1 2 3 4 5 6 | W43 | 3–8 | planned | Final scope and release receipt |

## Work records

### 1.1 · Establish the 2017 class reference

- **Specific** — Index the 2017 PDF by page, feature, Order, talent, discipline, focus and option. Record prerequisites, spend bands, ability scaling, rest triggers and any cross-referenced effect. Provide stable source keys to the creator and powers work.
- **Measurable** — Independently count the class table and compare the printed index with descriptions. Reconcile the first five levels, six Orders, 12 talents and 40 indexed disciplines. Record unmatched descriptions and resolve every discrepancy or document its exact impact before claiming an affected power.
- **Achievable** — Rules researcher using the linked UA PDF, its tables and a local comparison script. No prerequisites.
- **Relevant** — Provides the base rules for R1 and distinguishes a class level from a psi cost.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours through verification (medium confidence, uncorrected).
- **Execution** — Record the edition and digest, enumerate headings and modes, cross-check tables, then sample the first and last legal cost of each variable entry.

### 1.2 · Reconcile the expansion with the base rules

- **Specific** — Index the author's expansion by Order, discipline family, option and auxiliary table. Track special effects such as cards, spirits, surges and form actions, any added talents, and differences from 2014 conventions.
- **Measurable** — Compare the overview against the detailed lists and all referenced tables. Save one entry for every published item with source section, revision and either precise mechanics or the missing fact. The six Orders and 31 overview disciplines must reconcile. Reject a test import with a missing table silently treated as complete.
- **Achievable** — Rules researcher using the linked article, authorized supplemental references and the project's rules review policy. Provisional coverage of complete tables requires a readable, versioned copy at execution. No prerequisites.
- **Relevant** — Gives R2 and R3 the same source discipline as the original class without substituting unverified rules.
- **Time-bound** — W2, at implementation start. Allow 5–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Check author revisions, separate examples and comments from mechanics, map terminology and isolate any conflict. Seek a cited ruling or the missing authorized excerpt for just that row. Export the decision register even when a dependent effect must wait.

### 5.1 · Define actor-owned proposals and receipts

- **Specific** — Specify how the creator, desktop authority and client exchange a learned power, permitted price, source actor, selected targets, timing and result. Model cancel, retry and interrupted commands without game mutations during preview.
- **Measurable** — Record a round trip per target kind and negative cases for altered cost, forged outcome, wrong actor, wrong revision and duplicate confirmation. Preview and cancel must leave the canonical state and dice unchanged. A replayed commit returns its one existing result.
- **Achievable** — Runtime developer using the current desktop decision interface, public fixtures and the provisional contract in this plan. No prerequisites.
- **Relevant** — Supplies the common R5 contract that lets Orders and effects progress independently of UI changes.
- **Time-bound** — W3, at implementation start. Allow 4–8 active hours through verification (medium confidence, uncorrected).
- **Execution** — Trace a working class decision, write minimal valid and invalid messages, test canonical encoding and document version routing for the new reader.

### 1.3 · Represent five levels and gate playable grants

- **Specific** — Add a single-class Mystic path to the shared advancement schedule. Store levels 1–5 with independent implemented and earned ceilings. Supply the 1–5 known counts, proficiency, pool and limit to growth and validation.
- **Measurable** — Reconstruct a level-5 character. Record matches against all five baseline rows and zero successful player requests for skipped, unearned, repeated, fractional or above-ceiling grants.
- **Achievable** — Progression developer using Advancement44, CreatorGrowth and the existing advancement test fixtures. Requires 1.1.
- **Relevant** — Stops later table entries from changing the live campaign or opening unfinished levels under R4.
- **Time-bound** — W4, after prerequisites clear. Allow 4–8 active hours through verification (medium confidence, uncorrected).
- **Execution** — Register a versioned class ID, route earned steps through the ordinary validator and exercise both serialized legitimate offers and altered input.

### 1.4 · Build the starting sheet and equipment

- **Specific** — Feed the Mystic's base health, saves, skills, training, gear alternatives and alternative starting funds through Creator 2. Leave a typed slot for the level-one Order and its additional grants.
- **Measurable** — Construct both party roles with each gear alternative and the funds route. Save derived statistics, choice lists and spending receipts. Require legal training and quantities, no duplicate skill, no mixed free kit and purchase, and no undeclared spell slots.
- **Achievable** — Creator developer using CreatorClasses, CreatorGear, CreatorOrigins and prior gear fixtures. Requires 1.1, 1.3.
- **Relevant** — Supplies a legal foundation for every R1 build while keeping class and Order equipment separate.
- **Time-bound** — W5, after prerequisites clear. Allow 5–10 active hours through verification (medium confidence, uncorrected).
- **Execution** — Generate the base draft, resolve overlap with backgrounds, rebuild from selected IDs, and compare health, inventory, defense and save proficiencies after serialization.

### 1.5 · Validate learned and bonus powers

- **Specific** — Separate unrestricted learning from restricted bonus grants. Resolve known talents, known disciplines and optional replacements on each earned step, with provenance for each choice. Offer both sources wherever eligible.
- **Measurable** — Use constrained and unrestricted test grants through five levels. Record each available menu and accepted delta. Require exact base counts plus entitled bonuses, legal cross-family choices and one permitted replacement. Refuse duplicate, unknown, stale and excess choices, a misplaced bonus and an unsupported substitution.
- **Achievable** — Progression developer using the two registers and CreatorGrowth. Provisional handling of replacement of restricted bonus picks must be settled from the reviewed rules before approving that case. Requires 1.1, 1.2, 1.3.
- **Relevant** — Prevents R1–R3 from confusing a discipline's family with an exclusive class restriction.
- **Time-bound** — W6, after prerequisites clear. Allow 6–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Normalize the choices, retain each grant origin, test replacement with an active focus and handle loss of eligibility explicitly. Recompute the full history before accepting a change.

### 5.2 · Enforce psi spending, focus and recovery

- **Specific** — Track current points, derived maximum, activation limit, selected focus, per-use eligibility, rest and day counters. Settle fixed, ranged, stepped, modified and waived prices on the authoritative actor.
- **Measurable** — Record boundary cases for every level at zero, exact cost, one short and one over the limit. Check switch, incapacity, use of a different discipline, interrupted rest, short rest, long rest and a duplicate receipt. Require one focus at most, a legal bonus action and no negative, excessive or duplicate balance change.
- **Achievable** — Runtime developer using the class table, session rest receipt, current action economy and synthetic clocks. Requires 1.3, 5.1.
- **Relevant** — Provides R3 resource safety for talents, disciplines and independently specified Order features.
- **Time-bound** — W7, after prerequisites clear. Allow 8–16 active hours through verification (low confidence, uncorrected).
- **Execution** — Validate the selected tier before rolling, separate listed cost from actual debit, emit an eligible-spend event once, and compare each restored ledger with uninterrupted play.

### 5.3 · Resolve effects and shared concentration

- **Specific** — Provide game-owned attacks, saves, damage, healing, buffs, ongoing effects, interrupts, expiry and concentration checks. Reuse reviewed spell effects only when a rule calls for them. Preserve independent focus.
- **Measurable** — Record successful and failed saves, resistance and immunity, duplicate and different effects, interrupted damage and a cast that replaces concentration in each direction. Require one concentration owner per actor, correctly preserved focus, no double stacking of a repeated effect and exactly one scheduled tick or end event.
- **Achievable** — Runtime developer using Tactics, CreatorCasting43, session effects and synthetic spell adapters. Actual named references are verified individually at 6.4. Requires 5.1, 5.2.
- **Relevant** — Provides shared R3 effect behavior without importing the separate spells backlog or granting spell slots.
- **Time-bound** — W8, after prerequisites clear. Allow 12–28 active hours through verification (low confidence, uncorrected).
- **Execution** — Define event order and clock units, reconcile reproduced spell effects with their original, resolve nested choices and compare the dice and final state after cold restart.

### 5.4 · Validate space, movement and controlled entities

- **Specific** — Return legal creatures, objects, cells, areas, paths and summon placements from the current board or measured room. Track occupancy, sight, barriers, recent movement and the owner of each temporary entity.
- **Measurable** — Save expected and actual footprints at boundaries and around walls. Test an occupied landing, moving blocker, two owners, entity death and map transition. Require no unsupported crossings, stale destinations, duplicate turns, leaked positions or forgotten occupied cells.
- **Achievable** — Runtime developer using SquareMap, the House geometry reader, Hound44 as a spatial reference and disposable maps. Requires 5.1.
- **Relevant** — Allows R2 and R3 powers that genuinely depend on position or another creature to work consistently.
- **Time-bound** — W9, after prerequisites clear. Allow 10–24 active hours through verification (low confidence, uncorrected).
- **Execution** — Enumerate candidates, filter to authorized geometry, recompute on confirmation, model departure and cleanup, then re-create the occupancy set from a saved decision.

### 5.5 · Restrict perception, communication and testimony

- **Specific** — Provide the permitted facts for telepathy, investigations, sensing, forms and social powers. Separate the ability to affect a subject from authority to receive information about it.
- **Measurable** — Record redacted outcomes for two viewers, an unseen subject, an expired observation, a false identity, a missing history and a forbidden question. Require only the approved result for that actor and evidence window. No hidden ID, raw source, companion-only observation or invented testimony may reach the client.
- **Achievable** — Campaign developer using the House subject adapter and synthetic witness and permission fixtures. Unavailable real subjects require reviewed local evidence. Requires 5.1.
- **Relevant** — Preserves R5 campaign privacy while making the information-gathering abilities testable.
- **Time-bound** — W10, after prerequisites clear. Allow 8–18 active hours through verification (low confidence, uncorrected).
- **Execution** — Resolve a stable subject against the current actor, project filtered evidence, withhold unsupported results, and repeat after switching party roles and reloading.

### 1.6 · Apply the common level features

- **Specific** — Implement level-two optional healing after a qualifying spend and telepathic communication. Bind level-four ability improvement and rest-selected saving-throw proficiency. Recompute Intelligence-based attack and save values through level five.
- **Measurable** — Record before and after sheets and event traces. Require valid immediate healing to use the bonus action once and respect maximum HP. Reject a spent bonus action, talent-only trigger and delayed retry. Check visible recipients at and beyond range, language eligibility, capped ability increases and save replacement or expiry at the next qualifying rest.
- **Achievable** — Rules developer using the shared actor, spending and audience services with approved synthetic subjects and rest receipts. Requires 1.3, 1.4, 5.2, 5.5.
- **Relevant** — Completes R1 beyond the class table and gives every Order the same common powers.
- **Time-bound** — W11, after prerequisites clear. Allow 6–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Attach grants at earned levels, emit typed choices, compare accepted and declined transitions and rebuild after a save. Exercise a blocked rest without adding an in-world resting place.

### 1 · Reconstruct the base Mystic

**Integration** — Progression developer · W12 · 3–7 active hours (uncorrected). Requires 1.1, 1.2, 1.3, 1.4, 1.5, 1.6. Join both reference registers with the class schedule, starting choices, power learning and common features. Use representative typed Order inputs before roster integration. Rebuild legal and corrupted histories in both seats.

**Acceptance** — Pass when the complete baseline matches the five-level table, typed bonus slots retain origin, unsupported powers stay individually flagged and the earned and supported ceilings hold. Save the class comparison and register versions.

### 5.6 · Connect the desktop, room and board writers

- **Specific** — Route valid Mystic decisions through the current authoritative writer in exploration, local fights and tactical play. Transfer balances, effects, subjects, timers, pending choices and only eligible entities between contexts.
- **Measurable** — Record a synthetic approach, paid use, reaction, exit, save, reconnect and retry. Compare with uninterrupted execution. Require identical receipts, dice, legal next choices, effect clocks and both actor sheets. A stale client or a waiting actor cannot spend or acquire a second turn.
- **Achievable** — Integration developer using the shared desktop session, journal, battle and board lifecycle adapters and synthetic powers. Requires 5.2, 5.3, 5.4, 5.5.
- **Relevant** — Connects R5 persistence to the mechanical rules before any individual power is counted as supported.
- **Time-bound** — W13, after prerequisites clear. Allow 10–22 active hours through verification (low confidence, uncorrected).
- **Execution** — Exercise each adapter with the same fixture, interrupt at the write boundary, verify replay and normalize any mismatch in the owning layer. Keep older reader selection intact.

### 5 · Verify the shared psionics runtime

**Integration** — Runtime integrator · W14 · 4–10 active hours (uncorrected). Requires 5.1, 5.2, 5.3, 5.4, 5.5, 5.6. Use synthetic entries to join proposal, geometry, subject, spend and effect services before content acceptance. Resume from before payment, during a reaction and after a map or context change.

**Acceptance** — Pass when the legal action commits once, rejected and canceled actions have no effect, hidden markers stay private and every resumed result matches the uninterrupted journal. Record normalized state comparisons and the interface revision.

### 6.1 · Choose an Order and advance on a phone

- **Specific** — Expose Mystic, both sets of Orders, starting kits, training, talent and discipline picks, replacement and earned level choices in the compact editor for either seat.
- **Measurable** — Record field values and screenshots at 320 × 568 and 390 × 844. Build each Order from data fixtures, back out, switch seats, correct a choice and advance. Require accessible labels, no clipped controls, retained valid choices, correct counts, no unavailable levels and agreement with the desktop review.
- **Achievable** — Client developer using the campaign app, Creator UI and existing offline browser fixture. Work from reviewed draft menus until the full roster is joined. Requires 1, 5.1.
- **Relevant** — Delivers the character-selection portion of R5 without conflating a fixture with acceptance of the real roster.
- **Time-bound** — W15, after prerequisites clear. Allow 8–16 active hours through verification (medium confidence, uncorrected).
- **Execution** — Reuse the familiar editor and Back behavior, show exactly which picks are restricted, surface errors in place, and compare the final submitted draft with server reconstruction.

### 6.2 · Show focus, prices, targets and pending choices

- **Specific** — Present current psi, limit, focus, concentration, funding source, cost tier, targets, effects and response choices. Use the same confirmation from a visible object, its label or the action panel.
- **Measurable** — Save paired phone-width and desktop traces for every control type. Confirm cancellation preserves balances, Back returns to the opener, stale targets refresh safely and an interrupted decision returns to the same actor. No concealed target, off-screen confirmation or inconsistent cost is allowed.
- **Achievable** — Client developer using the proposal contract, approved projections and compact browser tests at both widths. Requires 5, 6.1.
- **Relevant** — Connects R3 mechanics to player decisions under R5, including variable costs and responses.
- **Time-bound** — W16, after prerequisites clear. Allow 10–22 active hours through verification (low confidence, uncorrected).
- **Execution** — Exercise tap targets, grid selection, independent seat switching, minimum and maximum prices, reaction accept or decline and reconnect. Check the camera stays fixed during same-floor movement.

### 2.1 · Avatar — initiative and armor

- **Specific** — Bind the two restricted bonus choices, armor and shield training, and the ally initiative effect to an encounter-start snapshot.
- **Measurable** — Test a visible ally at 30 feet, just beyond it, behind cover that blocks sight and with an incapacitated source. Record pre-roll modifiers and resulting order. Only the qualifying ally receives +2 once, including on a tie replay. Level two has no aura.
- **Achievable** — Order developer using the UA Avatar section, equipment profiles, visibility and initiative fixtures. Requires 1.4, 1.5, 5.4.
- **Relevant** — Verifies an Order benefit can change turn order without changing the saved dice or granting an early bonus.
- **Time-bound** — W17, after prerequisites clear. Allow 3–6 active hours through verification (medium confidence, uncorrected).
- **Execution** — Build the first-level grants, calculate sight from the ally, attach the modifier before sorting, then resume on both sides of a tie.

### 3.1 · Ascetic — unarmed techniques and resonance

- **Specific** — Apply the extra discipline, conditional defense, eligible weapon and unarmed profiles, damage type choices, bonus strike and level-three resonance built from actual expenditure.
- **Measurable** — Record legal attack rows at levels one, three and five with and without armor and a shield. Check the die change at five, correct modifier, all type alternatives, the seven-stack ceiling, preservation on a miss, and one damage and healing event on the next successful qualifying strike.
- **Achievable** — Order developer using the expansion Ascetic section, existing unarmed tests and the paid-event service. Requires 1.4, 1.5, 5.2, 5.3.
- **Relevant** — Separates Ascetic benefits from Monk and Pugilist while keeping the common psi economy.
- **Time-bound** — W18, after prerequisites clear. Allow 6–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Bind the eligible gear rows and editable damage mode, accrue from settled spends, try an unrelated hit and replay consumption at the HP cap.

### 4.1 · Activate every eligible talent

- **Specific** — Produce the talent entries from both source inventories. Encode activation, target type, scaling, saves, senses, utility and ending conditions independently of learned disciplines.
- **Measurable** — Record a legal use and applicable refusal for every talent, including the 12 UA entries. Verify use at zero psi, no focus slot, correct action use and every level-five scaling change. Reject altered targeting, unlearned use and unsupported interaction with a concealed object.
- **Achievable** — Content developer using the reviewed talent lists, shared effects and synthetic actors, targets and objects. Requires 1.1, 1.2, 5.1, 5.3, 5.4, 5.5.
- **Relevant** — Completes the zero-psi portion of R3 without treating talents as spells or focus choices.
- **Time-bound** — W19, after prerequisites clear. Allow 8–18 active hours through verification (low confidence, uncorrected).
- **Execution** — Map each talent to a resolver, hand-calculate expected changes, compare at levels one and five and reconcile all entries against the manifest.

### 2.2 · Awakened — investigate a held object

- **Specific** — Bind the two bonus disciplines and skill picks, then implement the timed object investigation, historical view and optional sensor with actor-limited observations.
- **Measurable** — Capture synthetic event IDs at the one-hour and 24-hour edges, within and outside 20 feet. Require an uninterrupted ten-minute investigation, correct object viewpoint and a bounded later observation. Reject unheld objects, premature replay, expired sensors and every planted off-view fact. Check recharge after a permitted rest.
- **Achievable** — Order developer using the UA Awakened section, synthetic object histories and the approved observation service. Missing histories stay unavailable until the relevant facts are authored. Requires 1.4, 1.5, 5.3, 5.5.
- **Relevant** — Exercises R2 investigation without converting a private campaign record into player knowledge.
- **Time-bound** — W20, after prerequisites clear. Allow 8–18 active hours through verification (low confidence, uncorrected).
- **Execution** — Choose a held object, advance the validated clock, interrupt and resume, test both sensor choices, then compare actor views and the next legal use.

### 3.2 · Blade — switch styles and pay for techniques

- **Specific** — Implement training, action-priced switching among all four styles and the four matching techniques. Derive attack ability, damage and targeting from the actual equipped loadout.
- **Measurable** — Record a matching and mismatched loadout for every style, every legal price tier and a denied intermediate or excessive cost. Verify action use, Intelligence substitution, projectile count, ammunition or thrown item state, area occupants and timed defense or movement. Switching cannot retain a previous style's benefit.
- **Achievable** — Order developer using the expansion Blade section, CreatorGear, measured geometry and the common payment interface. Requires 1.4, 1.5, 5.2, 5.4.
- **Relevant** — Covers R2's equipment-sensitive expansion path without granting a free equipment swap or early extra attack.
- **Time-bound** — W21, after prerequisites clear. Allow 8–18 active hours through verification (low confidence, uncorrected).
- **Execution** — Map each style to required weapon facts, test the switch and a later attack, change the loadout between preview and confirm, then restore multi-target resolution.

### 4.2 · Apply Avatar disciplines from both sources

- **Specific** — Implement all focus benefits and reachable options across the eight original and six listed additional Avatar disciplines. Include command, emotion, protection, movement and ally action effects.
- **Measurable** — Save a result row per focus, option and spend tier. Compare accepted and declined allied responses, range edges, ineligible targets and overlapping group effects. Only eligible targets may move, act or receive a modifier. The same granted response cannot be used twice.
- **Achievable** — Content developer using both Avatar indexes, the response queue and a mixed-party board. Requires 1.1, 1.2, 5.2, 5.3, 5.4.
- **Relevant** — Finishes R3's command and morale powers for every legal learner, independent of their selected Order.
- **Time-bound** — W22, after prerequisites clear. Allow 18–42 active hours through verification (low confidence, uncorrected).
- **Execution** — Pair original and expansion entries by effect type, use shared action grants, exercise pending reactions across a restart and reconcile the family report.

### 2.3 · Immortal — durability and recurring protection

- **Specific** — Apply the additional discipline choices, increased maximum HP, conditional unarmored defense and the start-of-turn temporary HP benefit. Preserve earlier wounds.
- **Measurable** — Record both role sheets at every level and with armor, shield or neither. Match the extra HP to Mystic level and the defense to eligible modifiers. Test zero HP, negative Intelligence modifier, a stronger existing buffer and a resumed turn. Never stack buffers or award the start event twice.
- **Achievable** — Order developer using the UA Immortal section, derived gear rows and shared temporary HP handling. Requires 1.4, 1.5, 5.3.
- **Relevant** — Protects the distinct permanent and temporary defenses in the original Order set.
- **Time-bound** — W23, after prerequisites clear. Allow 4–8 active hours through verification (medium confidence, uncorrected).
- **Execution** — Derive permanent statistics from history, attach the start trigger at level three, consume damage and compare sheet and board after recovery.

### 3.3 · Unbound — deterministic surge outcomes

- **Specific** — Grant the additional discipline and implement chance modes, trigger frequency, point recovery and every reachable outcome, including delayed secondary rolls, movement, status and summon results.
- **Measurable** — Force the die just below and at each reviewed threshold, plus never and always. Save a tape for every outcome. Require at most one initial trigger per turn, bounded repeat effects, correct capped refund and identical results on restart. Reject unapproved rerolls or missing table entries.
- **Achievable** — Order developer using the expansion Unbound table, injected game dice and a synthetic board. Provisional outcome count is fixed by reconciling the full table in 1.2. Requires 1.5, 5.2, 5.3, 5.4.
- **Relevant** — Proves random expansion effects are replayable and cannot create unlimited turns or resource duplication.
- **Time-bound** — W24, after prerequisites clear. Allow 14–32 active hours through verification (low confidence, uncorrected).
- **Execution** — Map each result to a shared effect, exercise trigger and non-trigger cases, interrupt delayed resolutions, check exclusions on nested rolls and close only when every mapped outcome passes.

### 4.3 · Apply Awakened disciplines from both sources

- **Specific** — Implement focus and reachable modes of the nine original and six listed additional Awakened disciplines, including perception, mental influence, illusion, psychic harm and defenses.
- **Measurable** — Record the full option and price matrix against willing, resistant, immune and invalid subjects as applicable. Compare actor-specific output with seeded known and unknown facts. Require correct saves, duration and zero disclosure of planted hidden markers after success, refusal and reconnect.
- **Achievable** — Content developer using both Awakened indexes, the shared condition service and synthetic witness histories. Requires 1.1, 1.2, 5.2, 5.3, 5.5.
- **Relevant** — Allows information powers under R3 without silently widening the DM's disclosure authority.
- **Time-bound** — W25, after prerequisites clear. Allow 22–52 active hours through verification (low confidence, uncorrected).
- **Execution** — Separate the mechanical outcome from the permitted response, bind each to a specific target, test different observers, then compare expiry with a resumed view.

### 2.4 · Nomad — temporary training and return reaction

- **Specific** — Implement restricted discipline grants, two flexible post-rest proficiencies or languages and the limited hit reaction using the character's actual occupied spaces since the start of its previous turn.
- **Measurable** — Save visited cells, incoming hit and reaction receipts. A valid return to a vacant prior space changes the hit to a miss once. Declining preserves the original hit. Reject occupied, never visited, expired or cross-map cells and a second use before recovery. Renew training only at a completed long rest.
- **Achievable** — Order developer using the UA Nomad section, the measured movement trace, reaction queue and synthetic rest scenarios. Requires 1.4, 1.5, 5.2, 5.4.
- **Relevant** — Supports a movement exception without permitting invented destinations or rewinding combat.
- **Time-bound** — W26, after prerequisites clear. Allow 7–15 active hours through verification (low confidence, uncorrected).
- **Execution** — Track bounded history, preview legal destinations, recheck occupancy on confirmation and restore the same pending hit. Rebuild training after the next rest.

### 3.4 · Exorcist — wards, spirits and communication

- **Specific** — Bind the additional discipline, a consumable protective ward, daily free and paid summons, ownership limits, spirit actions and constrained communication with an eligible deceased subject.
- **Measurable** — Record each documented spirit role and the one-to-two active limit change from level three to five. Verify daily allowance versus paid use, no duplicate placement, ward reduction once and recharge. Compare permitted communication with an invalid subject and unknown testimony. No hidden answer or cost leak is allowed.
- **Achievable** — Order developer using the expansion Exorcist section, entity registry, witness checks and a stub of the shared spell effect. Provisional creature statistics and referenced effects need exact definitions for final acceptance. Requires 1.5, 5.2, 5.3, 5.4, 5.5.
- **Relevant** — Integrates multiple controlled entities while preserving the two saved party seats and story boundaries.
- **Time-bound** — W27, after prerequisites clear. Allow 16–36 active hours through verification (low confidence, uncorrected).
- **Execution** — Separate concurrent capacity from daily uses. Exercise failed placement, dismissal, death and restored ownership. Attach the reviewed Speak with Dead effect through the spell interface and test its specific cost exceptions.

### 4.4 · Apply Immortal disciplines from both sources

- **Specific** — Implement the ten original and six listed additional Immortal disciplines. Include every focus and available mode for physical changes, gear effects, healing, defense, skirmishing and thrown attacks.
- **Measurable** — Record every focus and eligible mode with varying costs, free-hand state, sizes and health. Verify legal body changes, item ownership, capped healing, attack dice and defense expiry. Reject occupied growth space, missing equipment and duplicated resources after a canceled or restored effect.
- **Achievable** — Content developer using both Immortal lists, actor profiles, inventory, health and measured-space fixtures. Requires 1.1, 1.2, 5.2, 5.3, 5.4.
- **Relevant** — Delivers R3 physical effects without permanently rewriting the sheet or duplicating an item.
- **Time-bound** — W28, after prerequisites clear. Allow 22–54 active hours through verification (low confidence, uncorrected).
- **Execution** — Bind profile changes as reversible effects, exercise activation, damage and expiry, then compare touched gear, health and legal cells against an independent expectation.

### 2.5 · Soul Knife — hands, parry and enhancements

- **Specific** — Apply this Order's own proficiency package and paired psychic blades. Bind manifestation, dismissal, attacks, parry and the timed enhancement choices to hands, action economy and balance.
- **Measurable** — Record attack rows and costs for empty and occupied hands, choice of attack, parry expiry, incapacitation and enhancement expiry. Compare each listed price with the reviewed feature rule. Require the correct bonus and a single debit for legal use, no ordinary item duplication and no bonus disciplines borrowed from another Order.
- **Achievable** — Order developer using the UA Soul Knife table, live loadout derivation and a trusted combat clock. Resolve applicability of discipline limits to separate Order spends explicitly in the source register. Requires 1.4, 1.5, 5.2, 5.3.
- **Relevant** — Verifies the original Order with a distinctive equipment model and separate feature costs.
- **Time-bound** — W29, after prerequisites clear. Allow 6–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Create transient attack rows, test ordinary gear conflicts, resolve expiry independently of inventory, and replay a saved parry or paid enhancement.

### 3.5 · Faceless — social checks and reversible forms

- **Specific** — Apply the extra discipline, training and Intelligence-based social check rule. Provide each level-eligible transformation, its own action menu and reversible changes to capabilities and position.
- **Measurable** — Save pre-form, active and restored sheets. Verify three forms at level three, two added at five, every associated action, no later form, correct check substitution and unchanged unrelated saves. Reject invalid footprints and leaked actions after ending a form or resuming a prior save.
- **Achievable** — Order developer using the expansion Faceless section, class profile overlays and measured placement. Provisional form statistics, duration and reversion rules need a reviewed source entry before the affected form passes. Requires 1.4, 1.5, 5.3, 5.4, 5.5.
- **Relevant** — Supports R2 transformations without inventing a new identity, campaign knowledge or permanent equipment.
- **Time-bound** — W30, after prerequisites clear. Allow 12–28 active hours through verification (low confidence, uncorrected).
- **Execution** — Enumerate allowed actions per form, derive the effective profile, test interaction and exit under interruption, and compare the original actor's inventory, balances and witnesses.

### 4.5 · Apply Nomad disciplines from both sources

- **Specific** — Implement all focus and eligible modes of the five original and six listed additional Nomad disciplines. Cover travel, concealment, language, investigation, temporary item changes and creature bonds.
- **Measurable** — Capture costs, destinations, audience and ownership for each option. Require exact legal arrivals, bounded knowledge, item counts and companion rights. Reject a blocked or out-of-bounds destination, expired tracking evidence and unsupported creature ownership without committing a cost or opening a route.
- **Achievable** — Content developer using both Nomad lists, actor views and measured map and inventory adapters. Requires 1.1, 1.2, 5.2, 5.3, 5.4, 5.5.
- **Relevant** — Provides R3 mobility and utility while respecting the current House boundary.
- **Time-bound** — W31, after prerequisites clear. Allow 18–46 active hours through verification (low confidence, uncorrected).
- **Execution** — Evaluate every legal targeting pattern, change a landing or subject before confirmation, exercise temporary grants, then verify the same outcomes after a map reload.

### 2.6 · Wu Jen — elemental resistance exception

- **Specific** — Grant eligible bonus disciplines and study skills. Offer the level-three extra payment only at the point an owned discipline would lose damage to resistance.
- **Measurable** — Record the proposed and committed damage at cost one below the limit, exactly at it, and with no spare balance. Require only a legal paid bypass to restore the resisted portion. Decline, immunity, ordinary attacks and effects from the other actor must never receive the exception.
- **Achievable** — Order developer using the UA Wu Jen section, damage resolver and the common spend receipt. Requires 1.4, 1.5, 5.2, 5.3.
- **Relevant** — Confirms R2 respects both the psi limit and the difference between resistance and immunity.
- **Time-bound** — W32, after prerequisites clear. Allow 4–9 active hours through verification (medium confidence, uncorrected).
- **Execution** — Test a single and a mixed-target event, revalidate the exact affected target and price, then replay the pending choice. Exclude later-level spellcasting features.

### 2 · Verify the six original Orders

**Integration** — Order integrator · W33 · 4–10 active hours (uncorrected). Requires 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 1, 5. Exercise the six original Order packages against the shared class and writer. Compare each feature at the level before and at its grant and across a representative rest, interruption or expiry.

**Acceptance** — Pass when every original Order has exactly its own earned benefits, all negative controls pass and both roles reproduce the same independent expectations. Record six signed-off feature maps and the cross-Order rejection cases.

### 3.6 · Clairvoyant — cards, omens and die floors

- **Specific** — Bind the additional discipline and Mystic-specific card table. Implement draw, immediate play, delayed play, replacement, alternate funding, daily renewal and the level-three minimum roll rule.
- **Measurable** — Record a deterministic draw and each playable effect for every reviewed card. Verify one payment source, correct action cost now or later, loss of a replaced card, and round-trip persistence. Force low rolls for attacks, saves, checks and damage, and show unaffected dice, other actors and Tarocchi remain unchanged.
- **Achievable** — Order developer using the expansion Clairvoyant section, deterministic dice and existing deck tests as examples only. Provisional card enumeration and interactions with natural rolls must be reconciled in 1.2. Requires 1.5, 5.1, 5.2, 5.3.
- **Relevant** — Prevents a second card system from borrowing another class's draws, effects or resource state.
- **Time-bound** — W34, after prerequisites clear. Allow 12–28 active hours through verification (low confidence, uncorrected).
- **Execution** — Define separate deck IDs and state, exercise every draw branch and a canceled play, compare raw versus adjusted dice, then resume with a held card and a different actor active.

### 3 · Verify the six expansion Orders

**Integration** — Order integrator · W35 · 6–14 active hours (uncorrected). Requires 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 1, 5. Attach each expansion path to the same creator and runtime used by the original six. Combine opposite-seat cards, summons, styles, forms, resonance and surge states with seeded outcomes.

**Acceptance** — Pass when all reviewed features through five operate independently, the auxiliary tables reconcile, and no unresolved eligible rule, stale entity or foreign-class state survives. Archive the six feature maps, event tapes and ownership comparisons.

### 4.6 · Apply Wu Jen disciplines from both sources

- **Specific** — Implement every focus and available option of the eight original and seven listed additional Wu Jen disciplines, including environmental areas, elemental effects, time, light, sound, gravity and material restrictions.
- **Measurable** — Record option-level expected versus observed cells, rolls and effects. Verify edge inclusion, save outcomes, simultaneous targets, recurring hazards, blocked placement and final expiry. Test resistance and immunity independently of the Wu Jen Order benefit. No out-of-area target or duplicate tick may be affected.
- **Achievable** — Content developer using both Wu Jen indexes, measured geometry, event clocks and the shared effect service. Requires 1.1, 1.2, 5.2, 5.3, 5.4.
- **Relevant** — Completes R3 area and environmental rules while keeping family ownership distinct from the caster's Order.
- **Time-bound** — W36, after prerequisites clear. Allow 24–58 active hours through verification (low confidence, uncorrected).
- **Execution** — Calculate expected shapes and timing on disposable maps, bind available modes, run entry and exit cases, then compare interrupted and continuous clocks.

### 4 · Reconcile the complete power library

**Integration** — Content integrator · W37 · 6–14 active hours (uncorrected). Requires 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 1, 5. Union the talent and five family manifests by source ID, join each focus and activation mode to its implementation, then verify legal borrowing across Orders, nested references and exclusion reasons.

**Acceptance** — Pass when each source key has one owner and every reachable focus, mode and cost tier has a working resolver with passing cases. No collision, orphan or unexplained missing entry remains. Save independent counts by source, family and minimum eligible level.

### 6.3 · Rebuild all 120 character milestones

- **Specific** — Create and advance each of the twelve Orders through levels one to five as hero and ally. Compare the editor, desktop and recorded level history against source-based expected choices and limits.
- **Measurable** — Record exactly 120 distinct role, Order and level results from 24 continuous builds, with no omitted or duplicate key. Each must match after reconstruction. Check mixed-source and two-Mystic parties, no borrowing from the other seat, and refusals for fabricated awards and level six.
- **Achievable** — Verification developer using disposable Creator 2 sessions, legal test grants and independent expected tables. Higher entitlements stay isolated from the House. Requires 1, 2, 3, 6.1.
- **Relevant** — Proves R1, R2 and R4 across the full roster rather than on one convenient example.
- **Time-bound** — W38, after prerequisites clear. Allow 6–14 active hours through verification (medium confidence, uncorrected).
- **Execution** — Drive the same choices through desktop and phone clients, compare each milestone, reload with a different active actor, and verify unchanged older adventurers.

### 6.4 · Verify every power in its legal contexts

- **Specific** — Reconcile each source row with an actual selection, legal activation or passive trigger, observable effect, cost, ending condition and saved state. Include all nested card, surge, form and spirit actions and referenced spell effects.
- **Measurable** — Record expected and observed results keyed by source, option, tier and context. Require full coverage of both reviewed sets, no missing eligible result, no unexplained exclusions and one adverse test per distinct restriction. Mutate a cost, remove an effect and replay a receipt to prove the checker detects all three errors.
- **Achievable** — Verification developer using independent expectations, the joined runtime and the other chat's available spell interfaces. Provisional missing shared effects must pass the real adapter comparison before their rows close. Requires 2, 3, 4, 5, 6.2.
- **Relevant** — Ensures R2 and R3 count playable effects and catch missing cases hidden by catalog totals.
- **Time-bound** — W39, after prerequisites clear. Allow 14–36 active hours through verification (low confidence, uncorrected).
- **Execution** — Generate the required case set from the source registers, cross-check it against independently observed play, and rerun only changed effects and affected combinations. Track unresolved rows explicitly.

### 6.5 · Recover the same decision across versions

- **Specific** — Compare continuous and interrupted Mystics on the desktop and disposable Android client. Cover each Order, each seat, legal rest and denied rest, loss of connection, prior readers and a staged upgrade.
- **Measurable** — Save canonical comparisons before confirmation, after a debit and during an ongoing effect. Require identical next choices, ownership, event IDs, balances, timers and dice after reconnect. A prior campaign must keep its original behavior and award limits, including after a refused future-level history.
- **Achievable** — Verification developer using isolated journals, the desktop receiver, existing Android upgrade patterns and synthetic legacy histories. Device access waits are separate. Requires 5, 6.2, 6.3, 6.4.
- **Relevant** — Proves R4 and R5 continuity without touching Joey's active campaign.
- **Time-bound** — W40, after prerequisites clear. Allow 8–20 active hours through verification (low confidence, uncorrected).
- **Execution** — Use the 24 journeys as restart fixtures, cut the transport before and after commit, replay on the matching reader, then compare a restored backup, previous client and candidate.

### 6.6 · Qualify a matched phone and desktop candidate

- **Specific** — Check one matched client and desktop candidate for each Order on Android and desktop. Map the 24 tested role journeys to the exact code and content version and identify the remaining physical checks.
- **Measurable** — Record build and rule digests, Android results for each role journey and a physical phone comparison for the distinct native interaction paths. Require correct selection, use, rest in an eligible fixture, save and resume, an unchanged real campaign and no private inputs in the package. Separate emulated and physical observations.
- **Achievable** — Release verifier using the established release owner, isolated test profile and matched staging process. Provisional physical availability is resolved by checking existing device evidence and authorized access. Hold only the unobserved device result. Requires 6.3, 6.4, 6.5.
- **Relevant** — Confirms the R5 experience on Android before the release owner closes the combined milestone.
- **Time-bound** — W41, after prerequisites clear. Allow 5–12 active hours through verification (low confidence, uncorrected).
- **Execution** — Reuse matching evidence, run only missing paths with disposable characters, compare the recipient state with desktop, and pass a verified candidate or the precise failing case to integration.

### 6 · Approve the player journey

**Integration** — Integration verifier · W42 · 4–10 active hours (uncorrected). Requires 6.1, 6.2, 6.3, 6.4, 6.5, 6.6. Join creator and action controls with the full roster, source coverage, restore and device reports. Compare every receipt against one candidate and isolate any stale build or rules mismatch.

**Acceptance** — Pass when all 120 milestones, complete eligible effects, both clients and required phone observations pass with the same rules. Older saves and House awards are unchanged. Record the versioned evidence index and any reopened dependency.

### root · Accept Mystic and Mystic Expansion together

**Integration** — Release owner · W43 · 3–8 active hours (uncorrected). Requires 1, 2, 3, 4, 5, 6. Trace R1–R5 against all six reports, compare the last signed baseline and match the tested desktop and Android revisions. At implementation time follow the then-current release instructions once for a finished playable change. Reuse an existing matching submission.

**Acceptance** — Pass when the twelve Orders and both power sets meet the same standard, levels 6–20 remain closed, and the matching desktop and phone result is evidenced. Record scope, candidate hashes, verified play and the actual ZeroTier receipt separately. Publication alone cannot prove installation or play.

## Decisions and continuation

**Revision 3.** Joey set playable level 5 as the completion criterion for item #4. Higher-level definition checks move to the later all-class progression work. Keep both party roles, every Order and the supported powers in scope. No new sign-offs from this change.

**Revision 2.** Joey limited this engine run to levels 1–5. The [offline results](../../evidence/production/mystic/v1/receipt.md) cover 120 builds across both seats, 71 disciplines, 12 talents, 509 price previews and the level-three example above. Elapsed time from pickup to the combined pass was 14 minutes 2 seconds. The original uncorrected estimates below the scope table cover broader gameplay work and cannot be compared to this run. Keep the remaining 40 records planned until their prerequisites clear.

Continue **1.1** only within the approved level scope. Its full progression check remains deferred. At **1.2**, compare unresolved cases against a complete versioned copy of the author's tables. At **5.1**, extend the disposable decisions to all targeting kinds, then connect to the live host. The joined fixtures exercise parts of later records without granting production acceptance. Keep the Mystic class unavailable in live saves until the runtime and client gates pass.

**Evidence and handoff.** During implementation, link scoped checks from the schedule. Use the project test folder and the `evidence/production/mystic/` directory for aggregate counts and public fixtures. Keep private source details, campaign observations and histories under `private/`. Log each blocked row with the exact fact, consumer and reopening condition. Save actual hours beside the original forecast. Reopen only affected grants, effects and downstream joins on a changed rule. Preserve stable IDs between revisions.

**Plan check.** Run [`python3 -B tests/mystic-tree.py`](../../tests/mystic-tree.py) from the project root to check membership, SMART fields, estimates, dependency order, local links and ready tasks. Gameplay verification belongs to the scheduled work.
