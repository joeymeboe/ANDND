# Stage 6 · Interactive DM

[Roadmap](../ROADMAP.md) · [Campaign loading](campaign-loading-brain-tree.md) · [Memory guide](../campaign/memory/README.md) · Brain Tree 4×2 · Revision 3 · OpenAI adapter and phone controls implemented, live acceptance pending

**Stage prerequisite** — Stage 5 root

Begin after verifying its versioned reader, filtered scene views, command validator, recoverable saves, the public Ferry and measured encounter fixtures, and test results for private imports. Reconcile the interfaces below against that build.

**Goal** — A player can ask what they see, make a promise, take a legal action in their own words and continue from the same decision after losing the conversation or the connection. A bystander cannot learn a private promise until told. The app remains playable with standard offline controls.

**Scope** — All 16 tasks and five integrations are expanded, 21 records. W10 connects a scripted DM to the actual controls and journal. W15 requires a working interactive host. W21 requires independent recovery, privacy and Android checks. The first private campaign area belongs to [Stage 7](first-area-brain-tree.md). Leave the current chat play paused. Use disposable test plays and original examples throughout.

## Acceptance and responsibilities

| Requirement | Responsible branch | Observable result |
| --- | --- | --- |
| R1 · Durable turns | 1 | One request produces one verifiable turn with its exact words, authorized effects, rolls and next decision. |
| R2 · Player control | 2 | The same action through text, a suggestion or a visible control has the same preview, permissions and cost. Questions and cancellations preserve the game state. |
| R3 · Private, responsive hosting | 3 | A measured host choice delivers grounded replies. Interrupting the host preserves the prompt and leaves standard actions available. |
| R4 · Trustworthy recovery | 4 | A fresh process and an upgraded app resume the right play. Stale input fails, disclosures stay scoped and an interrupted answer is delivered only once. |

## Interfaces and evidence

- **Existing references** — [The Last Ferry](../campaign/example/source.md) provides two travelers, a private lesson and a deadline. [Memory commands](../campaign/memory/README.md), [bridge tests](../tests/bridge.py) and [save tests](../tests/exploration.cjs) provide examples of receipts, rollback and witness checks. The bridge currently exercises a practice encounter. Phone and chat histories are separate. The [Android app](../android/README.md) currently has no Internet permission and its WebView blocks network loads.
- **Proposed turn contract** — Carry campaign, immutable content revision, play, current writer, expected play revision, request ID, actor, exact input and optional typed intent. A proposal can name an actor, verb and visible target or a question. Only the rules engine resolves costs and rolls. The active writer commits the exact reply, effects, audience, linked draws, next decision and recovery receipt. The UI projects the acknowledged result. Branch 1 maps this proposal to the Stage 5 contract.
- **Proposed hosting boundary** — Resolve audience and capabilities locally. Give the speaker only approved observations and memories. Keep GM material, setup, unfiltered transcripts and private saves out of external services. Compare local options with synthetic scenes first. Only an explicit paid request for a reviewed public action phrase is supported. No private campaign transfer is authorized. A host has no save or signing authority.
- **Destinations** — Keep reusable code with the relevant runtime under `game/`, `campaign/memory/` or `android/`. Put reproducible synthetic cases in `tests/` and public evidence under `evidence/interactive-dm/` by node ID. Keep sensitive traces in an isolated private workspace. Never put `private/` in an archive. Preserve [interaction consistency](interaction-consistency.md), the stable package identity, WebView origin, storage keys and updater.

## Execution schedule

For one implementer, proposed active effort is **88–181 hours**, including **16–32 hours** for integration and its checks. The first playable through W10 accounts for **42–83 hours**. W1–W21 are consecutive work windows within this stage. Each ends when the listed result and evidence are ready. No calendar deadline or budget was supplied.

