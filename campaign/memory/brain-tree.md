# Campaign memory · Brain Tree XX

## Brief and scope

Joey asked for a durable DM memory system that preserves fine details through long gaps and context changes. Revision 1 covers planning and implementation for the local chat test. The four branches separate storage, memory semantics, operating the session and adoption. N = 4, M = 2. The skill helper produced 16 leaves, 5 integrations and 21 nodes. All nodes are expanded. This file is the authoritative project record.

Success means the original conversation, current PC, scene, point of decision, individual memories and recorded changes can be reconstructed on disk. Test cold restart, false recollection, retries, long gaps, damaged copies, audience isolation and recovery. Preserve private sources, setup and the paused timeline. Exclude Android changes, publishing and background collection. No deadline or budget was supplied.

Inputs are the existing play snapshot and ordered event, active campaign selection, private player sheet, conversation, campaign/format.md and the interface below. The lead handles integration, adoption and tests with three parallel contributors on storage, state and recall. Python and SQLite run locally. All samples outside the private folder use invented data. Exact DM prose must enter through an explicit turn commit. The client provides no guaranteed after-message hook. Test that a fresh DM can follow the project entry point. No prediction of future model compliance or physical disk lifetime is possible.

## Interfaces and schedule

The reference contract is a nonblocking input. Journal handles JSON requests with monotonic integer game seconds, expected prior sequence and a stable request ID. It returns a committed sequence. Ordered entries supply changes to rebuild and memories to Recall. Each memory has a stable ID, type, exact text, explicit audience and optional topic tags. State patches recurse through objects and replace lists. Only the private adapter binds the source snapshot, play and selected revision. Public projections start from allowed fields.

Only the dependencies in the index gate completion. Sibling modules can be developed against these interfaces ahead of their integration. The helper shape and a topological pass checked unique IDs, depth, all leaf fields, parent membership and cycles. Earliest eligible groups follow. Share the lead across coincident tasks in numeric order. The lead can draft adapters while the first modules are tested.

- Wave 1 · 1.1 + 2.1 + 2.2 + 4.1
- Wave 2 · 1.2 + 1.3 + 2.3 + 2.4
- Wave 3 · 2 + 1.4
- Wave 4 · 1
- Wave 5 · 3.1
- Wave 6 · 3.2 + 3.3
- Wave 7 · 3.4
- Wave 8 · 3
- Wave 9 · 4.2 + 4.3
- Wave 10 · 4.4
- Wave 11 · 4
- Wave 12 · root

The estimates are planning allowances in active minutes with moderate to low confidence. Each leaf can start once its prerequisites pass and finishes within its indicated allocation after pickup. No scheduled external waits. Queue time depends on shared capacity. The expected overall window is roughly 35–70 minutes allowing overlap, local verification and repairs. Integration effort is separate. The critical sequence joins both library branches, then the CLI, migration and recovery.

## Node index

ID | Parent | Depth | Outcome | Blocking IDs | Status
---|---|---:|---|---|---
root | — | 0 | Durable chat DM memory | 1, 2, 3, 4 | complete
1 | root | 1 | Durable history | 1.1, 1.2, 1.3, 1.4 | complete
2 | root | 1 | World and witness memory | 2.1, 2.2, 2.3, 2.4 | complete
3 | root | 1 | DM session workflow | 3.1, 3.2, 3.3, 3.4 | complete
4 | root | 1 | Live adoption and recovery | 4.1, 4.2, 4.3, 4.4 | complete
1.1 | 1 | 2 | Bind journal | — | complete
1.2 | 1 | 2 | Order writes | 1.1 | complete
1.3 | 1 | 2 | Detect damaged history | 1.1 | complete
1.4 | 1 | 2 | Recover a copy | 1.2, 1.3 | complete
2.1 | 2 | 2 | Witness accounts | — | complete
2.2 | 2 | 2 | World state | — | complete
2.3 | 2 | 2 | Narrative continuity | 2.1 | complete
2.4 | 2 | 2 | Audience boundaries | 2.1, 2.2 | complete
3.1 | 3 | 2 | Capture exchanges | 1, 2 | complete
3.2 | 3 | 2 | Reconstruct the scene | 3.1 | complete
3.3 | 3 | 2 | Publish safe views | 3.1 | complete
3.4 | 3 | 2 | Operate from chat | 3.2, 3.3 | complete
4.1 | 4 | 2 | Recover opening evidence | — | complete
4.2 | 4 | 2 | Adopt the paused pilot | 3, 4.1 | complete
4.3 | 4 | 2 | Guide the next DM | 3 | complete
4.4 | 4 | 2 | Cold recovery drill | 4.2, 4.3 | complete

