# Second campaign and reusable adventure engines

Brain Tree XX · expedition65 · revision 1 · 16 leaves and 5 integrations accepted

**Delivered scope** — [Android 0.148](../../evidence/production/expedition65/receipt.md) was published over ZeroTier. [Receipt](../../evidence/production/expedition65/handoff.json) tracks the last observed delivery stage. [Review decisions](expedition65-review.md) cover the reconstructed layout, 2014 rules and scenario loadouts. The interface agreement below is the original plan. The implementation uses Combat65, Mine65, Adventure65, a dedicated scene and client, with an independent compiler check in game/build.cjs. A fifth Astra Low assignment covered 4.1 to keep source review independent of the walkthrough.

Bring the full six locations and authored mechanics of Louis Lucien's [Gunpowder & Goblins](https://friendorfoe.com/d/One%20Page%20Dungeon/1PDC%202021.pdf#page=75) into ANDND as a second selectable, persistent, offline campaign with 2014 5e defaults. Existing source and abridged benchmark in private/campaign-runtime64/operator are read-only. Keep original text, player information and private fixtures out of the bundle and public logs. Original visuals, adapted campaign data credited and marked [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Use SRD 5.1 for gaps, credit it, document variant decisions with sources, no silent replacements. Protect Death House, existing saves, installation identity and updater. No paid calls, model training, learned visual extraction or external release beyond the established enrolled phone. Track interventions, failures and counter readings separately.

**Shape.** The helper returns 4 × 2, depth zero root, four branches at depth one with four leaves each at depth two, 16 leaves and five integrations. Fully expanded. Integer prefix gives parent, scope and evidence owner. Chat 1 coordinates and accepts. Astra 6.3 Low implements and verifies. W is private/expedition65 and E is evidence/production/expedition65. Each agent uses W/role and E/role, puts its thread ID in W/role/thread.txt and records task IDs, verification, authoring decisions, interventions and automation.json. Dates and times for Joey use Denver. No supplied deadline. Time column and all allowances are **uncorrected** active minutes after start or prerequisites. Window A is parallel development, B begins once individual inputs are ready, C joins after a slot frees, D covers acceptance. Allow 35–75 minutes elapsed with overlap plus external delivery wait. Controls and references permit parallel preparation. The original brief and the contract below are inputs to all branches. Only explicit after dependencies block completion.

## Interface agreement

**Superseded execution contract.** The historical expedition had separate world, combat and client modules. Preserve the authored adventure, verified encounter facts, replay evidence and saved fields. The [current architecture audit](architecture-audit.md) covers ownership, offline play and migration.