Every row inherits the stage prerequisite. The table and “Requires” clauses describe local completion dependencies. “No prerequisites” means no earlier local output is needed. References describe expected behavior and impose no future-stage dependency. Status and evidence in this schedule apply to the records below.

All ranges are provisional. One person can switch roles in the listed order. Bookkeeping, tests and corrections within the scoped case are included. Hardware and model access, decisions on transport, emulator availability and phone receipt can add unknown waits. Record these separately. Re-estimate after the provider comparison in 3.2 and record elapsed time only after the run.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Define one writer and one request identity | — | W1 | 3–6 | complete | [Seven conflicting request bodies and duplicate](../evidence/interactive-dm/journal-fresh.log) |
| 1.2 | 1 | 2 | Represent an active scene in durable memory | 1.1 | W2 | 5–10 | complete | [Three engine envelopes and full state comparison](../evidence/interactive-dm/journal-fresh.log) |
| 1.3 | 1 | 2 | Commit a resolved turn and its exact words | 1.1 1.2 | W3 | 6–12 | complete | [Matching receipts across four interruption points](../evidence/interactive-dm/journal-fresh.log) |
| 1.4 | 1 | 2 | Resume a pending or undelivered exchange | 1.3 | W4 | 4–8 | complete | [Cold recovery and damaged generation](../evidence/interactive-dm/journal-fresh.log) |
| 1 | root | 1 | A recoverable turn journal | 1.1 1.2 1.3 1.4 | W5 | 3–5 | complete | [Verified map receipts and write failure recovery](../evidence/interactive-dm/dm-tactics-storage.log) |
| 2.1 | 2 | 2 | Build separate views for speakers and listeners | 1 | W6 | 4–8 | complete | [Private lesson and switched traveler](../evidence/interactive-dm/dm-host.log) |
| 2.2 | 2 | 2 | Distinguish a question from an action | 2.1 | W7 | 4–8 | complete | [Intent comparison, private and quoted speech](../evidence/interactive-dm/journal-fresh.log) |
| 2.3 | 2 | 2 | Validate text and taps through one rules path | 1.3 2.2 | W8 | 5–10 | complete | [Text, tap and game engine comparisons](../evidence/interactive-dm/tactics.log) |
| 2.4 | 2 | 2 | Offer suggestions and free text on the phone | 2.1 2.3 | W9 | 5–10 | complete | [Portrait and landscape transcript checks](../evidence/interactive-dm/story.log) |
| 2 | root | 1 | A playable conversation with a scripted DM | 2.1 2.2 2.3 2.4 1 | W10 | 3–6 | complete | [Ferry restart, recall, typed and direct crossings](../evidence/interactive-dm/areas.log) |
| 3.1 | 3 | 2 | Specify what a host may receive and return | 2.1 2.2 | W11 | 3–6 | complete | [Packet restrictions and refusal checks](../evidence/interactive-dm/dm-host.log) |
| 3.2 | 3 | 2 | Compare on-device and desktop hosting | 2 3.1 | W12 | 5–12 | blocked | OpenAI was selected for an opt-in desktop path. Live comparisons are unmeasured and deferred under the [limited-use policy](../AGENTS.md). [Offline integration](../evidence/interactive-dm/host-019.md) passed. |
| 3.3 | 3 | 2 | Ground replies in permitted facts and verified outcomes | 3.2 2.3 | W13 | 6–13 | blocked | Implemented index-only suggestions with [local authority](../campaign/dm-host.md). Acceptance awaits 3.2 and authorized real-play evidence. |
| 3.4 | 3 | 2 | Keep play available through an interrupted reply | 1.4 3.3 | W14 | 4–9 | blocked | Offline cancellation, stale refusal and pending reload passed in [0.19](../evidence/interactive-dm/host-019.md). Live interruption remains unmeasured. |
| 3 | root | 1 | An interactive DM with a tested fallback | 3.1 3.2 3.3 3.4 2 | W15 | 3–7 | blocked | Requires real candidate comparison and reconnect through 3.2–3.4. |
| 4.1 | 4 | 2 | Transfer a disposable play between app and chat | 1 3 | W16 | 5–10 | blocked | Repeat with the selected host after 3. [Copied SQLite handoff](../evidence/interactive-dm/bridge.log) passed in isolation. |
| 4.2 | 4 | 2 | Recover fine details across a long history | 1.4 3 | W17 | 4–8 | blocked | Repeat the [fresh process history](../evidence/interactive-dm/journal-fresh.log) on the chosen host. |
| 4.3 | 4 | 2 | Check every player-facing disclosure surface | 2 3 4.2 | W18 | 4–8 | blocked | Local [screen and witness checks](../evidence/interactive-dm/story.log) passed. Repeat with generated replies. |
| 4.4 | 4 | 2 | Verify a real upgrade with a pending DM turn | 4.1 4.2 4.3 | W19 | 5–11 | blocked | Local [installer checks](../evidence/release/android-0.16.log) passed. Repeat with authorized live host. |
| 4 | root | 1 | A verified cross-session campaign decision | 4.1 4.2 4.3 4.4 3 | W20 | 3–6 | blocked | Needs hosted handoff and continuity evidence from branch 4. |
| root | — | 0 | An interactive DM ready for one private area | 1 2 3 4 | W21 | 4–8 | blocked | Complete the host and connected recovery checks with public fixtures. |

