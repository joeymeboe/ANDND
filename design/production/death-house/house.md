# H · Complete the Death House adventure

[Coordination](README.md) · Chat 3, Campaign and DM · Brain Tree 3×2 · Revision 1 · Local implementation

**Player goal** — Explore every reachable part of Death House, choose how to handle encounters, retrace a route and reach a local conclusion that reflects the party's choices.

Chat 3 owns all 13 records. The three branches establish what belongs in the House, which passages and discoveries work, and what each party can do through a local conclusion. The schedule links verified work. The previous releases and the chat campaign remain separate.

## Definition of done

Every required interior location, connection, actor, object, discovery, interaction, hazard and outcome in the selected source edition must have a playable case or a documented source reason for absence. A legitimate empty room is valid. A missing implementation stays open. Show at least two materially different offline visits, safe returns wherever supported, recoverable decisions and correct local stops. No onward crossing, broader faction simulation, external destination, new regional event or campaign ending belongs here. Keep the party and its local result available to the save system.

The [phone reader](../../../campaign/dm-session40.cjs) pins 16 staged locations and 16 route records. The [current admission](../../../evidence/production/15/session40.md) reaches 15 locations and 30 of 32 directions. Discovery alone cannot support the withheld return. The earlier [authoring trial](../15.md) and 16-location count do not establish whole-dungeon coverage. Build the source inventory before declaring what remains. Keep existing saves on their recorded editions.

## Work transferred from existing plans

