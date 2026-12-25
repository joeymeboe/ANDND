# Universal handoff for unfinished ANDND work

[Backlog](../../ROADMAP.md#backlog) · [Production plans](README.md) · [Project log](../../PROJECT_LOG.md) · [Schedule](#execution-schedule) · [Continuation](#decisions-and-continuation)

**Brain Tree XX · 4 × 2 · Revision 2 · December 15, 2026 · Implemented and verified offline**

An agent should be able to stop halfway through an item. The next authorized agent should see what changed, which checks still count and the first unfinished action, even in a fresh chat. Two agents arriving together must never both own the same work or publish competing edits.

Four branches answer four practical questions. What can I pick up? Who may write it? What exactly did the last writer leave? How do we recover and finish once? Two levels give 16 SMART tasks and five integration checks including the root. All 21 records are expanded. This is the authoritative plan for the handoff tool. See the [operator guide](../../tools/handoffs/README.md), [local CLI](../../tools/handoff.py) and [verified cases](../../evidence/production/universal-handoff/v1/receipt.md).

## How it works

In this guide, `handoff` stands for `python3 -B tools/handoff.py --agent NAME`. Use a stable operation ID on every mutation. The operator guide gives the required arguments.

1. **Pick up.** At startup or after compaction the agent reads the current instructions and runs `handoff next`. It can inspect any eligible item. `handoff claim-next` rechecks eligibility and gives one agent a private working copy and an explicit next action. Anyone who loses the claim immediately tries another independent task.
2. **Save.** After a meaningful edit, decision or necessary check, `handoff checkpoint` records the changed bytes, current inputs, partial work, evidence and remaining steps. The agent keeps ownership. A chat summary is optional.
3. **Pass it on.** `handoff pause --offer` saves and releases the checkpoint. A recipient can accept through `claim-next` without finding the old conversation. A user instruction to stop the project or item instead creates a hold. Other agents cannot work around that hold.
4. **Resume.** The new agent verifies the saved files and inputs. It reuses valid checks, completes the first unfinished step and returns evidence for review. If the original agent wakes up later, its old claim cannot publish or release anything.

**Example for the acceptance test.** Use a disposable copy of [backlog item 35](../../ROADMAP.md#spell-and-ability-effects-on-the-3d-map). Agent A saves an unfinished projection adapter and a passing check for the first camera angle. It identifies the second angle as the next step. B and C ask for that work simultaneously. Only B receives it. B recovers the adapter byte for byte, skips the first check while its inputs match, checks the second angle, and submits one result. C sees a different eligible item. A late write from A fails. If the projection input changes, B rechecks only the affected evidence. No actual gameplay feature is part of this project.

## Scope and decisions

- **Authority.** [Project instructions](../../AGENTS.md) and the user's current authorization govern access and pauses. The roadmap owns priority and backlog numbers. Each Brain Tree owns its dependencies, evidence and acceptance. The ledger owns current claims, checkpoints and history. The designated reviewers and integration owner keep their existing powers. An agent may take a permitted writing task without inheriting permission to approve a gate, publish a release, access credentials or contact another person.
- **One local workspace.** The implementation uses a small Python CLI, one transactional SQLite ledger under the ignored `private/work-handoffs/` directory and isolated staging folders per attempt. Use only approved project inputs. No dependency on Git history, a provider, a resident process, chat memory or a particular model. Validate local storage and locking in 2.1. Disconnected clones and uncoordinated direct edits are outside the guarantee. A changed shared file must stop publication before it can be overwritten.
- **Boundaries.** Do not renumber or reprioritize the backlog, reopen a user pause, replace the 32 plans, add an app screen or put process metadata into player saves. This desktop tool leaves game assignments, scheduling, agent launch, live calls, real saves, delivery and user testing outside its scope. Checks use disposable directories, public examples and local fakes only. Existing API and minimal testing restrictions carry across every transfer.
- **Compatibility.** Reuse the [production validator](../../tests/production-trees.py), [specialist schedules](death-house/README.md#assignments), [handoff rules](death-house/README.md#handoffs), [spell transfer agreement](spells-redistribution.md#how-to-resume-without-duplicate-work) and [prior receipts](spells-rolling.csv). Those are reference inputs. The new tool must preserve the existing two acknowledgments where required. Adopt an explicit opt-in for transferring started work, which the older spell agreement excludes. Keep incompatible scopes read-only until their owner adopts the change.

## Implemented interface

| Record | Minimum durable fields |
| --- | --- |
| Work unit | Stable plan key, node and named unit, optional linked backlog IDs, source revision and digest, parent, dependencies, acceptance condition, responsible reviewer, allowed roles and reserved write paths |
| Claim | Work key, unique run ID, agent identity, increasing generation, expected checkpoint, declared paths and shared resources, last renewal and expiry, operation ID. Keep private capabilities out of public notes |
| Checkpoint | Immutable sequence and parent, base and staged file digests with recoverable bytes, adds and deletions, accepted and unfinished steps, decisions with reasons, relevant restrictions, next concrete action, blocker and exact release condition |
| Evidence | Check name and version, command or procedure, input and dependency digests, environment and scope, expected and observed result, evidence location, outstanding coverage, consumer and verdict |
| History | Request ID and payload digest, previous and new generation, event, actor, checkpoint, result, time and recovery disposition. Show timestamps in America/Denver. Use sequence numbers for ordering |

**State rules.** Keep schedule states unchanged. A claim is separate from completion. An eligible unit may be unclaimed, owned, offered for transfer, under recovery or awaiting its reviewer. A verified partial checkpoint still belongs to an open task. A blocker affects only the named portion. A project, branch or item hold overrides every descendant claim. A stale writer cannot bypass the hold by renewing. Only an authorized resume lifts it. A timeout permits inspection, never an automatic overwrite.

**Roles.** A tool developer implements the local commands. Plan owners confirm scope and mappings. A reviewer exercises the handoff from a blank context. The integration owner coordinates cutover. These roles do not assign work to any existing chat. “Any agent” means any authorized agent with the required access on this shared workspace. The tool should select work automatically when such an agent starts or asks for more work. It does not wake an idle agent.

## Execution schedule

**Uncorrected estimates.** Provisional active effort is **35–76 hours**, including **5–13 hours** for integration. Work through the first exclusive claim demonstration at W10 accounts for **16–34 hours**. These are low-confidence engineering allowances for one implementer including focused verification. No budget or deadline was supplied. Calendar duration and external waits are unknown. Track active time, elapsed time and time awaiting access or decisions separately. Reassess estimates at W5 and W10 using observed effort.

Each W is a proposed completion window in one viable serial order. The Needs column lists blocking prerequisites, separate from the tree hierarchy and existing references. With independent writers and disjoint files, start 1.1 and 1.2 together, begin 2.1 after those two, prepare 3.1 after import and storage, and exercise 4.1 while work on transfers continues. Serialize shared publication. Keep results and blockers in the last column, linked to the redacted [verification record](../../evidence/production/universal-handoff/v1/receipt.md).

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Give each work unit a stable identity | — | W1 | 1–2 | complete | [Checks 1.1](../../evidence/production/universal-handoff/v1/receipt.md#1--discovery) |
| 1.2 | 1 | 2 | Define who can work and what a pause means | — | W2 | 1–2 | complete | [Checks 1.2](../../evidence/production/universal-handoff/v1/receipt.md#1--discovery) |
| 1.3 | 1 | 2 | Import existing progress without resetting it | 1.1 | W3 | 2–4 | complete | [Checks 1.3](../../evidence/production/universal-handoff/v1/receipt.md#1--discovery) |
| 1.4 | 1 | 2 | Select the next eligible unit | 1.2 1.3 | W4 | 1–3 | complete | [Checks 1.4](../../evidence/production/universal-handoff/v1/receipt.md#1--discovery) |
| 1 | root | 1 | Find the right unfinished work | 1.1 1.2 1.3 1.4 | W5 | 1–2 | complete | [Checks 1](../../evidence/production/universal-handoff/v1/receipt.md#1--discovery) |
| 2.1 | 2 | 2 | Create a durable local ledger | 1.1 1.2 | W6 | 2–4 | complete | [Checks 2.1](../../evidence/production/universal-handoff/v1/receipt.md#2--ownership) |
| 2.2 | 2 | 2 | Claim the unit and its edit scope together | 1 2.1 | W7 | 2–4 | complete | [Checks 2.2](../../evidence/production/universal-handoff/v1/receipt.md#2--ownership) |
| 2.3 | 2 | 2 | Isolate edits by claim generation | 2.2 | W8 | 3–6 | complete | [Checks 2.3](../../evidence/production/universal-handoff/v1/receipt.md#2--ownership) |
| 2.4 | 2 | 2 | Prevent repeated operations after a lost reply | 2.2 | W9 | 2–4 | complete | [Checks 2.4](../../evidence/production/universal-handoff/v1/receipt.md#2--ownership) |
| 2 | root | 1 | Guarantee one authorized writer | 2.1 2.2 2.3 2.4 | W10 | 1–3 | complete | [Checks 2](../../evidence/production/universal-handoff/v1/receipt.md#2--ownership) |
| 3.1 | 3 | 2 | Save a complete continuation record | 1.3 2.1 | W11 | 2–4 | complete | [Checks 3.1](../../evidence/production/universal-handoff/v1/receipt.md#3--continuation) |
| 3.2 | 3 | 2 | Pause and release a consistent snapshot | 2 3.1 | W12 | 2–4 | complete | [Checks 3.2](../../evidence/production/universal-handoff/v1/receipt.md#3--continuation) |
| 3.3 | 3 | 2 | Transfer an unfinished unit with receipts | 3.2 | W13 | 1–3 | complete | [Checks 3.3](../../evidence/production/universal-handoff/v1/receipt.md#3--continuation) |
| 3.4 | 3 | 2 | Reconcile the checkpoint before editing | 1.4 3.3 | W14 | 2–4 | complete | [Checks 3.4](../../evidence/production/universal-handoff/v1/receipt.md#3--continuation) |
| 3 | root | 1 | Resume without the original chat | 3.1 3.2 3.3 3.4 | W15 | 1–2 | complete | [Checks 3](../../evidence/production/universal-handoff/v1/receipt.md#3--continuation) |
| 4.1 | 4 | 2 | Recover interrupted writers safely | 2 3.1 | W16 | 2–5 | complete | [Checks 4.1](../../evidence/production/universal-handoff/v1/receipt.md#4--recovery-and-adoption) |
| 4.2 | 4 | 2 | Publish staged changes without overwrites | 3.4 4.1 | W17 | 3–6 | complete | [Checks 4.2](../../evidence/production/universal-handoff/v1/receipt.md#4--recovery-and-adoption) |
| 4.3 | 4 | 2 | Return evidence to the owning schedule | 4.2 | W18 | 2–4 | complete | [Checks 4.3](../../evidence/production/universal-handoff/v1/receipt.md#4--recovery-and-adoption) |
| 4.4 | 4 | 2 | Make pickup the default entry point | 3 4.3 | W19 | 2–4 | complete | [Checks 4.4](../../evidence/production/universal-handoff/v1/receipt.md#4--recovery-and-adoption) |
| 4 | root | 1 | Prove recovery and compatibility | 4.1 4.2 4.3 4.4 | W20 | 1–3 | complete | [Checks 4](../../evidence/production/universal-handoff/v1/receipt.md#4--recovery-and-adoption) |
| root | — | 0 | Resume an interrupted task with one accepted result | 1 2 3 4 | W21 | 1–3 | complete | [Checks root](../../evidence/production/universal-handoff/v1/receipt.md#root--one-accepted-result) |

### 1.1 · Give each work unit a stable identity

- **Specific** — Produce a mapping from roadmap entries, production plans and specialist trees to stable, explicitly named units. Link multiple references to one unit when they describe the same deliverable.
- **Measurable** — Load roadmap 26 (3D dice) and [production 26](26.md) (mobile interface) in one fixture. Reorder the list and rename a title. Require two distinct stable keys, one shared key for a deliberate alias and a refusal for ambiguous reuse. Record the mapping diff.
- **Achievable** — Plan owner using the roadmap, production index and schedule headings. No prerequisites.
- **Relevant** — Stable identity prevents two chats from starting the same feature under different numbers.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours including verification (uncorrected, provisional).
- **Execution** — Inventory source formats, assign persistent keys independent of priority or revision, then test a split and a merge. Retire old keys with explicit successor links.

### 1.2 · Define who can work and what a pause means

- **Specific** — Write the transition and access table for a writer, successor, reviewer and integration owner. Include manual holds, voluntary handoffs and work left by an interrupted agent.
- **Measurable** — Apply the table to a released leaf, paused parent, restricted file and reviewer-only gate. Require only the permitted transfer to succeed. Record each decision and its reason.
- **Achievable** — Plan owner using AGENTS.md, the current developer briefs and existing transfer rules. No prerequisites.
- **Relevant** — An agent can replace the writer while preserving user intent and existing review responsibilities.
- **Time-bound** — W2, at implementation start. Allow 1–2 active hours including verification (uncorrected, provisional).
- **Execution** — Define which units allow any eligible successor, which need named consent and which are exclusive. Deny unknown scope and make a user hold take precedence over queue order.

### 1.3 · Import existing progress without resetting it

- **Specific** — Build a repeatable importer for numbered schedules, named trees, plain backlog entries, producer notes and existing evidence references. Keep old receipts intact.
- **Measurable** — Import the same disposable set twice, including a partly verified task, a completed task, an unplanned entry and a missing artifact. Require identical keys and counts, preserved partial evidence and a specific review flag for the gap. Save the import report.
- **Achievable** — Tool developer using the mapping and existing Markdown and CSV examples. Requires 1.1.
- **Relevant** — Agents need to continue existing work immediately, even when a to-do lacks its own Brain Tree.
- **Time-bound** — W3, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Read without editing source documents, normalize the supported fields and compare revisions. Give a plain entry a planning step if its execution scope is unclear. Surface unsupported rows instead of dropping them.

### 1.4 · Select the next eligible unit

- **Specific** — Implement read-only next-work selection by authorization, dependency readiness, current holds, open edit scopes and roadmap order. Prefer a ready handoff within the same priority and list position.
- **Measurable** — Use fixtures with a blocked high priority, a partially open branch, a cycle and a ready independent task. Require a deterministic eligible choice, explicit reasons for skips and reconsideration after changing a dependency. Capture both lists.
- **Achievable** — Tool developer using the access table, imported units and existing validator classifications. Requires 1.2, 1.3.
- **Relevant** — An agent can find useful work without relying on a previous chat to explain which part is still open.
- **Time-bound** — W4, after prerequisites clear. Allow 1–3 active hours including verification (uncorrected, provisional).
- **Execution** — Propagate parent holds, isolate blocked substeps, reject cycles and missing references, then order by explicit assignment or authorized backlog order. Break remaining ties by stable key.

## 1 · Find the right unfinished work

**Integration** — Tool developer and plan owner · W5 · 1–2 active hours (uncorrected, provisional). Requires 1.1, 1.2, 1.3, 1.4. Join the identity registry, permissions, imported progress and selection rules in one read-only queue. Compare the report with its actual source rows and referenced artifacts.

**Acceptance** — Pass when every open source item has an eligible unit or an explicit reason for exclusion, overlapping references resolve once and no completed or paused item is offered. Save a reconciled list and discrepancy report.

### 2.1 · Create a durable local ledger

- **Specific** — Implement the private versioned ledger with transactional claim history, unique operation keys, checkpoint references and a workspace identifier. Establish reliable local storage before editing real work.
- **Measurable** — Interrupt a disposable transaction, reopen with a second process and attempt to open an unsupported schema or mismatched workspace. Require the last complete state, no partial rows and safe refusal of an incompatible store. Record integrity results.
- **Achievable** — Tool developer using Python’s standard SQLite support and two local processes. Confirm the intended filesystem supports locking at setup. Requires 1.1, 1.2.
- **Relevant** — Claims and checkpoints must survive independent chats and process restarts.
- **Time-bound** — W6, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Test locking on disposable data, create constraints and migrations, and document a verified backup and restore path. If storage cannot guarantee one writer, disable mutation and report that scope.

### 2.2 · Claim the unit and its edit scope together

- **Specific** — Implement claim-next and explicit claim as one transaction covering eligibility, work key, writer generation, path set and shared resource reservations.
- **Measurable** — Synchronize four claim attempts. Exactly one may win the same unit. Two different units with a shared file, directory alias or shared output must conflict. Disjoint scopes must both proceed. Save winners and refusal reasons.
- **Achievable** — Tool developer using the queue, ledger and a local process barrier. Requires 1, 2.1.
- **Relevant** — Checking availability and reserving it together closes the gap where two agents could start the same work.
- **Time-bound** — W7, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Normalize project-relative paths, resolve aliases, reject escape paths, and reserve whole directories or shared resources when needed. Recheck source revision, dependencies and overlapping parent scopes inside the transaction. Roll back the entire reservation on conflict.

### 2.3 · Isolate edits by claim generation

- **Specific** — Give each claim a separate working directory containing the approved inputs and writable outputs. Bind each managed mutation to the current generation, owner and expected prior checkpoint.
- **Measurable** — Let A retain an old working copy after B acquires a newer generation. Attempt an edit, renewal, save and release with A’s credentials. Require no change to B’s state or shared files. Record refusals and file hashes.
- **Achievable** — Tool developer using isolated directories, file manifests and ledger transactions. Requires 2.2.
- **Relevant** — A delayed agent can continue typing in an obsolete copy without corrupting its successor’s work.
- **Time-bound** — W8, after prerequisites clear. Allow 3–6 active hours including verification (uncorrected, provisional).
- **Execution** — Capture original bytes and digests, stage edits outside the live tree and require a fresh check for any scope expansion. Reject symlink escapes and unreserved writes. Never hand a stale process the new writer’s workspace.

### 2.4 · Prevent repeated operations after a lost reply

- **Specific** — Introduce durable operation receipts for claims, checkpoints, checks and publication. Separate the identity of an intended operation from the identity of the current writer.
- **Measurable** — Drop the reply after a simulated successful write and retry the same request. Require one mutation and the original receipt. Reject the same ID with different inputs. A fake external call with unknown outcome must remain unresolved. Save invocation counts.
- **Achievable** — Tool developer using the claim transaction and a local side-effect counter. Requires 2.2.
- **Relevant** — Restarting after a missing reply must not duplicate completed edits, expensive checks or deliveries.
- **Time-bound** — W9, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Record intent before dispatch and persist the result before acknowledgment. Verify expected outputs before reusing a receipt. Query available status for uncertain effects and block only that effect when the outcome cannot be established.

## 2 · Guarantee one authorized writer

**Integration** — Tool developer with a second local worker process · W10 · 1–3 active hours (uncorrected, provisional). Requires 2.1, 2.2, 2.3, 2.4. Connect selection to the ledger, staged workspaces and operation history. Race two disposable workers on the same eligible unit and then on independent units.

**Acceptance** — Pass when exactly one writer acquires each conflicting scope, independent writers can coexist, and retrying the winning request returns its original result. Save the transaction sequence and staged file digests.

### 3.1 · Save a complete continuation record

- **Specific** — Implement immutable checkpoints with a parent pointer, recoverable staged changes, structured next step, decisions, constraints, evidence and remaining blockers. Generate a short human-readable resume brief.
- **Measurable** — Save an addition, partial edit and deletion in a disposable unit. Restore to an empty directory and compare the complete file set and digests. Require the next action, failed check and exact blocker to survive. Save a redacted example and comparison.
- **Achievable** — Tool developer using the importer, manifest schema and local ledger. Requires 1.3, 2.1.
- **Relevant** — An agent needs the actual unfinished work and its reasoning even after many chat compactions.
- **Time-bound** — W11, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Write changed content to immutable storage, verify digests and commit the manifest pointer last. Keep private material access-controlled and out of public summaries. Include only approved references to sensitive sources.

### 3.2 · Pause and release a consistent snapshot

- **Specific** — Implement save-and-continue, save-and-offer, blocked substep and user hold. Preserve work automatically at managed edit boundaries and before switching tasks, yielding or stopping.
- **Measurable** — Interrupt a pause before and after the ledger commit. Require either the old claim plus a recoverable draft or a complete offered checkpoint. A user hold must suppress pickup. Record the four state transitions and the failed-save recovery.
- **Achievable** — Tool developer using the claim controls and immutable checkpoint writer. Requires 2, 3.1.
- **Relevant** — An agent should be able to leave mid-item without advertising a snapshot another agent cannot load.
- **Time-bound** — W12, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Flush staged edits and update the next step. Verify the saved snapshot before releasing the claim and its reservations in the same transaction. On failure retain ownership or quarantine the attempt. Never discard the last valid checkpoint.

### 3.3 · Transfer an unfinished unit with receipts

- **Specific** — Implement acceptance of offered work by a qualified successor. Preserve the original author, producing revision, new writer, receipt and next reviewer as separate fields.
- **Measurable** — Offer one started unit to two recipients. Require a single accepted successor and matching producer and consumer references. Deny a stale generation, wrong revision, missing required acknowledgment or revoked offer. Save both sides of the exchange.
- **Achievable** — Tool developer and plan owner using the existing Death House receipts and spell transfer agreement. Requires 3.2.
- **Relevant** — This closes the gap in the earlier transfer process that allowed only untouched work to change hands.
- **Time-bound** — W13, after prerequisites clear. Allow 1–3 active hours including verification (uncorrected, provisional).
- **Execution** — Record the outgoing offer against its exact checkpoint. At claim time create the incoming acknowledgment and reserve the scope atomically. Preserve stricter legacy policies until migration. On disagreement leave the offer available for reconciliation only.

### 3.4 · Reconcile the checkpoint before editing

- **Specific** — Build the resume reader that compares the checkpoint with current files, requirements, upstream receipts and environment. Return the exact next action and a minimal list of stale evidence.
- **Measurable** — Resume once with unchanged inputs and once after changing only one prerequisite. Require zero repeated valid checks, exactly the affected check and dependent integration reopened, and no overwrite of a divergent file. Save a dependency diff and check counters.
- **Achievable** — Reviewer using the accepted checkpoint, input manifest and eligibility rules. Requires 1.4, 3.3.
- **Relevant** — The successor can trust prior results without carrying obsolete assumptions forward.
- **Time-bound** — W14, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Rebuild the working copy, validate digests, apply newer user constraints and explain any discrepancy. Keep independent work available. Route conflicting edits for a reviewed merge and keep unverified completion claims open.

## 3 · Resume without the original chat

**Integration** — Reviewer with two disposable agent identities · W15 · 1–2 active hours (uncorrected, provisional). Requires 3.1, 3.2, 3.3, 3.4. Start a partly implemented example under A, discard its chat context, then let B pick up the offered checkpoint using only the workspace. Include one completed check and one unfinished change.

**Acceptance** — Pass when B sees the correct next action, restores the exact partial edits, reuses the matching check and finishes the missing step without asking A or Joey for a recap. Capture both receipts, artifact hashes and check invocation counts.

### 4.1 · Recover interrupted writers safely

- **Specific** — Implement recovery for a vanished agent, failed write or interrupted transfer. Preserve the latest complete checkpoint and separately inventory uncheckpointed staged changes.
- **Measurable** — Simulate a slow writer, a killed writer, an expired claim with a late renewal and a damaged newest snapshot. Require no takeover on silence alone, no simultaneous writers, recovery of valid earlier bytes and a flagged diff for unverifiable work. Save the recovery decisions.
- **Achievable** — Tool developer using simulated time, two local processes and staged snapshots. Establish renewal and expiry defaults from observed local interruptions. Requires 2, 3.1.
- **Relevant** — The queue needs a way to resume after a crash without giving two writers authority or losing recent edits.
- **Time-bound** — W16, after prerequisites clear. Allow 2–5 active hours including verification (uncorrected, provisional).
- **Execution** — Use a short-lived renewal record while working. On expiry inspect ownership, outstanding operations and locks. Recover automatically only when the prior writer is stopped or isolated and its generation is revoked atomically. Preserve the abandoned draft for comparison. Quarantine an unfenced writer or ambiguous operation, then select unrelated work.

### 4.2 · Publish staged changes without overwrites

- **Specific** — Build the guarded publication path for approved, staged local edits. Provide a patch to the assigned owner for files the current writer cannot publish.
- **Measurable** — Change an output independently, interrupt between two file replacements and retry an old publication after transfer. Require no lost edits, no second application, and either completed publication or explicit recoverable conflict before dependent work can start. Capture before and after digests and the recovery log.
- **Achievable** — Integration owner using the recovery path, verified staging manifest and local file operations. Requires 3.4, 4.1.
- **Relevant** — Exclusive claims must protect the actual workspace as well as the ledger.
- **Time-bound** — W17, after prerequisites clear. Allow 3–6 active hours including verification (uncorrected, provisional).
- **Execution** — Under one publication lock, verify current generation, base digests and permissions. Journal each intended replacement and its original bytes before writing. Use atomic replacement per file, verify the complete set and record one receipt. Keep reservations during recovery. Never assume a multi-file operation is atomic or overwrite an unexpected version.

### 4.3 · Return evidence to the owning schedule

- **Specific** — Connect submitted evidence to the designated reviewer and existing schedule. Keep writer completion, acceptance, dependent integration and delivery distinct.
- **Measurable** — Submit a partial result, reject one subcase, then accept its correction. Require no parent closure before all prerequisite receipts and its own integration check pass. Repeating acceptance must leave one verdict. Record the schedule diff and resulting queue.
- **Achievable** — Plan owner using the publication receipt, original schedule format and its existing validator. Requires 4.2.
- **Relevant** — The next agent can distinguish accepted work from a working draft or an unverified claim.
- **Time-bound** — W18, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Prepare a minimal update for the schedule owner. Validate evidence for the exact revision, record accepted or returned with the smallest failing case, refresh dependents and archive history. Preserve accepted siblings and exclude completed items from next-work lists.

### 4.4 · Make pickup the default entry point

- **Specific** — Prepare the agent startup and shutdown instructions, a short command reference, migration checklist and rollback procedure. Expose one entry point for new chats and returning agents.
- **Measurable** — Give a fresh worker only the proposed startup instructions and a disposable workspace. Require it to claim the correct item, checkpoint it, switch after a partial block, respect a global pause and recover after restarting. Save the redacted transcript and rollback hashes.
- **Achievable** — Integration owner using the verified handoff cycle, existing project instructions and schedule review path. Requires 3, 4.3.
- **Relevant** — The mechanism must be discoverable by every agent without a custom prompt or an active coordinator.
- **Time-bound** — W19, after prerequisites clear. Allow 2–4 active hours including verification (uncorrected, provisional).
- **Execution** — Pilot in read-only mode. Inventory existing writers and import their acknowledgments. Adopt one scope at a time with its owner. Add the startup pointer to the project instructions only at authorized activation. For rollback stop new claims, settle or quarantine active writers, export outstanding checkpoints and return to the previous handoff procedure.

## 4 · Prove recovery and compatibility

**Integration** — Integration owner and reviewer · W20 · 1–3 active hours (uncorrected, provisional). Requires 4.1, 4.2, 4.3, 4.4. Run the recovery, publication, review and startup procedures together in a disposable workspace. Use one numbered tree, one specialist tree and a plain backlog item.

**Acceptance** — Pass when each format can be paused and resumed safely, the ledger can be rebuilt or restored without reviving stale claims, the original validators still read the schedules and the fallback leaves existing work intact. Record the rehearsal and rollback comparison.

## root · Resume an interrupted task with one accepted result

**Integration** — Integration owner with independent reviewer · W21 · 1–3 active hours (uncorrected, provisional). Requires 1, 2, 3, 4. Use the item 35 example from this plan in a clean workspace. Start A, offer its mid-task checkpoint, have B and C race, then inject a late A update, a lost reply and a restart before acceptance. Repeat only the recovery branch for a crash without an offer. Compare with a single-writer reference.

**Acceptance** — Pass when the final artifacts match the reference, exactly one writer per overlapping scope can publish, the valid first check runs once, B completes the remaining work, no pause or review gate is bypassed and no external action is sent. Save the timeline, effect counters, matching hashes, receipts and explicit holds. Keep rollout open for any scope that cannot enforce the contract.

## Decisions and continuation

- **Revision 2.** Local CLI, isolated staging, SQLite schema 1, import adapters, guarded publication, review and backup are installed. The root rehearsal and recovery cases passed in disposable workspaces. The project ledger imports public schedules read-only until each owner authorizes its scope. Use the [startup and recovery guide](../../tools/handoffs/README.md).

- **Revision 1.** The former spell queue transfers untouched groups by mutual acknowledgment. Revision 1 proposed transfer of started work only after an explicit offer or safe recovery. The new writer gets the staging scope. Review authority stays with its owner.
- **Next use.** At an authorized assignment, read the source and handoff notes, confirm the current writer and scope, and use the existing key. Keep the prior procedure where isolation or review authority is unresolved.
- **Progress record.** These 21 rows record implementation of this tool. Current claims and checkpoints live under the ignored local ledger. The source schedules retain their separate acceptance records. On revision preserve stable IDs, identify replacements explicitly, and reopen only affected checks and dependents.
- **Limits.** A clean checkpoint preserves all recorded progress. After an abrupt crash, separate unrecorded edits may require inspection. The design cannot recover thinking that was never written down or exclude unrelated tools that ignore coordination. Keep delegated edits isolated and refuse conflicting publication. If no authorized agent is running the record waits on disk.
- **Plan verification.** The existing validator checks the 4 × 2 shape, SMART fields, integration prerequisites, order and estimates. It does not execute the workflow. Run from the project root.

```sh
python3 -B - <<'PY'
from pathlib import Path
from runpy import run_path
p = Path('design/production/universal-handoff.md')
checks = run_path('tests/production-trees.py')
doc = p.read_text(encoding='utf-8')
validate, links = checks['validate'], checks['links']
print(validate(doc, branches=4))
links(p, doc)
PY
```