## Work records

### 1.1 · Define one writer and one request identity

- **Specific** — Map Stage 5 play revisions and the journal head to a versioned request and receipt schema. Define ownership, takeover and the exact bytes covered by a request ID.
- **Measurable** — Send the same request twice, then change its actor, play, text or expected head. Require the same saved receipt for an identical repeat and no write for each conflict. Save the request matrix and resulting heads.
- **Achievable** — Proposed storage developer using Stage 5 command fixtures and the memory journal’s commit and status operations. No prerequisites.
- **Relevant** — R1 depends on distinguishing a retry from a new decision.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours including verification.
- **Execution** — Trace a pending turn from input to receipt. Specify the sole writer for each mode, define the comparison fields and run the recorded conflict cases.

### 1.2 · Represent an active scene in durable memory

- **Specific** — Map a loaded scene, member identities, open promises, clock units, pending movement and encounter state into a journal snapshot with versioned engine data.
- **Measurable** — Round-trip a Ferry scene, a square encounter and an older hex fixture. Require equal IDs, grid types, resources, initiative, pending choice and clock units. Record the field comparison and reject unsupported shapes without overwriting a save.
- **Achievable** — Proposed adapter developer using the Stage 5 reader, temporary journals and the existing combat envelope. Requires 1.1.
- **Relevant** — R1 requires recovery to preserve the meaning of a coordinate and the owner of a decision.
- **Time-bound** — W2, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — List fields and defaults. Resolve the older axial coordinate assumption explicitly, preserve the opaque engine checkpoint and validate the reconstructed scene with the originating rules engine.

### 1.3 · Commit a resolved turn and its exact words

- **Specific** — Implement the writer path from accepted intent through reserved draws to one verified receipt containing effects, witness memories, original input, final reply and next choice.
- **Measurable** — Interrupt before a roll, after the roll and after commit before display. Retry each identical body. Require one die result per draw ID, one cost, one event and byte-identical delivered prose. Save the journal head, draw IDs and receipt comparisons.
- **Achievable** — Proposed persistence developer using the memory roll and commit semantics and Stage 5’s atomic rule result. Requires 1.1, 1.2.
- **Relevant** — R1 prevents duplicate costs, regenerated history and apparent success after a failed save.
- **Time-bound** — W3, after prerequisites clear. Allow 6–12 active hours including verification.
- **Execution** — Reserve stable draw IDs before resolution. Bind results to the request, commit together, check the receipt and deliver the stored answer. On uncertainty, look up the head and receipt before retrying.