## SMART execution

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Compile six-area data with traversable map, props, stairs, disclosures and source references | Check all areas, links and placements including a locked and reverse case | World using pinned source and #63/64 | Accurate shared map | A, 9 | [Accepted](../../evidence/production/expedition65/world/receipt.md) |
| 1.2 | Add alternate interactions, reusable triggers, keys, environmental fire and disarm | Exercise four vault routes, flame and trap branches including prevention | World after 1.1 | Preserve choices and consequences | B, 7 | [Accepted](../../evidence/production/expedition65/world/receipt.md) |
| 1.3 | Add measured containers, discoveries, crafting, potion use and loot | Verify distinct water solutions, blocked wrong amount and usable rewards | World after 1.1 | Play every location with state | B, 9 | [Accepted](../../evidence/production/expedition65/world/receipt.md) |
| 1.4 | Bind clock, traversal, encounters, journal, saves and restore | Retain inventory, rolls and triggers across restore, reject invalid commands | World after 1.2–3 and battle contract | One offline writer | B, 7 | [Accepted](../../evidence/production/expedition65/world/receipt.md) |
| 2.1 | Implement reusable spatial rosters and individual turns with 2014 attack rules | Check mixed groups, occupancy, timing, conditions, HP and victory | Combat using #64 and House references | Replace grouped demonstration | A, 10 | [Accepted](../../evidence/production/expedition65/combat/receipt.md) |
| 2.2 | Add firearm equipment and use by both sides | Check ammunition, close and far dice, blocked and resumed reload | Combat after 2.1 | Authored weapons | B, 6 | [Accepted](../../evidence/production/expedition65/combat/receipt.md) |
| 2.3 | Supply twelve potion outcomes and duration, item counters and presentation cues | Deterministic cases cover all outcomes including expiry and restoration | Combat using shared actor schema | Persistent unusual effects | A, 8 | [Accepted](../../evidence/production/expedition65/combat/receipt.md) |
| 2.4 | Supply triggerable groups, flying tools, full mage table and enemy tactics | Verify correct rosters and each of ten roll outcomes with legal targets | Combat after 2.1–3 | Complete combat mechanics | B, 10 | [Accepted](../../evidence/production/expedition65/combat/receipt.md) |
| 3.1 | Offer campaign selection with party creation and isolated resume | New campaign reaches either flow, old saves remain separate | Client using current builder and home | Second playable option | A, 8 | [Accepted](../../evidence/production/expedition65/client/receipt.md) |
| 3.2 | Integrate furnished 3D terrain, actors, pan, zoom and tap navigation | Check movement, interactive props and same scene in combat at phone width | Client with mock view then 1.1 | Preserve ANDND feel | A–B, 12 | [Accepted](../../evidence/production/expedition65/client/receipt.md) |
| 3.3 | Present action targets, tracker, feedback, inventory, effects and endings | Verify legal map targets, action results, log and Back affordances | Client after 3.2 and action schema | Access each mechanic | B, 9 | [Accepted](../../evidence/production/expedition65/client/receipt.md) |
| 3.4 | Wire local persistence, attribution and release build | Load real assembled client and preserve state after refresh, expose credits | Client after 3.1–3 and 1.4 | Durable offline play | B, 5 | [Accepted](../../evidence/production/expedition65/client/receipt.md) |
| 4.1 | Compare source obligations with supported pack bindings | Report missing/unsupported capabilities and reject removed required record | Compiler Low after 1.1 data, operator source | Detect omissions | C, 7 | [Accepted](../../evidence/production/expedition65/compiler/receipt.md) |
| 4.2 | Build reusable verification of campaign outcomes and interventions | Exercise witnessed branches and restore comparisons, preserve failures | Audit Low after 1 and 2 | Automate coverage | C, 8 | [Accepted](../../evidence/production/expedition65/audit/receipt.md) |
| 4.3 | Play all areas using assembled interface and separate saves | Verify real taps, initiative, inventory, transitions, resume, ending and return | Audit Low after 3 | Independent player path | C, 10 | [Accepted](../../evidence/production/expedition65/audit/receipt.md) |
| 4.4 | Review credits, count decisions, collect counter deltas and deliver one update | Scoped checks pass and report actual publication stage or specific blocker | Coordinator after 4.1–3 with Low help | Honest handoff | D, 6 | [Published](../../evidence/production/expedition65/receipt.md) |

## Integration

| ID | Owner, method and acceptance | Allowance and status |
|---|---|---|
| 1 | World runs compiled map through shared actions, conditions and restore. See E/world | B, 3 min, [Accepted](../../evidence/production/expedition65/world/receipt.md) |
| 2 | Combat verifies all rolls, groups and item actions together under deterministic seeds. See E/combat | B, 3 min, [Accepted](../../evidence/production/expedition65/combat/receipt.md) |
| 3 | Client integrates 1 and 2 with menu and assembled renderer on touch screen. See E/client | B, 4 min, [Accepted](../../evidence/production/expedition65/client/receipt.md) |
| 4 | Coordinator and audit reconcile fidelity, play path, isolated save, intervention ledger and release checks. See E/audit | D, 3 min, [Published](../../evidence/production/expedition65/receipt.md) |
| root | Coordinator checks role results, credits, release status, disabled or missing mechanics and merged automation report. See E/receipt.md | D, 3 min, [Published](../../evidence/production/expedition65/receipt.md) |

Dependencies join 1 and 2 in parallel on agreed contracts, then 3, 4 and root. Publish only once, inspect prior receipt first. Record actual limits instead of treating a test counter or plan as proof of playability.