## SMART leaf records

ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution
---|---|---|---|---|---|---
1.1 | Create a private SQLite store pinned to a run and starting sequence. Deliver in store.py. | Reopen new and existing files, require the same records and reject a different binding. Evidence in test_store. | Storage uses local Python, the contract and existing inputs. | Protect each playthrough from accidental imports. | At start, allow 4 active min. | Initialize, reopen, compare binding and permissions. See index and evidence below.
1.2 | Insert each request atomically with a sequence, game tick and original payload. Deliver in store.py. | Retry, change payload and race two writers. Require one insert per request and rejection of stale or conflicting writes. Evidence in test_store. | Storage uses local Python, the contract and verified 1.1. | An interruption must not duplicate an action. | After 1.1, allow 4 active min. | Serialize writers, compare every input and test the race. See index and evidence below.
1.3 | Check the stored head and ordered digest chain before trusting replay. Deliver in store.py. | Change or drop stored data in test copies. Require rejection of broken chains and backward time. Evidence in test_store. | Storage uses local Python, the contract and verified 1.1. | Keep corrupt records out of the next scene. | After 1.1, allow 4 active min. | Verify from the first event through the head and inject faults. See index and evidence below.
1.4 | Snapshot a complete journal to a separate new path. Deliver in store.py. | Load the copy independently, require an identical prefix and refuse overwrite. Evidence in test_store. | Storage uses local Python, the contract and verified 1.2 1.3. | Give the GM a way back after local damage. | After 1.2 1.3, allow 3 active min. | Copy transactionally, verify and test isolation. See index and evidence below.
2.1 | Index quoted speech, observations and beliefs by witness, source turn and tick. Deliver in recall.py. | Give contradictory accounts to separate actors and require only entitled words, preserved exactly. Evidence in test_recall. | Recall uses local Python, the contract and existing inputs. | An NPC can believe a rumor without learning the truth. | At start, allow 4 active min. | Index each witness and compare histories. See index and evidence below.
2.2 | Apply recursive changes to PC, scene, NPCs, doors, objects, quests and clocks. Deliver in state.py. | Rebuild a long fixture. Require edits to preserve siblings, valid custody and due boundaries without changing the input. Evidence in test_state. | State uses local Python, the contract and existing inputs. | Leaving a room cannot reset its world. | At start, allow 7 active min. | Patch, validate, replay and compare disjoint edits. See index and evidence below.
2.3 | Track updated feelings, promises, corrections and time-sensitive callbacks. Deliver in recall.py. | Bury an early detail under at least 1,000 newer entries and require recall by focus or words. Check supersession only affects informed witnesses. Evidence in test_recall. | Recall uses local Python, the contract and verified 2.1. | Retain the reasons a returning character reacts. | After 2.1, allow 4 active min. | Rank context, check active commitments and inspect prior versions. See index and evidence below.
2.4 | Project safe sheet fields and only witnessed memory text. Deliver in state.py, recall.py. | Inject secret tags and GM-only fields. Require their absence in serialized player and absent-witness output. Evidence in test_state, test_recall. | State and recall uses local Python, the contract and verified 2.1 2.2. | Prevent hidden results leaking through metadata. | After 2.1 2.2, allow 3 active min. | Whitelist visible fields and test multiple audiences. See index and evidence below.
3.1 | Store exact input and final narrative beside structured effects, tagged memories and player or GM rolls. Deliver in session.py. | Replay multiline Unicode, retry a roll, reject mutation and compare the complete strings and values. Evidence in test_session. | Lead uses local Python, the contract and verified 1 2. | Short summaries lose fine details. | After 1 2, allow 6 active min. | Validate before append, keep a receipt and reconstruct a turn. See index and evidence below.
3.2 | Select pending decision, attendees, local facts, past dialogue, ongoing relationships and obligations. Deliver in session.py. | Restart without prior messages. Require old relevant facts, open promises and local state in the brief, with exact lookup beyond the brief. Evidence in test_session. | Lead uses local Python, the contract and verified 3.1. | Make recall routine after compaction. | After 3.1, allow 4 active min. | Assemble focused views and test them against a longer log. See index and evidence below.
3.3 | Derive player journal, single-actor recall and search from committed events. Deliver in session.py. | Compare a GM secret and two witness sets. Require no hidden data in either player export or unauthorized results. Evidence in test_session. | Lead uses local Python, the contract and verified 3.1. | Keep the permanent public record separate from private material. | After 3.1, allow 4 active min. | Render a player sheet and journal and check serialized views. See index and evidence below.
3.4 | Provide commands to roll once, commit, resume, search, inspect, verify and back up. Deliver in __main__.py. | Use fresh command processes and require correct status, conflict rejection, and unchanged head after reads. Evidence in test_session. | Lead uses local Python, the contract and verified 3.2 3.3. | Future DMs can continue from the files. | After 3.2 3.3, allow 5 active min. | Wire the CLI, run sample turns in disposable copies and test the returned receipts. See index and evidence below.
4.1 | Locate the original public exchange and immutable pilot event and identify their correspondence. Deliver in Private source event and exchange. | Match the play request and scene to one final answer. Require exact words missing from the older summary. Evidence in opening comparison. | Lead uses local Python, the contract and existing inputs. | Restore the first real continuity gap. | At start, allow 2 active min. | Inspect this thread’s user and final items, retain only the opening pair and check sequence. See index and evidence below.
4.2 | Import the paired evidence once and activate the new store for this run. Deliver in Private run, checkpoint and adapter. | Compare original event and reading fingerprints, opening transcript, time and next move. Require unchanged originals and no extra action. Evidence in live checks. | Lead uses local Python, the contract and verified 3 4.1. | Keep the existing campaign intact. | After 3 4.1, allow 4 active min. | Migrate, re-open, re-run original verifiers and inspect the journal. See index and evidence below.
4.3 | Write project start instructions and a compact recording and recovery reference. Deliver in AGENTS.md, README.md, private GM.md. | Follow the documented commands with no assumptions from chat. Require a working read, write recipe and recovery path. Evidence in handoff check. | Lead uses local Python, the contract and verified 3. | Prevent a future DM from unknowingly continuing on a stale save. | After 3, allow 4 active min. | Connect the start rule, write the examples and exercise them. See index and evidence below.
4.4 | Test an independent reader and a long synthetic session with lost working context. Deliver in test_session.py and this record. | Require retrieval of the actual distinctive dialogue and pending action, isolation of secret material and equivalence of restored state. Evidence in cold drill. | Lead uses local Python, the contract and verified 4.2 4.3. | Prove recovery with more than a summary. | After 4.2 4.3, allow 5 active min. | Run a clean process, use a fresh reader and compare with the pinned exchange and a simulated long campaign. See index and evidence below.