### 1.4 · Resume a pending or undelivered exchange

- **Specific** — Build a cold-start reader that reconstructs the current scene, outstanding requests, pending rolls and delivery status from verified storage alone.
- **Measurable** — Restart with an unsent draft, a rolled but unfinished turn, an undelivered committed reply and a damaged latest copy. Require the matching next step in each case. Save the recovery trace and confirm conflicting histories stop for reconciliation.
- **Achievable** — Proposed recovery tester using isolated snapshots, receipt lookup and the journal verification path. Requires 1.3.
- **Relevant** — R1 preserves fine detail after process loss or a fresh conversation.
- **Time-bound** — W4, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Discard process memory. Inspect verified heads and the last acknowledged reply, recover the original decision and compare the next command with an uninterrupted control.

## 1 · A recoverable turn journal

**Integration** — Proposed persistence lead in W5, after prerequisites clear. Allow 3–5 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4.

Join the schema, adapter, writer and cold reader. Commit one turn in the Ferry and interrupt one in the measured encounter. Reopen both in reverse order.

**Acceptance** — Pass when each play retains its own speaker, exact text, decisions, rolls and costs, and a stale writer cannot advance either. Archive both receipt sequences and the restart comparison.

### 2.1 · Build separate views for speakers and listeners

- **Specific** — Generate minimal scene packets for the GM, speaking NPC and each player from the current audience, perception, prior disclosures and explicit beliefs.
- **Measurable** — Show the Ferry token privately, then switch travelers. The presenter can recall the lesson, the other traveler cannot, and a later report adds only the disclosed fact. Capture each packet and the independent expected audience list.
- **Achievable** — Proposed narrative systems developer using Stage 5 filtered views and the journal’s per-viewer memories. Requires 1.
- **Relevant** — R2 requires truthful information boundaries before a suggestion or reply is composed.
- **Time-bound** — W6, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Declare permitted fields per recipient. Intersect perception with delivery history, separate belief from fact and refresh packets when a speaker, location or witness changes.

### 2.2 · Distinguish a question from an action

- **Specific** — Create a bounded intent parser for questions, in-world speech, direct commands and requests needing clarification. Preserve the exact text alongside the proposed meaning.
- **Measurable** — Compare “Can I climb?”, “I climb”, a quoted command, a private promise and an ambiguous pronoun. Require no movement, roll, clock or new witness on a rules question or clarification. Record expected and actual intent plus state differences.
- **Achievable** — Proposed interaction developer using the Ferry ladder, synthetic conversations and Stage 5 action IDs. Requires 2.1.
- **Relevant** — R2 protects the player’s agency when words could describe more than one action.
- **Time-bound** — W7, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Write expected classifications first. Resolve pronouns only against eligible visible actors, request clarification on conflicts and route speech separately from mechanical questions.

### 2.3 · Validate text and taps through one rules path

- **Specific** — Bind proposals to the current actor and revision. Present the same legal targets, movement, action cost and confirmations as the Stage 5 controller for supported 2014 5e actions.
- **Measurable** — Compare text and direct controls from matching snapshots for travel, a spell, an item transfer and a reaction. Require equal accepted deltas and receipts for fixed draws. Save diffs for both paths. Invalid targets, cancellation and an out-of-turn actor must spend nothing.
- **Achievable** — Proposed rules developer using the measured encounter fixture and supported action registry. Requires 1.3, 2.2.
- **Relevant** — R2 keeps the DM from silently granting movement, resources or a second turn.
- **Time-bound** — W8, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Resolve IDs against the authorized view. Check ownership, range and cost, request confirmation under the same conditions, revalidate the accepted command and pass it to 1.3.

### 2.4 · Offer suggestions and free text on the phone

