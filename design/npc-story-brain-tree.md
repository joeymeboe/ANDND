# The Floodgate • Brain Tree 3 × 2

Revision 1, December 13, 2026 (Denver). The follow-up to the [NPC pilot](npc-story-brain-tree.md) continues the delegated XX choice with three branches at each of two levels, nine implementation tasks and four integrations. This record covers planning, execution and repeatable verification of the public story. There is no fixed deadline.

## Agreement

Put a responsive keeper inside the shared game engine. A visitor can ask for the job or head straight inside, discover an alternative by investigation or trust, return from a verified expedition and decide where the river goes. Keep private statements local and preserve the first playable journey after reopening a save. Complete this milestone only when the new ending and legacy protections both pass.

- The NPC developer owns `game/area.js`, `game/area-play.js`, `game/area-dm.js`, `campaign/lockhouse-story.json`, the NPC tests and this record. The map and app developers supply the shared board, UI, game assembly and phone release separately.
- Consume a public 5e map and the pure Square completion predicate. The keeper appears at quay in floodgate / sluice. Pack the map with the source story before play so the existing area fingerprint covers choices, hints and reactions.
- Use existing commands, private dialogue confirmation, story clocks, character sheets, checks and journal replay. This adventure has no clock. No model calls, private files, live saves, build or distribution work belongs in this milestone.
- The desktop pilot remains a separate demonstration. The live path uses verified command state and the existing save journal so it does not inherit the pilot's short-history limit. Risks include a party member missing a witnessed return, a stale outcome from the first fight and a copied fact being mistaken for observed conduct.

## Execution schedule

The proposed active effort is **13–26 hours** including **4–8 hours** for integration. The first combined state through W8 accounts for **8–16 hours**. These provisional human engineering estimates are planning allowances. Windows describe work order and dependencies, independent of elapsed time.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Write the quay briefing | — | W1 | 1–2 | complete | [Case 1.1](../evidence/npc-story/checks.txt) |
| 1.2 | 1 | 2 | Offer a lead and a fallback | 1.1 | W2 | 1–2 | complete | [Case 1.2](../evidence/npc-story/checks.txt) |
| 1.3 | 1 | 2 | Validate authored reactions and hints | 1.1 | W3 | 1–2 | complete | [Case 1.3](../evidence/npc-story/checks.txt) |
| 1 | root | 1 | Playable story contract | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Case 1](../evidence/npc-story/checks.txt) |
| 2.1 | 2 | 2 | Remember each visitor separately | 1 | W5 | 1–2 | complete | [Case 2.1](../evidence/npc-story/checks.txt) |
| 2.2 | 2 | 2 | Guide the current visitor | 1 | W6 | 1–2 | complete | [Case 2.2](../evidence/npc-story/checks.txt) |
| 2.3 | 2 | 2 | Verify the exact return to the quay | 1 | W7 | 1–2 | complete | [Case 2.3](../evidence/npc-story/checks.txt) |
| 2 | root | 1 | Witnessed changes in the shared runtime | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Case 2](../evidence/npc-story/checks.txt) |
| 3.1 | 3 | 2 | Resolve three endings | 2 | W9 | 1–2 | complete | [Case 3.1](../evidence/npc-story/checks.txt) |
| 3.2 | 3 | 2 | Preserve play across recovery | 2 | W10 | 1–2 | complete | [Case 3.2](../evidence/npc-story/checks.txt) |
| 3.3 | 3 | 2 | Protect older adventures | 2 | W11 | 1–2 | complete | [Case 3.3](../evidence/npc-story/checks.txt) |
| 3 | root | 1 | Restorable choices | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Case 3](../evidence/npc-story/checks.txt) |
| root | — | 0 | The Floodgate story integration | 1 2 3 | W13 | 1–2 | complete | [Case root](../evidence/npc-story/checks.txt) |

### 1.1 · Write the quay briefing

- **Specific** — Write a raw Area body with Ivo on the quay, the brass crank objective and two distinct public costs.
- **Measurable** — Require a visible first conversation, prompt encounter access and no timer or unearned result. Record the opening view.
- **Achievable** — Developer using the public Area format and map author’s handoff. No prerequisites.
- **Relevant** — The keeper needs a specific request and a reachable objective.
- **Time-bound** — W1 at implementation start. Allow 1–2 active hours.
- **Execution** — Check the body contains no encounter or digest, then attach a map before signing the content.

