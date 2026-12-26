# #58 · Granted actions and remaining actions

[TODO #58](../../TODO.md) · Windfall · Revision 1 · Chat 3 owns the isolated proposal. Chat 1 reviews and integrates it after the existing release freeze.

## Outcome

The acting player should see their available actions while looking at the map. The bonus action and an unspent Extra Attack must be distinct from a full action. A permitted additional action must survive spending either of those other resources. The player should be able to choose a supported use at its real price, see the count change immediately and retain it for precisely the legal part of the recipient's turn. Never expose the hidden actor, effect source or timing of another combatant.

The reported case is a Shrine Mystic granting an action to a level 5 Pugilist. Use a disposable equivalent with the same classes and legal grant. The reference to the Shrine does not authorize access to player data. The reported behavior was reproduced through the current reader's one-turn Borrowed Time. The test uses a new encounter and cannot establish the history of an individual save. No new location, item, spell, grant duration, or permissions are implied. Tests should cover a legal action from each currently playable source, plus contract examples for sources without a live caller. Keep unsupported sources separate. Protect offline operation, prior command IDs and existing saves. Include one representative real room path before extending coverage. No live service, device, release or public data transfer.

## Work tree and interfaces

Brain Tree XX uses N=3 and M=2. The three outputs are the accounting model, integration with combat, and the player's visible feedback. Each requires three separate checks. The shared shape helper output gives nine SMART leaves, four integration nodes and thirteen entries. All entries are expanded. The first digit is the parent of a depth 2 leaf. The three depth 1 branches join at root, depth 0. Needs lists blocking completion links only. The following existing interfaces are available reference inputs.

* [Current field choices and resolution](../../campaign/dm-house-battle43.cjs), [combat dispatch](../../campaign/dm-house-incidents43.cjs), [turns](../../campaign/encounter-turns.cjs), [Borrowed Time](../../campaign/mystic10/powers-room.cjs) and [its existing fixture](../../tests/mystic-time-soul.cjs). Check Grant, standard Attack, bonus strike, Extra Attack and a remaining restricted action against current offers.
* [Board](../../game/tactics.js), [Poker](../../game/poker44.js) and [Haste](../../campaign/spell-levels/3/haste.cjs) retain authority over strike limits, timers, resources and effects. Source adapters may report already-approved rights only. A command without an approved owner and payment path stays unavailable.
* [Projection](../../campaign/session-desktop40.cjs), [phone combat](combat-hud.md), [action picker](combat-actions55.md), [HUD](../../game/combat-hud.js) and [interaction guide](../interaction-consistency.md). A provisional actor-only budget carries normal, bonus, remaining attacks and separately restricted uses. Send public counts only. Do not serialize private grant keys, change the player request format or let the phone select spending authority.
* Write proposals, pins, tests, checkpoint and captures under the chat3 windfall economy stage. Do not edit the shared runtime. A changed reader needs the integration owner's compatibility decision and independent deployment. New definitions must preserve accepted readers, pending prompts and hidden subjects. Chat 1 arbitrates shared paths and owns the signed release.

## Schedule

Follow the Needs order below with a single Chat 3 writer. Independent preparation may proceed around a blocked join. Each window is an **uncorrected** active effort estimate in minutes after the start condition, including verification. Lower confidence on timing for historical replay, interactions with modifiers, and offline assembly. No deadline was supplied. Coordinator review, freeze and any independent deployment waits have no elapsed forecast.

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | — | Trace existing granted-action sources and record the reported sequence against current initiative and spending fields. | Reproduce the lost opportunity in a disposable Mystic and level 5 Pugilist fight or record the precise nonreproduction. Log recognized sources and exclusions. | Chat 3 has the field writer, existing time fixture and rules. | Distinguish a real lost turn from a missing indicator. | At pickup, 5–14 | Verified in isolation |
| 1.2 | 1.1 | Define a shared accounting API for owner, availability window, legal use, expiry and remaining normal, bonus and attack resources. | Unit cases must isolate each owner, refuse unearned or expired use and consume a grant once. Record source and before/after counts. | Chat 3 stages a deterministic module using approved field and board inputs. | Prevent one resource from overwriting another. | After source trace, 8–18 | Verified in isolation |
| 1.3 | 1.2 | Reconcile ability, spell and item adapters with their approved restrictions. | Compare a single weapon attack, mobility and prohibited choices. Retain no usable item credit without an approved item effect. Save a source table and refusal evidence. | Chat 3 compares the model to local Haste, Poker and item readers. | Keep a reusable engine without manufacturing grants. | After API, 6–16 | Verified in isolation |
| 2.1 | 1 | Bind the field reader to the model for the witnessed grant and a legal independent Pugilist turn. | One real offer sequence must retain the extra action after Attack, bonus and Extra Attack, then permit one legal spend and reject its repeat. Log costs and counts. | Chat 3 uses an isolated reader overlay and a generated fight. | Repair the reported play sequence. | After model join, 12–28 | Verified in isolation |
| 2.2 | 2.1 | Check changes of owner, pending decisions, source recovery, expiry and suspended or restored turns. | Compare saved and uninterrupted boundaries. End the recipient's turn with and without spending. No credit survives expiry, migrates to another actor or bypasses a required pause. Save snapshots of public counts. | Chat 3 uses disposable state and native resolver calls. | Avoid duplicate or missing turns during a long campaign. | After first field proof, 8–20 | Verified in isolation |
| 2.3 | 1 | Compare board and field adapters to existing legal actions, including existing action restoration and spell or item costs. | Demonstrate unchanged ordinary behavior and separately accounted restricted uses for supported sources. Test unavailable and stale actions. Record treatment of old readers and unsupported callers. | Chat 3 uses current authoritative board and field code as references. Shared merges remain with Chat 1. | Preserve existing modes beyond the reported fight. | After model join, 10–25 | Verified in isolation |
| 3.1 | 1 | Project the viewer's current counts and withhold data outside an eligible turn. | Confirm the viewer receives only allowed counts, and no pending or unseen grant escapes. Older payloads must still work. Record shape and denials. | Chat 3 uses the current projection and disposable views. | Show resources without exposing other actors. | After model join, 6–14 | Verified in isolation |
| 3.2 | 3.1 | Add compact, accessible remaining-action indicators beside current combat information. | Update the exact counts through grant and each spend. Preserve targeting, map and journal. A missing or invalid optional budget leaves the original controls usable. Save DOM observations. | Chat 3 stages a HUD-only change on the frozen #55 baseline. | The player can tell what is still possible. | After viewer contract, 8–20 | Verified in isolation |
| 3.3 | 2 3.2 | Inspect actual combat at 320 and 390 pixels through spend and turn change. | Save both screen sizes and compare the indicator with reader choices. Require legible labels, no clipping or blocked control, and one ID per confirmed action. | Chat 3 uses isolated Chromium and synthetic state. | Confirm the new information helps mobile play. | After combat join and UI, 8–20 | Verified in isolation |

| ID | Needs | Integration and acceptance by Chat 3 | Uncorrected active minutes after prerequisites | Status |
|---|---|---|---|---|
| 1 | 1.1 1.2 1.3 | Match every supported grant to one owner, one legal-use policy and one expiry, compare source and accounting records and save denials. | 3–8 | Verified in isolation |
| 2 | 2.1 2.2 2.3 | Compare real offer sequences, interrupted state, departure and return against the model. Require the reported turn to recover its lawful action, with no extra grant on a normal turn. Save joined trace. | 5–12 | Verified in isolation |
| 3 | 3.1 3.2 3.3 | Compare viewer payload, UI labels and map interaction at both widths. Require agreement with real choices in the assembled game including fallback. Keep captures private. | 4–10 | Verified in isolation |
| root | 1 2 3 | Join model, resolver and phone observations. Reconcile the Shrine report, ownership, restrictions, saves and every supported source. Hand Chat 1 exact patches, limits, evidence and combined automation. Signed deployment remains separate. | 5–12 | complete |

## Decisions and continuation

The authority for an action remains with its original field, board, spell or item reader. A budget is derived from that authority. A local HUD can neither grant nor pay a resource. The tables above cover isolated implementation and review. Chat 1 retains authority over shared source, signed packages and publication. No phone delivery is claimed.


## Local verification and evidence

**1.1–1.3 and 1.** The former room resolver converted the grant into a restored ordinary action. Extra Attack then consumed that restoration. The staged model prices a reviewed use by its owner, recipient turn and permitted operation. A separate receipt carries only the counts to the eligible viewer. The original effect remains responsible for granting, expiring and paying for its own use. The three-source contract refused expired, wrong-owner, premature, repeated and disallowed uses. No approved playable item that adds an action was found, so item coverage is limited to the contract. No item grants were added.

**2.1–2.3 and 2.** Isolated tests used measured positions in the reported encounter with disposable level 5 character builds. A separate trained party exercised the complete native reader. The following sequence was observed on the Pugilist. Both unspent and spent credits expired. The caster lost the following turn as required. When the recipient was earlier in initiative, the grant crossed the round boundary and applied on that recipient's next turn.

| Decision completed | Action | Bonus | Extra Attack | Granted |
|---|---:|---:|---:|---:|
| Recipient begins | 1 | 1 | 0 | 1 |
| Attack | 0 | 1 | 1 | 1 |
| Old One-Two | 0 | 0 | 1 | 1 |
| Extra Attack | 0 | 0 | 0 | 1 |
| Restricted strike | 0 | 0 | 0 | 0 |

A suspended paid strike through Divine Smite preserved the ordinary action for acceptance and a restored decline. Action Surge reopened the ordinary action without consuming the grant. Poker Flush provided a paid board Dash. A paid spell-world Haste Dash also retained the main action. Its standalone spell adapter has no new in-room cast permission. The field offers permitted single strikes, Dash and Disengage. No additional Hide or object offers were introduced. The grant count does not authorize casting or provide another attack chain.

Only a newly confirmed Borrowed Time action receives an internal history discriminator. A prior action replays with its original behavior. A legacy queue may use the previous resolver only with the matching complete digest before the first marked grant. Two cold restorations passed. Altering the history discriminator or presenting it as a player choice failed. Old completed turns are not retroactively changed.

**3.1–3.3 and 3.** Inspected five actual assembled-client captures at 320 × 640 and 390 × 844. Four indicators fit one row. Reader-issued snapshots showed the granting actor's spent bonus, the recipient's separate grant, ordinary Attack, available Extra Attack and a granted Dash. On the smaller screen the player backed out of Dash pricing, chose a restricted Attack and selected a visible target. On the larger screen the player chose a restricted Dash. Each final selection sent one original ID. The meter was withheld for pending or wrong-viewer decisions. Absent and malformed counts retained existing controls. The browser used intercepted local responses and the diagnostic assembly, with no network gameplay.

**Root handoff.** The restricted chat3 windfall handoff contains the isolated proposal, preimage and result hashes, the receipt, the six files under tests/action-economy58*, before.json, trace.json, replay.json, sources.log, later.log, ui.json and the five inspected images. Patch digest starts with `65cc0c91ca20`. Dry-run application succeeded. Chat 1 must review the host changes, include the new module in the reader and offline dependency graph, verify the signed integration and handle device delivery. Shared runtime files stayed frozen.

**Automation.** Windfall 58.2.2 reuses a single trained party for both historical and current receipt checks. Windfall 58.3.3 compares the four indicators, layout and exact dispatches at each width. A pinned diff generator checks for unrelated files. Common stored pre-update decisions could further automate compatibility checks. Authority review, visual inspection and release approval remain separate. Individual token data unavailable. No provider calls.

## Android 0.171

Chat 1 accepted the integrated result after reviewing the implementation, phone captures and save checks. [Publication and limits](../../evidence/production/release171/receipt.md) supersede the release status in the branch handoff.