- **Specific** — Build a compact conversation panel for a scripted provider. Show the current speaker, two or three distinct permitted options at an open decision, free text and a way back to the map.
- **Measurable** — On narrow portrait and landscape screens, submit one suggestion and an equivalent typed action. Require matching results, a usable keyboard, correct actor on Back and no hidden hint. Capture both journeys. A forced decision must offer only its actual choices.
- **Achievable** — Proposed mobile UI developer using the existing touch harness, view packets and a deterministic provider fixture. Requires 2.1, 2.3.
- **Relevant** — R2 makes talking to the DM predictable alongside ordinary controls.
- **Time-bound** — W9, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Anchor the panel to the selected speaker. Test focus, rotation, accessibility names, interrupted typing and repeated taps. Keep draft text separate from a committed command.

## 2 · A playable conversation with a scripted DM

**Integration** — Proposed playtest integrator in W10, after prerequisites clear. Allow 3–6 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 1.

Start the public Ferry with two travelers. Ask a rules question, make a private promise, climb by text and return by label. Reopen the app and follow the next suggestion.

**Acceptance** — Pass when the question consumed no game time, each trip crossed once, the witness recalls the promise, the other traveler lacks it and the original next choice survives a restart. Save the transcript, actor views and rule receipts.

### 3.1 · Specify what a host may receive and return

- **Specific** — Define a replaceable provider interface limited to speaker context, player-safe observations, permitted proposal IDs, revision, request token and bounded output. Include timeout, cancellation and unavailable states.
- **Measurable** — Inject unknown fields, hidden IDs, stale tokens, oversized replies and instructions embedded in a quote. Require rejection without a write. Save accepted examples and refusal codes. A valid response must contain no raw state patch.
- **Achievable** — Proposed interface developer using the scripted provider and the Android capability inventory. Requires 2.1, 2.2.
- **Relevant** — R3 keeps host replacement independent of the journal and rule implementation.
- **Time-bound** — W11, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Compare the scripted request with the minimal speaker packet, set limits from measured examples and check all boundary cases before allowing any model connection.

### 3.2 · Compare on-device and desktop hosting

- **Specific** — Produce a host decision with measured latency, completion quality, availability, privacy, resource use and setup tradeoffs for both candidates. Record the tested model and settings.
- **Measurable** — Treat live model quality and latency as pending. Use available synthetic evidence and record any measurement gaps. Never generate paid traffic to fill a table. Require zero unauthorized disclosures and zero unvalidated effects. Provisional responsiveness limits must be set against the target device before scoring.
- **Achievable** — Proposed performance reviewer using synthetic packets and available local runtimes. Record available evidence only. No live probe, comparison run or quota-driven test is authorized. Requires 2, 3.1.
- **Relevant** — R3 needs a defensible speed and quality choice that can run on the intended hardware.
- **Time-bound** — W12, after prerequisites clear. Allow 5–12 active hours including verification.
- **Execution** — Inventory access and permitted transport. Reuse existing evidence. The limited-use policy supersedes previous benchmark and repetition instructions. Record any unavailable candidate as unmeasured. Choose a qualifying host or identify the missing capability and leave 3.3 blocked.

### 3.3 · Ground replies in permitted facts and verified outcomes

- **Specific** — Connect the chosen host through 3.1. Separate suggested intent from the authorized final reply. Bind claims about knowledge, rolls, inventory and success to approved facts or a verified result.
- **Measurable** — Replay a false rumor, missed check, conflicting account and an invented item award. Require each factual claim to trace to a permitted fact or a verified rule result for this turn. Block unsupported claims before display. Save a redacted claim review and fallback cases.
- **Achievable** — Proposed DM developer using the selected runtime, scripted reference replies and Stage 5 result records. Requires 3.2, 2.3.
- **Relevant** — R3 keeps narration consistent with what actually happened and what the speaker can know.
- **Time-bound** — W13, after prerequisites clear. Allow 6–13 active hours including verification.
- **Execution** — Generate only from the correct audience packet. Check referenced facts and allowed speech, use a safe clarification or bounded authored reply on uncertainty, and commit the exact accepted text through 1.3.

