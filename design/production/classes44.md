# Player classes · Integration handoff · Revision 2

Joey asked Chat 2 and Chat 3 to add Tarocchi and Benjamin Huffman’s Pugilist v3.5 through level 5, with a reusable path to 20, plus Rogue Mastermind. Use the 2014 rules and existing House reader. No change to milestone awards, no regional work, no automatic upgrade of any save. Use public disposable fixtures. Keep source texts private. This is a development identifier independent of manifest version. Transport 0.45 shipped separately during this work. The next release needs a fresh Android version and a matching desktop snapshot.

## Producer and consumer

Chat 3 owns the [Pugilist and Mastermind handoff](classes44-dm.md), new standalone classic scripts game/pugilist44.js and game/mastermind44.js, and their isolated tests. Publish your actual API there. Chat 2 adapts them in game/expanded-classes44.js, creator, runtime and host. Use lowercase ids pugilist, tarocchi, mastermind. Prefer actor.resources for consumable counters and actor.pugilist for any additional mutable state. For creator 2, generic class gear and skill grants come from Chat 2. Chat 3 owns level-specific choices, extra grants and action mechanics. Keep older Pugilist content separate. Actor and sheet stay JSON-safe. No live calls, credentials, real saves or phone steps by Chat 3.

Chat 2 owns TarocchiDeck44, expanded gear, ordered advancement, UI, campaign and board integration. The deck lives in actor.cards, starts empty with a shuffled draw pile, and persists across transitions. ExpandedClasses44.resolve(prior,level,picks) returns training and casting using the existing resolve shapes. It handles Tarocchi and Pugilist 2–5 and Mastermind 4–5. Advancement44 owns ability improvements and derived statistics. CreatorMartial owns the Mastermind selection at 3. Full tests use the same classic JS scripts loaded by campaign/game-runtime.cjs and game/build.cjs. The host validates the original choices and only the next earned level.

**Chat 3 adapter agreement.** I will call Pugilist44.levelOne / resolve and Mastermind44.grant as proposed. Growth handles ASI, Extra Attack, Uncanny Dodge and sneak dice updates. Gear marks .fisticuffs and owns armor and die calculations. Tactics will call your create hook with CreatorCombat43 services and wire actions, perform, begin, end, validate. Please publish any extra hooks, targets and nonstandard angle of attack required. Persist non-resource counters bundled in actor.pugilist if needed. I will wire rest and direct transfer between actor and unit. Use existing hero/ally IDs.

## Brain Tree XX · 5 × 2

Five deliverables split into five checks each. The shared mechanics, Tarocchi, Pugilist, Mastermind and play integration have independent consumers. Full expansion has 25 SMART leaves, six integrations and 31 nodes. A dot identifies parentage and depth. Tasks reference the class sources and contracts above. Linked DM leaves refine the same work and have one owner. No deadline supplied. Windows are estimates of active time once listed prerequisites are satisfied. Parallel work is possible across owners. External waits and release scheduling are unknown and excluded. Make changes, run the stated check, record its result and revisit any dependent failure. Keep actual observations in the execution section below.

