# 42 · Stage 1 · Recover the pending phone saves

**[Scope for #74](universal-effects.md#supported-campaigns).** Leave pre-baseline messages and receipts untouched. Exercise recovery only on disposable current histories with lost acknowledgements, partial transfers and duplicate or conflicting commands. Earlier results retain their original scope. This instruction governs conflicting historical steps for #74 only.

[Open item #42](../../TODO.md) · [Original offline plan](death-house-offline.md) · [Stage 2 · Snapshot sync](snapshot-sync.md) · [0.144 evidence](../../evidence/production/recovery144/receipt.md)

**0.146 installed · both campaigns recovered · Revision 1 · A · sync-recovery**  
Protect the phone’s latest progress and the desktop’s last usable copy, explain the stalled queue and confirm the same campaign can be restored independently. The reported 660 pending changes are a starting observation. Capture the real count per campaign when the phone is available. It may have changed, and a missing receipt can leave work pending after the desktop committed it.

## What must survive

- **Phone** · Preserve the original IndexedDB envelope, primary, mirror, previous record, any `before-144` pin, local and base checkpoints, confirmed prefix, pending entries, partial transfer, duplicate tracking, conflicts, settings and outstanding reports. Preserve exact bytes where available and key/type identity otherwise. An earlier pin alone cannot establish the latest progress.
- **Independent copies** · Rescue must work even when the normal sender, replay or acknowledgement fails. Use an independent private transfer path on the existing enrolled link, with a verified off-device destination. Bypass the normal queue and game reader so a malformed record can still be rescued. Keep raw saves inside the worker and authorized private storage. Protect transport with existing enrollment and authenticated framing. No raw saves in the UI, logs or fixtures. If the link is down, pin locally and defer promotion until the separate copy is verified.
- **Desktop** · Capture a consistent set of `sessions.sqlite3`, `rule-preferences.sqlite3`, `offline-v2.sqlite3` and matching reader information. Use detached copies for diagnosis and correction. Keep both originals until the restored candidate passes and the new generation is read back. Never reset the app, discard a queue, force a stale desktop onto the phone or invent a missing decision.
- **Equality checklist** · Match campaign and compatible reader/rules scope, initial rules and seed, ordered decisions and their outcomes, revision, state head, party, location, inventory, combat or pending choice, effects, preferences and the next legal actions. Compare bytes for unchanged representations and canonical semantics across a documented conversion. Reconcile receipt coverage separately, including reports. Preserve every later local edit.
- **Recovery verdict** · A lost receipt needs a verified acknowledgement. A failed transfer needs resumption. A rules disagreement needs the matching reader and a verified repair. A genuine fork needs both branches kept separately for resolution. Only verified equivalence permits promotion. A connected status, an empty counter or a successful synthetic run cannot establish recovery.

## Inputs and unknowns

Use the [worker journal](../../campaign/offline/worker.js), [phone queue](../../campaign/offline/sync/phone.cjs), [desktop ledger](../../campaign/offline/sync/desktop.cjs), [reader checks](../../campaign/offline/sync/engine.cjs), [scheduler](../../game/house-offline.js) and [existing backlog fixture](../../tests/offline-sync-backlog.cjs). The 0.144 rehearsal covered 474 synthetic changes. Reuse its evidence for unchanged behavior. The first unconfirmed operation, cause and availability of the exact historical reader remain **provisional** until A4.2 and A4.3. If the original reader is unavailable, preserve the backup and require a verified adapter before proceeding.

## Shared rollout order

This is the authoritative execution order for both plans. Stage 1 owns recovery and Stage 2 owns steady-state backup and the one proposed release. Build the rescue tools first. The phone may need that same release to expose the original records, so actual recovery follows installation. **No live recovery is a prerequisite to shipping the recovery tool.**

1. **S01–S16** · Prepare A1–A3 and the A4.1 rehearsal. A1.1 and A2.1 are the first independent tasks once authorized.
2. **S17–S34** · Prepare B1–B3 and B4.1–B4.3. B1.1 can start after A1.1 with additional capacity. Finish the desktop commit contract before wiring the phone receipt. Use the same long-queue fixture for both stages.
3. **S35–S39** · After installation, capture and reconcile A4.2–A4.4, then review A4 and Aroot. Preserve any unsynced tail. No automatic replacement on an ambiguous result.
4. **S40–S42** · B4.4 and both final joins verify the next normal backup. Apply recovery gates per campaign so a disputed save cannot block healthy ones. The overall project stays open until every affected save has a verdict and all required checks pass.

The rollout targets one Android update. If a newly identified issue requires different phone code after capture, retain the backups, reopen only the failed step and report the additional release need. No silent second publication.

## Work plan

**N = 4, M = 2** · Four branches separate backups, diagnostics, repair and live verification. All 16 tasks and five integrations are expanded. The root is depth zero. Each integer is a branch at depth one. Each dotted task is a child of its integer prefix at depth two. Prefix IDs with A when following dependencies. A dash means no prior work product. References above are available inputs.

**All estimates are uncorrected**, in active minutes including focused checks. S01–S42 are ordered work slots across both plans. Start after authorization, slot availability and all listed dependencies. Aim to finish within the stated range in that slot. The proposed roles can be filled serially by one developer with a separate review pass. This stage budgets 300–635 active minutes including integration. Confidence is low until the first live trace. No deadline was supplied. Device, evidence, reconnect and new-save waits have unknown elapsed duration and are excluded. No elapsed completion forecast.

### 1 · Independent recovery copies

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 1.1 | – | Define a per-campaign rescue manifest from worker records and queue fields. | In a two-save fixture, enumerate all keys including absent pins and a partial transfer. Save a redacted coverage matrix with no unknown omissions. | Storage developer, worker and phone adapters | Establish what must survive. | S01 · 10–20 | Inventory data, label the capture generation and freeze the format. | complete |
| 1.2 | A1.1 | Capture the original phone records before conversion and stream a private copy outside ordinary sync. | Block normal sync, interrupt the rescue upload and restart. Record identical bytes after resume and unchanged original keys on quota failure. | Phone developer, IndexedDB worker and enrolled link | Keep a retrievable source even when the queue fails. | S02 · 30–60 | Read one consistent transaction, seal an immutable copy, transfer in bounded parts and verify the independent destination. | awaiting_verification |
| 1.3 | A1.1 | Back up desktop campaign, preferences and sync ledgers together at a known revision. | Reopen a staged SQLite backup after a concurrent write. Require a consistent generation after any safe retry and record zero live rollback. | Desktop developer, SQLite backups and existing store readers | Preserve the other branch of history. | S03 · 15–30 | Coordinate writers briefly, include committed WAL data, copy all stores and verify the manifest. | complete |
| 1.4 | A1.2 A1.3 | Build a restore check for both isolated backup sets. | Restore in scratch storage, compare every manifest entry and deliberately truncate one part. Record successful intact reads, rejection of damage and zero source writes. | Recovery reviewer, disposable stores and readers | Prove reversibility before repair. | S04 · 15–30 | Reassemble, reopen, compare raw records and report any reader incompatibility separately. | awaiting_verification |

### 2 · Locate the stall

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 2.1 | – | Define stable failure codes from scheduling to durable acknowledgement. | Map a deferred send, link loss, scope mismatch, rejection, lost reply and local write failure to distinct phases. Record a scrubbed reason table. | Sync developer, scheduler and transport boundaries | Distinguish blocked uploads from blocked saves. | S06 · 10–20 | Trace exits, specify retry policy and allowlist fields. | awaiting_verification |
| 2.2 | A1.1 A2.1 | Break the displayed total down by campaign and queue type at capture. | Reconcile two seeded queues with the home total. Require exact agreement or flag a seeded display mismatch. Record differences between queued decisions, confirmed prefix, partial bytes and reports without double counting. | Phone developer, status and menu aggregation | Identify the actual backlog and affected saves. | S07 · 10–20 | Trace the counter to its source, compute categories and preserve discrepancies. | awaiting_verification |
| 2.3 | A2.1 | Correlate phone and desktop phases through the existing link using temporary attempt identifiers. | Inject a dropped request and a dropped reply. Save two distinguishable traces with zero payloads, stable player IDs or exception text. | Transport developer, JS bridge, native bridge and desktop handlers | Locate the last successful boundary. | S08 · 20–40 | Propagate phases through generic errors, cap trace storage and redact fields. | awaiting_verification |
| 2.4 | A2.2 A2.3 | Produce a read-only first-failure report from counters, attempts and receipts. | Simulate no send, a stuck batch and an already committed write. Record the correct boundary or explicit unknown in all three cases. | Recovery reviewer, synthetic traces and receipt ledger | Avoid assuming a bad decision. | S09 · 10–20 | Join the evidence and return a next diagnostic action for each case. | awaiting_verification |

### 3 · Safe repair on copies

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 3.1 | A1 A2 | Find the last common verified checkpoint and first unconfirmed operation in detached copies. | Compare lost-ack, fresh-phone-only and divergent fixtures. Record exact shared prefixes or separate branches with no inferred matches from counts alone. | Recovery developer, journal and sync receipts | Prevent duplicate application and overwrite. | S11 · 20–40 | Check campaign scope, lineage, preferences and operation identities before classifying. | awaiting_verification |
| 3.2 | A3.1 | Create a replay probe for the first mismatch using the original compatible reader. | On a seeded incompatible batch, record the first mismatching index and reason. A transport-only example must identify no bad decision. | Rules developer, archived reader and isolated engine | Separate rule drift from transfer failures. | S12 · 20–45 | Verify reader availability, walk only the unresolved suffix on a copy and stop at the first discrepancy. | awaiting_verification |
| 3.3 | A3.2 | Prepare repair paths for proven receipt loss, transfer failure, reader drift and divergent saves. | Rehearse receipt recovery and a compatibility correction on copies. Record no duplicate effects and no promotion when equivalence or ancestry is unknown. | Sync developer, adapter and existing confirmation code | Recover valid history without dropping difficult entries. | S13 · 25–60 | Reissue matching receipts, resume missing parts or translate a proven legacy representation. Preserve conflicting branches. | awaiting_verification |
| 3.4 | A3.3 | Build an independent equality check for the candidate backup and captured phone generation. | Cold-open each candidate, compare the full checklist below and reject a fixture with equal counts but changed preferences. Record a pass or field-level difference. | Recovery reviewer, second reader instance and manifest | Make acceptance depend on playable state. | S14 · 15–30 | Recompute both states independently, compare canonical fields and bind the verdict to the exact capture. | awaiting_verification |

### 4 · Recover the live backlog

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 4.1 | A3 | Rehearse the recovery workflow against a synthetic long backlog before packaging. | Run one interrupted capture with 660 synthetic entries, a missing acknowledgement and a later local edit. Record a verified prefix, intact tail and unchanged originals. | Release reviewer, existing backlog fixture and isolated stores | Permit one combined build before physical recovery. | S16 · 15–30 | Extend the existing fixture once, save the inputs for B4.2 and check the restore verdict. | complete |
| 4.2 | A4.1 B4.3 | Obtain independent live backups and the diagnostic report for each affected campaign. | When the enrolled phone runs the build, verify readable off-device copies and a matching desktop freeze. Record private counts, phases and capture boundaries per save. | Recovery lead, authorized enrolled device and backup service | Protect the actual backlog before any migration. | S35 · 10–20 + device wait | Use the rescue path first, verify both manifests, retain subsequent edits locally and classify the failure. | complete |
| 4.3 | A4.2 | Repair the demonstrated failure on detached data and rebuild the candidate. | Reproduce the observed failure and rerun only that case. Require an explained cause, no missing operations and a passing A3.4 comparison. Retain a private before/after record. | Recovery lead, original readers and staged repair tools | Resolve the real defect without gambling with the save. | S36 · 20–60 + evidence wait | Use the matching repair path. If a new defect appears, fix its smallest affected component and repeat the comparison before promotion. | blocked |
| 4.4 | A4.3 B3 | Promote only the verified recovery generation and reconcile later edits. | After cold reopen, record exact phone and desktop agreement at a common cut, a matching durable receipt and every later edit still present or confirmed. Reject stale or divergent heads. | Recovery lead, staged desktop commit and phone receipt handler | Return a verified backup to the player. | S37 · 10–25 + reconnect wait | Recheck both heads, commit safely, read back, acknowledge only covered work and follow the tail to a stable cut. | complete |

## Integration and evidence

The proposed integration lead accepts each branch after all four children and their dependencies pass. Save a separate verdict and evidence for each join. A failed check reopens only the affected work and dependent verdicts. The root requires all branches and its own evidence.

| ID | Needs | Deliverable | Integration method | Acceptance and evidence | Window | Status |
|---|---|---|---|---|---|---|
| 1 | A1.1 A1.2 A1.3 A1.4 | Independent recovery copies | Combine phone and desktop manifests with the detached restore procedure. | Require two restorable original sets and an untouched source after interruption. Record a restore checklist. | S05 · 10–15 | awaiting_verification |
| 2 | A2.1 A2.2 A2.3 A2.4 | Locate the stall | Join the counter breakdown to the phase trace and first-failure report. | Require a unique last proven boundary or an explicit missing observation. Save a scrubbed diagnostic matrix. | S10 · 5–10 | awaiting_verification |
| 3 | A3.1 A3.2 A3.3 A3.4 | Safe repair on copies | Feed the common prefix into the appropriate repair and the independent verifier. | Only an equivalent descendant can pass. Record the accepted path and a preserved divergent branch in the rehearsal. | S15 · 10–20 | awaiting_verification |
| 4 | A4.1 A4.2 A4.3 A4.4 | Recover the live backlog | Join the rehearsal, real capture, targeted repair and receipt per affected save. | Reconcile the captured inventory to confirmed operations exactly once. Record remaining newer edits separately and retain rollback data. | S38 · 10–20 | blocked |
| root | A1 A2 A3 A4 | Verified current campaign | Review all four branch records, cold-open the recovered desktop copy and compare the agreed cut with the phone. | Require playable equality, no unresolved captured changes, no erased newer progress and a retrievable original. Hand the verified base to B4.4 for each save. | S39 · 10–20 | blocked |

## Handoff

**0.146 follow-up** · [Shared verification and continuation](../../evidence/production/snapshot-sync/r1/receipt.md). The installation was confirmed. Both original histories were present in matching, independently restorable backups. The precise cause of the previous stall is unknown. Observe the next natural backup without resending. Broader test cases remain unverified under the minimal testing scope.

For each ID add actual outputs, verdict, evidence, active effort, wait, blocker and resolution condition here as they become available. Keep private captures and receipts under owner-only recovery storage. Put only synthetic results and scrubbed verdicts in `evidence/production/sync-recovery/r1/`. Track recurring work by task ID with `python3 -B tools/automation.py sync-recovery note` and collect with `report` at integration. Pass findings to Broot.