### 3.4 · Keep play available through an interrupted reply

- **Specific** — Store a recoverable draft and let the player cancel or continue offline. Preserve a submitted operation across restarts. Keep local movement, rule actions and saving usable when the host cannot respond.
- **Measurable** — Disconnect before submission, during generation and after commit. Move locally while an old answer is delayed. Require a preserved question, no duplicate spend and rejection of stale proposals. Capture the offline action and reconnect traces.
- **Achievable** — Proposed runtime developer using the provider fault fixture, saved heads and airplane-mode emulator. Requires 1.4, 3.3.
- **Relevant** — R3 protects continuity when a desktop sleeps or a local model cannot load.
- **Time-bound** — W14, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Separate uncommitted prompts from linked rolls. Reject a duplicate provider operation and revalidate a changed scene. Reconcile the local receipt before accepting a conflicting command.

## 3 · An interactive DM with a tested fallback

**Integration** — Proposed runtime integrator in W15, after prerequisites clear. Allow 3–7 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 2.

Replace the scripted provider with the selected host. Repeat the W10 dialogue and one measured rule action. Cut the connection, use an independent offline control and restore the host.

**Acceptance** — Pass when the recorded host meets its adopted thresholds, preserves the same facts and costs, and a late response cannot undo the offline action. Record the host profile, turn comparisons and disconnect results.

### 4.1 · Transfer a disposable play between app and chat

- **Specific** — Implement an explicit writer handoff using a copied synthetic play, verified content and save revisions, pending decisions, ownership generation and receipt history.
- **Measurable** — Transfer app to chat and back with one pending decision, then submit from the old writer. Require one active owner, matching pending intent and refusal of the old write. Save the head comparison. Interrupt transfer and verify only the last confirmed owner can continue.
- **Achievable** — Proposed storage engineer using disposable app slots and an isolated memory root with no link to the live chat. Requires 1, 3.
- **Relevant** — R4 prevents diverging copies from deciding the same turn twice.
- **Time-bound** — W16, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Quiesce the sender, verify the receiver’s snapshot and change ownership only after durable acknowledgment. Exercise reconnect, mismatched content and conflicting histories.

### 4.2 · Recover fine details across a long history

- **Specific** — Create a synthetic history with an early exact quote, a minor gesture, a corrected belief and an open promise. Push the first exchange beyond the recent history window.
- **Measurable** — After at least 32 intervening exchanges, discard all host context and reload from disk. Require exact original wording on lookup, current belief for the corrected witness, old belief for an uninformed witness and the same pending decision. Archive lookup and replay comparisons.
- **Achievable** — Proposed continuity tester using journal search, the existing recent-memory limit and fresh provider sessions. Requires 1.4, 3.
- **Relevant** — R4 tests the specific details a summary can lose after repeated compaction.
- **Time-bound** — W17, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Prepare expected answers independently. Restart between segments, query by actor and event, resume the pending decision and compare against a continuous run. Record simulation length separately from real elapsed time.

### 4.3 · Check every player-facing disclosure surface

- **Specific** — Create an audience regression suite covering dialogue, suggestions, map labels, accessible names, notifications, logs and post-restart text.
- **Measurable** — Plant unique test facts in GM-only, private, shared and contradicted records. Require no unauthorized exposure, including paraphrases, and correct recall after a legitimate report. Capture per-surface verdicts and keep any failed transcript isolated.
- **Achievable** — Proposed privacy reviewer using synthetic witness expectations, the mobile UI harness and rendered accessibility output. Requires 2, 3, 4.2.
- **Relevant** — R4 extends the witness rule to prompts and indirect hints.
- **Time-bound** — W18, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Rotate player and speaker, repeat after a lost connection, scan for unique markers and review meaning independently. Correct the first overbroad input and rerun affected consumers.