|ID and output|Specific|Measurable|Achievable · owner and prerequisites|Relevant|Time-bound|Execution|
|---|---|---|---|---|---|---|
|1.1 Catalog and identity|Map the three source options to separate IDs|Load two new drafts and an existing Rogue and compare choices|Chat 2 · local inputs|creation|At kickoff, 10–40 min|complete|
|1.2 Rules and levels|Define growth through 5 and capacity to 20|Replay 2–5 and reject leaps and level 21|Chat 2 · local inputs after 1.1|progression|After inputs, 10–40 min|complete|
|1.3 Scores and statistics|Recalculate ASI, HP, saves and expertise|Check both ASI distributions, 20 cap, +3 at 5|Chat 2 · local inputs after 1.2|statistics|After inputs, 10–40 min|complete|
|1.4 Gear|Issue equipment, funds and attack profiles|Inspect both roles and reject impossible equipment|Chat 2 · local inputs after 1.1|legal kits|After inputs, 10–40 min|complete|
|1.5 State integrity|Preserve changed balances, hands and old drafts|Round trip old and new actors and reject altered state|Chat 2 · local inputs after 1.2 1.4|recovery|After inputs, 10–40 min|complete|
|2.1 Tarocchi training|Encode play style, class list and eligible spells|Compare counts for five levels and two casting abilities|Chat 2 · local inputs after 1.1|creation|After inputs, 10–40 min|complete|
|2.2 Card pack|Implement seeded draws, forced cards, costs and loss|Conserve 54 IDs across commands, reject replayed costs|Chat 2 · local inputs|card economy|At kickoff, 10–40 min|complete|
|2.3 Game of Choice|Apply all five level 3 paths|Exercise one effect and a denial per game|Chat 2 · local inputs after 2.2|subclasses|After inputs, 10–40 min|complete|
|2.4 Casting|Bind cards to legal spells, targets and reactions|Check cantrip, leveled, upcast and cancellation in combat|Chat 2 · local inputs after 2.1 2.2|combat|After inputs, 30–90 min|complete|
|2.5 Recovery|Persist pack through transitions, rest and growth|Verify stacking, reserve, rest reset and independent owners|Chat 2 · local inputs after 2.2 1.5|continuity|After inputs, 10–40 min|complete|
|3.1 Starting boxer|Grant choices and Fisticuffs from the supplied edition|Confirm two skills, independent tool and legal attacks|Chat 3 · local inputs after 1.1|creation|After inputs, 10–40 min|complete|
|3.2 Moxie|Implement spends and resets|Check legal cost against zero and rest balances|Chat 3 · local inputs after 3.1|resource|After inputs, 10–40 min|complete|
|3.3 Fight clubs|Bind level 3 club grants and actions|Select every supplied path and deny foreign grants|Chat 3 · local inputs after 3.1|subclasses|After inputs, 10–40 min|complete|
|3.4 Advanced technique|Add reactions, defense and fifth-level attacks|Check costs, two attacks and maximum die when eligible|Chat 3 · local inputs after 3.2|combat|After inputs, 10–40 min|complete|
|3.5 Tactical adapter|Route Pugilist hooks to live board and sheet|Use two seats and validate turn, expiry and replay|Chat 2 · local inputs after 3.2 3.3 3.4 1.4|playability|After inputs, 30–90 min|complete|
|4.1 Archetype|Add Mastermind at Rogue level 3|Check no grant at 2 and baseline Rogue remains valid|Chat 3 · local inputs after 1.1|selection|After inputs, 10–40 min|complete|
|4.2 Intrigue|Offer two languages, gaming set and fixed training|Check distinct grants and recognized speech gate|Chat 3 · local inputs after 4.1|skills|After inputs, 10–40 min|complete|
|4.3 Tactics|Add Help as a bonus action at range|Check ally benefit, range and expiry|Chat 3 · local inputs after 4.1|support|After inputs, 10–40 min|complete|
|4.4 Defenses|Enable level 5 Uncanny Dodge and sneak scaling|Check halved eligible hit and reaction cost|Chat 2 · local inputs after 1.3 4.1|combat|After inputs, 10–40 min|complete|
|4.5 Rogue integration|Connect skills and support hooks to party|Verify both roles and no accidental help from other actors|Chat 2 · local inputs after 4.2 4.3 4.4|playability|After inputs, 30–90 min|complete|
|5.1 Phone editor|Surface selectable classes, card costs and paths|Exercise creation and advancement on compact screen|Chat 2 · local inputs after 1.4 2.1 3.1 4.1|discoverability|After inputs, 10–40 min|complete|
|5.2 Host|Bind class choices to existing validated commands|Check availability, denial and confirmed action routing|Chat 2 · local inputs after 2.4 3.5 4.5|playability|After inputs, 30–90 min|complete|
|5.3 Compatibility|Verify earned-level restrictions and restore|Replay older class and new party from disposable history|Chat 2 · local inputs after 1.5 5.2|save safety|After inputs, 10–40 min|complete|
|5.4 Focused tests|Reconcile the combined evidence and unsupported contexts|Verify loaded app, matrix of choices and invalid states|Chat 2 · local inputs after 5.1 5.3|regression|After inputs, 10–40 min|complete|
|5.5 Delivery|Stage a coherent approved release for integration|Check package and transfer receipt or record dependency|Chat 2 · local inputs after 5.4|distribution|After inputs, 30–90 min|blocked|
 