## Integration contracts

ID | Executor | Combined output | Verification | Integration window
---|---|---|---|---
1 | Storage engineer | Prove a committed event survives retry, corruption checks and a restored copy. store.py. | Run the storage suite and open a committed copy independently. Require matching ordered events and rejection of stale or corrupt input. | After children, 2–4 active min.
2 | State and recall engineers | Derive current state, independent witness histories and useful callbacks from the same turns. state.py, recall.py. | Apply ordered patches and audience updates. Check custody, clocks, conflicting beliefs, surviving commitments, and output isolation together. | After children, 3–5 active min.
3 | Lead | Turn an accepted exchange into a reloadable scene and safe journal. session.py, __main__.py. | Exercise the CLI in an isolated campaign. Compare exact dialogue, receipts, state and separate views across restarts. | After children, 4–7 active min.
4 | Lead | Connect the private pilot without progressing its story or changing its sealed choices. Private play folder, README.md. | Compare original files before and after, restart, verify the snapshot and run an isolated recovery drill. | After children, 3–6 active min.
root | Lead | Use existing preparation and exact scene evidence after context loss. This package and the private play folder. | Run all four branch checks, a fresh-process reconstruction, the original campaign checks and a no-history handoff. Require the next decision unchanged and no new disclosures. | After children, 3–6 active min.