### 4.4 · Verify a real upgrade with a pending DM turn

- **Specific** — Prepare an upgrade and interruption report covering previous public saves, the active DM fixture, both app save generations and installer recovery.
- **Measurable** — On clean and upgrade profiles, force-stop during a draft, pending draw, confirmation and committed reply. Require the matching next action, one charge and unchanged unrelated saves. Save version, game digest, slot comparisons and recovery receipts.
- **Achievable** — Proposed Android tester using the [isolated upgrade procedure](../android/README.md#runtime-checks) and disposable keys. Confirm profile availability at setup. Requires 4.1, 4.2, 4.3.
- **Relevant** — R4 protects a resumed conversation across Android lifecycle and package changes.
- **Time-bound** — W19, after prerequisites clear. Allow 5–11 active hours including verification.
- **Execution** — Verify fixture signatures, capture old state, cancel then install a test update. Compare offline and connected starts, including interrupted restore and a new content revision.

## 4 · A verified cross-session campaign decision

**Integration** — Proposed QA lead in W20, after prerequisites clear. Allow 3–6 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 3.

Run a copied history through a handoff, provider restart, correction known to one speaker and an Android upgrade. Use the prewritten audience and decision tables as the independent reference.

**Acceptance** — Pass when the right writer and next choice survive, each private callback belongs to its audience and no completed result can replay a cost. Archive the redacted comparison and unresolved capability list.

## root · An interactive DM ready for one private area

**Integration** — Proposed project integrator in W21, after prerequisites clear. Allow 4–8 active hours including verification. Requires 1, 2, 3, 4.

Run the public story and square encounter through the accepted host and offline controls. Verify R1–R4, refresh directions and hand off the capability and recovery results. For a finished public test, raise both Android version fields, verify both save generations, compare existing delivery status and use the normal release script once.

**Acceptance** — Pass when the two journeys preserve audience, agency and verified history, the release contains only approved public inputs, the signed game matches the tested bytes and the transfer is verified or submitted. Save the signer comparison, digest, host limitations and delivery status. Track phone receipt and installation separately.

## Decisions and continuation

- OpenAI on desktop is the selected optional adapter. Model acceptance is still open in 3.2. If neither candidate qualifies, preserve the comparison and playable scripted fixture. Keep the hosting integration open and record what must change before retesting.
- Stage 5 passed on 0.15. Run `python3 -B tests/remaining-trees.py` from the project root to review schedules and cross-stage gates. The validator checks plans only.
- Revision 1 assigns the journal and writer contract to 1, interpretation and controls to 2, hosting to 3 and independent verification to 4. Update the schedule with real artifacts, receipts, changed estimates and blockers. Reopen affected checks after a contract, host or content revision changes. Keep IDs stable or map replacements.
- The Stage 7 handoff needs the accepted host profile and its limits, the tested private import boundary, reproducible turn and recovery fixtures, 5e capability list, and the public release record. No test has been run against a future host or live campaign as part of this plan.

## Execution record · 0.16

[The signed 0.16 build](../evidence/release/signed.log) includes these offline controls. The [delivery record](../evidence/release/delivery.log) reports submission only. The scripted player journey through W10 and the provider boundary through W11 passed independently of credentials. [Host configuration and continuity](../campaign/dm-host.md) describe the desktop secret, consent, packet, replay rules and measurement procedure. No provider or real credential was used. The standalone profile measures JavaScript work only. The APK has no Internet permission.

- Branch 1 covers an app draft, a reserved roll, deterministic retry, a committed reply and loss of the latest generation. Both the prior random stream and [new story rolls](../evidence/interactive-dm/dice.log) are reproducible. The [scene adapter](../campaign/dm-scene.cjs) preserves the original coordinate system, resources and pending choice.
- Branch 2 covers bounded offline suggestions and free text. [The public tactical fixture](../evidence/interactive-dm/tactics.md) and the Ferry use only visible actions. The live chat campaign remains separate.
- Branches 3 and 4 have usable isolated components. The [SQLite exercise](../tests/dm-bridge.py) passes an unplayed decision to a disposable journal and back to the app writer. It uses the real storage and rules APIs. There is no device-to-desktop synchronization service. The real-time provider, network route and subjective quality are open.
- Recheck 3.2 against approved targets and measured budgets. If either provider changes, reopen packet scope, latency, claim review, interrupted retries and leakage checks before connecting private content.

## Independent work · 0.18

The desktop host now supports a per-request, opt-in keyring lookup. [Synthetic checks](../evidence/linked-campaign/keyring.log) exercise consent, stale scene rejection during unlock, cancellation, timeout, invalid credentials and redaction with a fake secret utility. The [handoff tests](../evidence/autoplay-next/handoff.log) cover both snapshot formats, confirmations and competing writers through a linked adventure. A stale reader cannot start a story decision during a fight or on another floor. This work uses the local simulator. It leaves the 3.2 hosting comparison open.


## Independent work · 0.19

**Live provider use was zero, including failures.** No real key lookup, authentication request, model listing, paid smoke test, speculative reply or benchmark was performed. No remaining implementation blocker required a live exception. Keep the real play paused. Previous performance and repetition targets do not authorize any spend. See the [limited API instructions](../AGENTS.md).

The schedule preserves 11 completed nodes and ten blocked acceptance nodes. Development continued independently of the unmeasured hosting comparison. The [implementation record](../evidence/interactive-dm/host-019.md) and [desktop guide](../campaign/dm-host.md) cover these handoffs.

- **3.1 and 3.2** — Implemented an explicit desktop opt-in with a configurable model, fixed OpenAI Responses destination, strict token and index schema, no tools or redirects and bounded usage. The actor sends only a reviewed action phrase and visible choices. The host reads the key from Secret Service only after a durable reservation. Desktop startup, offline controls and pairing require no key. The default is offline.
- **3.3** — The [shared phone contract](../game/dm-link.js) keeps dialogue, actor-specific recall, private imports, uncertain questions and recognized actions local. [Story](../game/area-play.js) and [5e tactical](../game/dm-tactics.js) suggestions open review and use the same authoritative actions, resource checks, receipts, rolls and confirmation paths as local play. No generated facts, patches or narration are accepted. Free-form conversation remains outside this release.
- **3.4 and 4** — The [Android folder bridge](../android/src/io/joey/briarwick/DMFolder.java) exchanges encrypted files with an [explicit foreground process](../campaign/dm-desktop.cjs) using a fresh challenge and one-shot commitment. A new process cannot accept a stale commitment. The desktop records a redacted charge before dispatch with three attempts per play, twelve across the ledger, 8,192 reserved input tokens and 96 maximum output tokens per attempt. There is no automatic retry. A cancelled or ambiguous attempt stays charged. Player drafts, current ownership and pending confirmations survive the tested interruptions. Editing or cancelling cannot move a character or spend game resources.
- **Release** — [Signed 0.19](../evidence/interactive-dm/signed-019.log) retained the app identity, offline permission set and storage identifiers. [One KDE Connect submission](../evidence/interactive-dm/delivery-019.log) succeeded through ordinary sharing. The mounted filesystem was unavailable. Phone receipt is unverified. Do not resend or seek routine confirmation.
- **Open dependencies** — The paired device needs filesystem permission for two-way access to a dedicated DM subfolder, or an equivalent user-chosen shared folder. Physical pairing, provider account access, live response quality, latency, interruption, billing and a physical upgrade with a pending live request remain unmeasured. Leave them pending until evidence is available from deliberate play. No live check is needed now. Before a future change, review the specific affected boundary and use only its focused synthetic fixture. Stage 7 remains gated.