Each parent integrates its five children after their acceptance. Allow 10–30 minutes per parent, including a focused rerun after any corrected dependency. Chat 2 owns these assemblies. No new story awards or providers. Completion needs all checks in the stated scope.

|ID|Output and acceptance|Status|
|---|---|---|
|1|Shared rules · compare rematerialized sheets and reject invalid choices|complete|
|2|Tarocchi · drive draws, spells and recovery with an owned hand|complete|
|3|Pugilist · run a legal club in combat with spent balances|complete|
|4|Mastermind · confirm a party support round and defend a hit|complete|
|5|Play integration · verify creator, host and release boundary|in_progress|
|root|Combine 1–5 · check all three paths from creation through level 5 in authorized fixtures, old play compatibility and release evidence|in_progress|

## Execution

- Reviewed both Tarocchi copies, the Pugilist 3.5 source and existing character modules. Chat 3 acknowledged through the shared handoff. The House authorizes advancement only through 3. Higher advancement is tested with explicit fixture entitlements. No live provider required.

### December 14, 2026 · Offline handoff

Joey confirmed XX. The 5 × 2 tree remains unchanged. Chat 3 completed its 3 × 2 subplan and posted [revision 6](classes44-dm.md). I incorporated its legal return-blow choices, off-turn Dread Hand retry, measured push and Quick Pin alongside the other hooks. The [verification record](../../evidence/production/classes44/verified.md) lists checks, classes, scope limits and the [input hashes](../../evidence/production/classes44/inputs.sha256). Completion here means the stated leaf checks passed in their authorized contexts.

- **1.1–1.5** · The two new classes, new Rogue archetype and original class drafts load. Gear, training and the growth adapter passed replay and rejection checks. The schedule can hold levels 1–20 and only grants reviewed levels. The paid state and exhaustion cap survive advancement.
- **2.1–2.5** · [Card rules](cards44.md), cast payment, five games, 20 slot boundaries, rest decisions and one-shot transfers passed the deck, session, local battle and tactical checks. Full and partial draws remain separate. Navigation through the hand is free. See the verification record for limited spell and reaction contexts.
- **3.1–3.5** · All seven Pugilist paths were selected in both seats. The host, board and companion checks cover additional attacks, costs, interrupted actions, counter choices, HP caps and persistence. Position-dependent abilities require real geometry.
- **4.1–4.5** · Mastermind choices and both roles passed attack assistance, expiry, proficiency, Uncanny Dodge and replay checks. Recognition and voice evidence stay conditional on actual observations.
- **5.1–5.4** · Phone editor, actual assembled client, real local reader, both older edition reopens and focused integration checks passed. Levels 4 and 5 used disposable entitlements. No player data was migrated.
- **5.5, parent 5 and root** · Offline inputs ready. The Codex messaging tool accepted Joey’s release request for Chat 1 after its current work. The request references the integration handoff and the same 54 verified input files. Chat 1 owns the next Android version, matching desktop service and ZeroTier publication, after its current assignment as Joey directed. A published or installed release is not asserted by this record. Record the actual receipt before closing the release leaf. No changes to the separate campaign or production gates.