### 1.2 · Offer a lead and a fallback

- **Specific** — Offer an Investigation check and independent key presentation to learn about another path for the water.
- **Measurable** — Confirm success teaches the clue, failure leaves the item route open and cancellation spends no roll. Record each path.
- **Achievable** — Developer using 2014 AreaPlay checks and witnessed show events. Requires 1.1.
- **Relevant** — An unlucky roll must not strand the traveler.
- **Time-bound** — W2 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Exercise both check outcomes, a cancelled preview and the key after a failed roll.

### 1.3 · Validate authored reactions and hints

- **Specific** — Extend Area validation for bounded keeper reactions and guidance linked to real people, places and events.
- **Measurable** — Reject bad links, excess rows, unknown fields and an unwitnessed item. Record rejection counts and a round trip.
- **Achievable** — Developer using Area.index and the canonical content fingerprint. Requires 1.1.
- **Relevant** — Authored instructions must stay inert and tied to the correct scene.
- **Time-bound** — W3 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Mutate a clean document and verify the reader refuses each malformed rule before play.

## 1 · Playable story contract

**Integration** — Developer in W4. Allow 1–2 active hours. Requires 1.1, 1.2, 1.3.

Attach a public map to the story, round trip the packed area and compare the reader’s first interaction and the check fallback.

**Acceptance** — Pass when the same briefing and board access survive packing with no prematurely visible endings. Record case 1.

### 2.1 · Remember each visitor separately

- **Specific** — Match confirmed private statements and actual presentations to the speaker and recipient, including DM proposals.
- **Measurable** — Require no change on cancel, copied facts or an unrelated visitor. Record a direct and confirmed presentation.
- **Achievable** — Developer using AreaPlay memory, journal and command validation. Requires 1.
- **Relevant** — The keeper must distinguish personal trust from shared clues.
- **Time-bound** — W5 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Speak, switch, share a clue and check Ivo’s words before and after each transition.

### 2.2 · Guide the current visitor

- **Specific** — Publish a short local hint and answer a next-step question from the same information.
- **Measurable** — Require hints to follow known facts and omit hidden choices and pending prompts. Record player and DM views.
- **Achievable** — Developer using AreaPlay.view and AreaDM.reply. Requires 1.
- **Relevant** — The reader and DM should agree about the immediate objective.
- **Time-bound** — W6 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare fresh, briefed, switched and confirmed states. Keep older area views byte-compatible.

### 2.3 · Verify the exact return to the quay

- **Specific** — Validate the board and replay every command through the earliest completed objective for multi-encounter maps.
- **Measurable** — Reject partial progress, fabricated claims and duplicate results. Record a successful return and legacy replay.
- **Achievable** — Developer using Square.validate, Square.complete and the existing single-encounter check. Requires 1.
- **Relevant** — The keeper must wait for actual completion, including the crank and the return.
- **Time-bound** — W7 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Test a premature claim, the first valid command, retries and a post-completion claim. Exercise an older map too.

## 2 · Witnessed changes in the shared runtime

**Integration** — Developer in W8. Allow 1–2 active hours. Requires 2.1, 2.2, 2.3.

Carry a private promise through the verified journey and compare each actor’s response. Restore history before the return and check the result again.

**Acceptance** — Pass when a keeper responds to the right visitor, correctly recognizes completion and leaves other exchanges private. Capture case 2.

### 3.1 · Resolve three endings

- **Specific** — Apply the two public choices and the optional spillway only after completion. Give each a consequence and a unique keeper response.
- **Measurable** — Require three distinct confirmed endings, cancellation without a result and no second reward. Record all branches.
- **Achievable** — Developer using finish events, the victory fact and conditional reactions. Requires 2.
- **Relevant** — Consequences should follow the player’s final decision.
- **Time-bound** — W9 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Replay one verified save into each branch and test a forced choice before its conditions hold.

### 3.2 · Preserve play across recovery

- **Specific** — Rebuild the chapter from the same play and board history, including a pending decision.
- **Measurable** — Require exact restored views and no duplicate reward, statement or roll after a retry. Record a damaged history rejection.
- **Achievable** — Developer using AreaPlay requests, AreaStore and the public board. Requires 2.
- **Relevant** — A session interruption must leave the choice intact.
- **Time-bound** — W10 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Serialize the accepted journey, reopen the store and compare the continued branch with uninterrupted play.