| Existing record | Death House work here | Boundary |
| --- | --- | --- |
| [#19](../19.md) and [#22](../22.md) | 1.1–1.3 identify the local subset. 2.1–2.3 validate interior connections. | Filter the [102 wider holds](../../../evidence/production/22/regions38.md) by direct House dependency. Keep the 78 outbound and 24 dependency references in their original register. Resolve only facts needed inside the House. |
| [#15](../15.md) and [#21](../21.md) | 1.2 and 3.1–3.2 compare required inhabitants and interactions with the current playable edition. | Broader cast and regional behavior stay with their owners. |
| [#23](../23.md) and [#24](../24.md) | 1.3 and 3.3 define local triggers, audiences, recovery and terminal states. | Tree P records changes and processes advancement. Whole-campaign timing and endings remain open. |
| [#18](../18.md) and [#25](../25.md) | Supply local visit evidence and reproducible return cases to Integration. | No signoff on region travel, live services, expanded character builds, physical devices or human play. |

Use the [local-first source procedure](../first-session.md#how-to-settle-missing-details) for the supplied adventure, selected MandyMod changes and 2014 rules. For undefined decisions compare relevant forum reports and record the citations and uncertainties privately. A forum opinion cannot establish missing geometry or a player's discovery. Use only disposable offline histories. Keep source text, stable keys, maps, outcomes and traces private. Deliver only counts, version references and unresolved categories through the [DM handoff](../dm-handoff.md). Use the same revision for each dependent check. If an input changes, revisit the affected rows and their consumers.

## Execution schedule

Planned active effort is **58–134 hours**, including **12–24 hours** for integration. Work through the first interior traversal check accounts for **30–69 hours**. These are provisional estimates for one developer. The estimates assume reuse of the current reader and encounter system. Re-estimate after 1.1 counts the gaps. Record any waits for missing source evidence, Chat 3's resumption or World geometry separately. There is no promised elapsed finish. Schedule prerequisites below use local IDs. The only incoming cross-tree dependency is M.1 before H.2.3.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Reconcile the full interior inventory | — | W1 | 4–9 | complete | [Evidence](../../../evidence/production/house/inventory43.md) |
| 1.2 | 1 | 2 | Specify room contents and interactions | 1.1 | W2 | 5–12 | complete | [Evidence](../../../evidence/production/house/coverage43.md) |
| 1.3 | 1 | 2 | Determine local triggers and milestone eligibility | 1.1 | W3 | 3–8 | complete | [Evidence](../../../evidence/production/house/conditions43.md) |
| 1 | root | 1 | Publish the House rules and coverage register | 1.1 1.2 1.3 | W4 | 2–4 | complete | [Evidence](../../../evidence/production/house/coverage43.md) |
| 2.1 | 2 | 2 | Resolve the withheld passage and safe return | 1 | W5 | 4–10 | complete | [Evidence](../../../evidence/production/house/travel43.md) |
| 2.2 | 2 | 2 | Enforce personal discovery and movement rules | 1 | W6 | 4–9 | complete | [Evidence](../../../evidence/production/house/travel43.md) |
| 2.3 | 2 | 2 | Bind interior crossings to verified landings | 2.1 2.2 | W7 | 5–12 | complete | [Evidence](../../../evidence/production/house/travel43.md) |
| 2 | root | 1 | Publish authorized movement and visibility | 2.1 2.2 2.3 | W8 | 3–5 | complete | [Evidence](../../../evidence/production/house/reader5.md) |
| 3.1 | 3 | 2 | Complete conversations and exploration choices | 1 | W9 | 8–18 | complete | [Evidence](../../../evidence/production/house/reader5.md) |
| 3.2 | 3 | 2 | Complete encounters and alternatives | 1 | W10 | 8–20 | complete | [Evidence](../../../evidence/production/house/reader5.md) |
| 3.3 | 3 | 2 | Resolve local endings and recovery | 2 3.1 3.2 | W11 | 5–12 | complete | [Evidence](../../../evidence/production/house/reader5.md) |
| 3 | root | 1 | Exercise distinct visits through a local result | 3.1 3.2 3.3 | W12 | 4–8 | complete | [Evidence](../../../evidence/production/house/reader5.md) |
| root | — | 0 | Qualify the complete dungeon for integration | 1 2 3 | W13 | 3–7 | complete | [Evidence](../../../evidence/production/house/reader5.md) |

## Work records

### 1.1 · Reconcile the full interior inventory

- **Specific** — Compare the supplied House chapters, selected amendments, maps and staged catalog. Give M.1.3 a private register of stable location, floor, connection and endpoint IDs, including unstaged spaces and measurement requests. Publish a spoiler-free count by coverage state.
- **Measurable** — Compare a source-first list with an independent floor-by-floor pass. Every source entry and staged key must have one traceable disposition, including aliases, split rooms, gaps and exclusions. Record unmatched totals and the register revision.
- **Achievable** — Chat 3 using the [guide compiler](../../../campaign/production-source/guide.py), [inventory](../../../evidence/production/19/register38.md) and [World baseline](../../../evidence/production/20/session40.md). No prerequisites. Provisional extent until both passes reconcile.
- **Relevant** — Branch 1 needs the true House boundary to distinguish a missing staged room from other missing source locations.
- **Time-bound** — Start at implementation start. Finish in W1, provisionally 4–9 active hours including checks.
- **Execution** — Pin the source revision, reconcile both lists, filter the wider holds and issue the first location register immediately. Mark uncertain entries privately. Recalculate later effort against the resulting totals.

### 1.2 · Specify room contents and interactions

- **Specific** — For each 1.1 location, map inhabitants, dialogue, objects, hazards, checks, clues, encounters and alternatives to their source, prerequisites, permitted actor, legal effects and public disclosure.
- **Measurable** — Compare each category with the source and the running edition's definitions. Require a supported definition, cited absence or precise open issue for every entry. Record category totals and reject ambiguous identities.
- **Achievable** — Chat 3 using the [restricted roster](../21.md) and [interaction checks](../../../campaign/production-source/interactions.cjs). Requires 1.1.
- **Relevant** — Branch 1 needs explicit behavior for every room so that movement alone cannot establish completion.
- **Time-bound** — Start after prerequisites clear. Finish in W2, provisionally 5–12 active hours including checks.
- **Execution** — Join existing IDs, compare variants and inspect unresolved local definitions. Assign required missing implementations to branch 3 and isolate questions requiring a source decision.

### 1.3 · Determine local triggers and milestone eligibility

- **Specific** — Give P a private list of local facts, eligible actors, prior conditions, ordering, witnesses, repeat rules, award eligibility and stop reasons. Classify each potential milestone as applicable inside, outside, absent or unresolved.
- **Measurable** — Compare each candidate with the selected sources. Test true, missing and repeated facts on disposable examples. Only a supported committed event can qualify. Record citations, decisions, counterexamples and any remaining uncertainty.
- **Achievable** — Chat 3 using [current milestone limits](../../../evidence/production/15/session40.md), [witness checks](../../../evidence/production/23/witness40.md) and [local results](../../../evidence/production/24/stops40.md). Requires 1.1. Provisional eligibility until the complete House is checked.
- **Relevant** — Branch 1 must distinguish an earned level inside the expanded House from an award that requires deferred travel.
- **Time-bound** — Start after prerequisites clear. Finish in W3, provisionally 3–8 active hours including checks.
- **Execution** — Reconcile both currently unbound milestone references against the expanded inventory. Supply positive and negative examples where supported. Keep disputed awards inactive and identify the missing decision. Do not invent a level for reaching a stop.

## 1 · Publish the House rules and coverage register

**Integration** — Chat 3 in W4, 2–4 active hours. Requires 1.1, 1.2, 1.3. Join the register, interaction requirements, permissions, outcomes and milestone decisions under a single private version. Release the specification to World and P with explicit eligibility and pending work.

**Acceptance** — Pass when every in-scope reference resolves to a reviewed rule or a named gap assigned to a later task, milestone eligibility is settled and every unsupported award remains disabled. Record the private version and public coverage totals. A supported absence is valid. Keep unresolved passage support assigned to 2.1 and out of playable movement.

### 2.1 · Resolve the withheld passage and safe return

- **Specific** — Specify the exact conditions for opening, supporting, crossing and reversing the withheld passage. Provide the reader with a source-backed rule for group travel, separation, loss of support and interrupted choices.
- **Measurable** — Run a decision table for both directions. Discovery alone must never authorize an unsupported crossing. A legal party must be able to reach the withheld location and return under the supported conditions. Record all allowed and refused cases.
- **Achievable** — Chat 3 using the [current restriction](../../../campaign/dm-session40.cjs) and [return audit](../../../evidence/production/25/return40.md). Requires 1. Provisional until the source-backed support and return procedure is established.
- **Relevant** — Branch 2 must make the last staged room usable without stranding either member.
- **Time-bound** — Start after prerequisites clear. Finish in W5, provisionally 4–10 active hours including checks.
- **Execution** — Trace the support requirement to the source, model its changes and test the positive and negative cases apart from geometry. If evidence is missing, retain the closure and report the exact unresolved condition.

### 2.2 · Enforce personal discovery and movement rules

- **Specific** — Define the allowed direction, discovery, lock, cost, audience and return conditions for all other interior passages and the visibility of rooms, stairs and interactive objects for each actor.
- **Measurable** — Try each eligible and denied direction with the two actors together and apart, switching control and cancelling. Require only witnessed discoveries, no changes on refusal and no access by reversing one-way passages. Save the private permissions matrix.
- **Achievable** — Chat 3 using the [direction matrix](../../../tests/production-source/route-matrix.cjs) and [personal discovery review](../../../evidence/production/23/witness40.md). Requires 1.
- **Relevant** — Branch 2 needs one consistent answer for both the current room and its minimap.
- **Time-bound** — Start after prerequisites clear. Finish in W6, provisionally 4–9 active hours including checks.
- **Execution** — Bind source conditions to actor and party state. Evaluate paired examples with identical witnessed information and different hidden facts. Compare public choices and reject unauthorized differences.

### 2.3 · Bind interior crossings to verified landings

- **Specific** — Use M.1 geometry and the two movement tables to bind the complete internal route set to floor IDs, observed endpoints, party landing options and occupied alternatives in a new desktop edition.
- **Measurable** — Traverse each legal direction with available landing variants. Require the right actor and floor, legal companion placement, one crossing cost and safe reverse where allowed. Stale geometry, blocked arrivals and attempted outward travel must leave state unchanged. Record a per-direction comparison.
- **Achievable** — Chat 3 using the [World adapter](../../../campaign/room-session40.cjs) and disposable session fixtures. Requires 2.1, 2.2. Also requires M.1 from Chat 2. Return any missing landing to World for a measured correction.
- **Relevant** — Branch 2 connects approved movement to actual floors without treating visible geometry as permission to travel.
- **Time-bound** — Start after prerequisites clear, including M.1. Finish in W7, provisionally 5–12 active hours including checks.
- **Execution** — Match the two revision records, bind endpoints and run both travel orders. Reopen a copy immediately before and after a crossing. Compare position, cost and next action. Keep old saves on their original reader.

## 2 · Publish authorized movement and visibility

**Integration** — Chat 3 in W8, 3–5 active hours. Requires 2.1, 2.2, 2.3. Join the movement tables and verified landings. Give M.3.1 and P the private authorized graph, movement predicates and actor-specific projection of witnessed floor cells and available action IDs for the same revision, play, actor and decision. Only the permitted view reaches the phone.

**Acceptance** — Pass when the reader can legally reach every required room, including the withheld one, each allowed direction and return works, and actor switches and restores show exactly the authorized view. Compare the original 16 locations and 32 directions separately against the source register. Record the admitted, denied and unresolved counts. Any mandatory gap keeps this branch open.

### 3.1 · Complete conversations and exploration choices

- **Specific** — Implement each missing interaction from 1.2 in the offline reader. Include eligible conversations, examinations, checks, discoveries, loot, transfers and their immediate local effects.
- **Measurable** — Exercise valid, denied, cancelled and repeated choices where applicable. Require correct speakers, item owners, costs, witnesses and follow-up choices with no repeated one-time benefit. Save a case index against every interaction ID.
- **Achievable** — Chat 3 using the [current reader](../../../campaign/dm-session40.cjs) and [disposable visit cases](../../../tests/production-dm-session40.cjs). Requires 1.
- **Relevant** — Branch 3 makes room contents playable through ordinary offline actions.
- **Time-bound** — Start after prerequisites clear. Finish in W9, provisionally 8–18 active hours including checks.
- **Execution** — Reuse verified behavior and fill gaps by room. Start from isolated states while W7 waits on geometry. Check the same encounter from each eligible speaker's perspective and supply event examples to P.

### 3.2 · Complete encounters and alternatives

- **Specific** — Implement the House-specific encounter and hazard conditions, local behavior, resource checks, eligible noncombat approaches and transitions back to exploration. Use the shared action and turn rules.
- **Measurable** — For every required encounter or hazard, exercise each supported approach and resulting state, including withdrawal, survivor play or defeat where legal. Require the right active member, legal actions, accurate costs and no unintended repeat on return. Record the case results.
- **Achievable** — Chat 3 using the [encounter adapter](../../../campaign/dm-encounter40.cjs), [reader cases](../../../tests/production-dm-session40.cjs) and existing legal party fixtures. Requires 1.
- **Relevant** — Branch 3 must preserve choices and consequences across exploration and tactical play.
- **Time-bound** — Start after prerequisites clear. Finish in W10, provisionally 8–20 active hours including checks.
- **Execution** — Compare each encounter with 1.2, implement missing logic and replay changes from both party roles. Check interrupted turns and alternate outcomes. Send shared-rule gaps to Integration with minimal public reproductions.

### 3.3 · Resolve local endings and recovery

- **Specific** — Apply the local outcome specification to completed visits, retreats, loss, defeat and recoverable interruptions. Emit the appropriate event and actor-specific summary for each result without regional travel.
- **Measurable** — Reopen isolated examples immediately before and after each result. Cancelled or unmet outcomes must remain uncommitted. Each legal conclusion occurs once with the correct recipients. Recoverable states retain the next valid action. Record the status and audience comparison.
- **Achievable** — Chat 3 using [stop recovery](../../../evidence/production/24/stops40.md), [capacity checks](../../../evidence/production/15/session40.md) and the integrated local graph. Requires 2, 3.1, 3.2.
- **Relevant** — Branch 3 distinguishes a finished House visit from a temporary pause or an unplayable dead end.
- **Time-bound** — Start after prerequisites clear. Finish in W11, provisionally 5–12 active hours including checks.
- **Execution** — Reconcile the three staged conclusions against all source outcomes. Check competing events, missing facts, absent members, lost replies and stale confirmation. Supply final result examples for persistence without starting a new area.

## 3 · Exercise distinct visits through a local result

**Integration** — Chat 3 in W12, 4–8 active hours. Requires 3.1, 3.2, 3.3. Drive at least two different exploration orders from entry through a local result with the existing offline party. Include tactical and supported noncombat play, a party switch, a return and an interrupted decision. Compare independent checkpoints and fill branch gaps with targeted cases.

**Acceptance** — Pass when materially different histories follow the approved rules, each required branch has evidence and resuming exposes the same next decision, costs and personal information. Save a private case matrix and aggregate reproducible differences for Integration.

## root · Qualify the complete dungeon for integration

**Integration** — Chat 3 in W13, 3–7 active hours. Requires 1, 2, 3. Join source, movement and visit evidence for one new desktop edition. Compare expected entries against executed cases in both directions. Publish the local handoff with the precise edition, compatible inputs and exclusions to Integration, World and P.

**Acceptance** — Pass when every required interior space, interaction, legal connection and local result is covered, all required denials hold, no unresolved House requirement remains, and no onward destination is activated. Record the aggregate verdict in [DM handoff](../dm-handoff.md) and link it in this schedule. Expanded party acceptance, durable progression, minimap delivery and Joey's physical playthrough remain separate.

## Continuation

On December 14 the [Reader 5 comparison](../../../evidence/production/house/reader5.md) matched the local register and the two integrated visits. The [DM handoff](../dm-handoff.md) gives the development inputs for World and Integration, including the P.2 results. This is desktop qualification. The shared class matrix, encrypted response, matched phone rendering and release remain with their owners. If any shared binding changes, compare affected records on the new input. The [work ledger](../dm-work-ledger.md) distinguishes these checks from the parked wider campaign.