## Evidence, decisions and continuation

**Complete for this chat pilot.** All 16 leaves and five integrations passed. The 4×2 shape stayed fixed. The lead checked results in dependency order. The storage, state and recall developers ran their own module tests. The final suite passed 48 tests using `python3 -B -W error -m unittest discover -s campaign/memory -t .` from the project root. Run the same suite for repeatable evidence. No real game data is used by the tests.

| Tasks | Observed evidence |
| --- | --- |
| 1.1–1.4 and 1 | [13 storage tests](test_store.py) passed. A second process could read the snapshot. Changed bindings, missing tail events, damaged bytes and simultaneous stale submissions were rejected. A forced failure between insert and head update rolled back. The long append case replayed 2,048 events. |
| 2.1 and 2.3 | [13 recall tests](test_recall.py) passed, including contradictory accounts, different correction audiences, preserved dialogue order and a callback surrounded by 3,000 unrelated records. |
| 2.2, 2.4 and 2 | [Eight state tests](test_state.py) checked 1,000 updates, item custody, room and relationship state, game-time boundaries and actor knowledge from the same log. [Six rendering tests](test_render.py) checked unknown fields, private content, inaccessible promises and unsafe markup. |
| 3.1–3.4 and 3 | [Eight workflow tests](test_session.py) passed. A new interpreter recovered exact multiline text and a prior die result. Interrupted publication rebuilt the journal and mirror. Changed requests, stale input, damaged setup and an older save conflicting with the mirror failed closed. A missing database was recovered in an isolated copy. |
| 4.1–4.2 | The active thread supplied the one original user and final message pair. The exact input, full reply and old handout are stored privately. The handout supplied four additional public fields omitted in the legacy JSON. Two imports yielded one opening. Live comparison with the source pair matched both strings. All original player and scene values matched. Fingerprints of the setup, active selector, reading, legacy event and campaign package remained unchanged. |
| 4.3 | The [project entry point](../../AGENTS.md), [operating guide](README.md), campaign checkpoint and private GM instructions now point to the current journal. The former run.py reads the journal and refuses legacy writes. The player journal is a projection and gets rebuilt from authoritative events. |
| 4.4 and 4 | The synthetic run used 1,500 distracting turns and 180 days of game time. On returning to the original location the briefing recovered the earlier change, outstanding obligation, elapsed deadline and matching callback. A separate AI reader given no prior chat independently recovered the actual dialogue, position, character, decision and zero pending rolls. A search for an untagged sound returned the source narration. An absent observer received nothing. |
| Root | Both original private verifiers passed, including three rehearsals and 199 steps. The active journal, verified recovery copy and named opening snapshot match. The clock remains at game tick zero, sequence 2 after setup. No player action, revealed fortune or new die roll. |

### Corrections during integration

The first player view presented the latest lines first. Switching the journal to chronological order exposed a capitalization regression in a Markdown test. Preserving the original spelling fixed that regression. A fresh reader then found that separate NPC queries still inverted same-turn dialogue. The ranking now preserves the order of selected quotes within a turn. A new regression test and the fresh reader confirmed the player, two NPCs and GM received the correct ordering while excluding a hidden aside. The entire suite was rerun after the repairs.

### Resume and limits

Continue with [the operating guide](README.md) at the saved decision when the player resumes. There is no remaining planned work in this tree. There is no automatic background collection of user messages. The DM must commit each exchange and mark witnesses. An earlier summary cannot supply wording that was never captured. The program reconstructs recorded state and provides retrieval. It does not guarantee an AI will always consult it, catch every relevant detail or make identical judgments. The recovery files are local, so simultaneous loss of the drive and its copies remains outside this test. No live campaign progress or device release was requested or performed.