### 3.3 · Protect older adventures

- **Specific** — Run prior area, dialogue and board tests and check a no-policy view against its established contract.
- **Measurable** — Require the previous single encounter and existing reader regressions to pass. Record the test command and counts.
- **Achievable** — Developer using public fixtures and existing Node regression suites. Requires 2.
- **Relevant** — The new campaign must coexist with prior saves and story files.
- **Time-bound** — W11 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Run the old reader and battle cases from source independently of a new Android build.

## 3 · Restorable choices

**Integration** — Developer in W12. Allow 1–2 active hours. Requires 3.1, 3.2, 3.3.

Exercise both required options and the conditional route after restoration, then repeat a previous adventure without reactions.

**Acceptance** — Pass when all confirmed costs remain distinct after restoration and no existing format regresses. Capture case 3.

## root · The Floodgate story integration

**Integration** — Developer in W13. Allow 1–2 active hours. Requires 1, 2, 3.

Load the handoff story with the actual paired map. Follow both fights, crank pickup, return, conversation, decision and replay through the shared game scripts.

**Acceptance** — Pass when the original public adventure runs without private data, forced repeat turns or a new save format, and all behavioral checks pass. Record both the structural and runtime results.

## Verification and next work

Run `python3 -B tests/npc-story-tree.py` for document structure and `node tests/npc-story.cjs` for behavior, from the repository root. Each behavior case matches the schedule ID. Reopen dependents after a failed check. Record the failure, repair and rerun the suite before closing an integration.

The story passed the public checks. See [behavior evidence](../evidence/npc-story/checks.txt) and [document check](../evidence/npc-story/plan.txt).

The next independent design question is how to support travel and NPC-to-NPC reports without granting unearned knowledge. The app owner verifies the packaged reader and delivery separately.


## Integration notes

The [source adventure](../campaign/lockhouse-story.json) is an unsealed body. The reader attaches the [map](../campaign/lockhouse-map.json) and then packs it with a single victory fact. No individual talk, item, check or draw may grant that fact. A replay through the first valid return must agree with the board. Older maps retain their first-victory rule.

The optional `reactions` on an authored person are evaluated from top to bottom. The first rule matching every supplied condition wins. `heard` matches the last private statement from this visitor to this recipient. `met` and `shown` require that visitor's committed journal entries. `returned` checks the original audience of the verified return. `ending` selects the chosen public consequence. A shared discovery does not fabricate a witnessed deed. Only author-written lines and the traveler's own public journal reach the reader.

The optional `guidance` list chooses the first matching location, required facts and any held item or attempted check. The reader and the local DM share this text. Pending choices and endings take priority over hints. Roll failure never consumes the key route. The two ordinary endings are immediately available once the objective is complete. A third requires the alternative channel.

### Reproduce the checks

Run these from the repository root with the project's Node dependencies. The browser check uses the app owner's assembled game, isolated browser contexts and a public encrypted test checkpoint. It exercises the reader through touchscreen controls. It does not install an Android build.

```sh
python3 -B tests/npc-story-tree.py
node tests/npc-story.cjs
node --test tests/area.cjs tests/area-timeline.cjs tests/area-faults.cjs tests/dm-dice.cjs tests/square.cjs tests/square-recovery.cjs tests/square-victory-upgrade.cjs
node tests/npc-story-ui.cjs
```

[Seven compatibility suites](../evidence/npc-story/legacy.log) passed, including the earlier single-combat witness and save recovery cases. The new story suite rejected 15 malformed authoring variants and recovered all three final decisions. One early assertion expected a repeated briefing to include an already shared clue. The corrected check tests the keeper's words separately from the journal's newly learned facts.


The [phone-size reader checks](../evidence/npc-story/browser.log) completed in portrait and landscape against the recorded HTML. They cover opening the adventure, a private promise, switching travelers, a DM hint, encrypted restoration from a two-fight run, cancellation, cold recovery of a pending ending and Ivo’s response afterward. An early review found that filtering the final reader to conversation could hide confirmation buttons on a new DM prompt. The reader now preserves pending choices. Both Confirm and Cancel appeared after the ending in both layouts. These browser checks are separate from installation or physical phone testing.
