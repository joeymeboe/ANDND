# Local play and automatic desktop backup · Brain Tree XX

**[Scope for #74](universal-effects.md#supported-campaigns).** Use one new local session, with durable off-thread saves and separate asynchronous acknowledgements. No initial download, bookmark import or rehydration of earlier campaigns for a fresh start. Earlier results retain their original scope. This instruction governs conflicting historical steps for #74 only.

**Complete · 21/21** · [Integrated evidence](../../evidence/production/local-first/r1/result.md) · [Automation](../../evidence/production/local-first/r1/automation.md)

Revision 1 · December 16, 2026 · Plan and execute. Follow-up to [offline](death-house-offline.md) and [movement](movement-architecture.md). Keep the current campaign, offline behavior and online services together. Phone owns gameplay across network changes. Back up to the enrolled desktop without a foreground round trip for each command. No new game, enrollment, live provider test or manual mode control. Preserve both copies on conflicts. Require a verified private rollback copy before committing a conversion. Never log identities, player actions, private state or credentials.

N=4 M=2. Four branches separate legacy replay, replication, foreground and delivery. All 16 depth-two leaves and five integrations expanded. Each dotted ID belongs to its integer prefix. Integers have depth one under root at zero. Inputs are 0.106, the preserved desktop readers, offline v2, signed release tools and synthetic fixtures. Tree IDs are local to local-first. Existing v2 is a reference, not a completion dependency. Advertise batch=1 at hello, pass opt-in via request(play,true), keep v2 packets for fallback. Keep the same bookmark. Admit conversion only when an original replay and target restore agree on saved play with reviewed schema differences. If replay fails, retain original and identify first failing invariant. No deadline. All allowances are uncorrected active minutes with high uncertainty. Start each at its wave once listed blockers finish, within this implementation run. W1 discovery and harness, W2 coding, W3 integration, W4 cutover. Parallel branches share the lead for review. Allow 35–100 elapsed minutes including up to 15 of external service and build waits, with phone pickup independent. Evidence under [r1](../../evidence/production/local-first/r1/) split by branch. Each execution cell describes actions in order, with state recorded at last reconciliation.

|ID|Specific|Measurable|Achievable|Relevant|Time-bound|Execution|
|---|---|---|---|---|---|---|
|1.1|Inventory save format and prior reader|Record aggregate match with exactly one preserved reader in migration report|Lead, journal metadata and archived readers|Find usable source|W1 2–4|Match digests, check restore · [complete](../../evidence/production/local-first/r1/result.md)|
|1.2|Replay original choices into current House state|Record equal old and new progress, party, decisions and effects or stop on mismatch|Lead, 1.1 and DM APIs|No lost progress|W2 6–20|Translate validated choices, compare · [complete](../../evidence/production/local-first/r1/result.md)|
|1.3|Stage same-ID conversion with private recovery and stale guard|Verify independent backup and reject diverged input in migration evidence|Lead, 1.2 and SQLite|Preserve original|W2 5–15|Copy, check, prepare transaction · [complete](../../evidence/production/local-first/r1/result.md)|
|1.4|Read staged copy through offline worker and desktop|Both readers accept identical progress, original still usable in rehearsal|Lead, 1.3 and offline runtime|Playable existing game|W3 3–10|Cold resume, compare source · [complete](../../evidence/production/local-first/r1/result.md)|
|2.1|Define negotiated v2 batch packet|Fixture fits existing byte limit and legacy path remains available in batch report|Batch owner, v2 common module|Fewer exchanges|W1 3–6|Bound rows and bytes · [complete](../../evidence/production/local-first/r1/batch/result.md)|
|2.2|Process ordered operations on desktop|Confirm exact committed prefix, reject invalid entries in batch fixture|Batch owner, 2.1, desktop store|No double actions|W2 3–10|Validate and publish · [complete](../../evidence/production/local-first/r1/batch/result.md)|
|2.3|Consume receipts on phone|Simulate lost response and verify only confirmed rows removed|Batch owner, 2.1, phone queue|Durable log|W2 4–10|Compare and persist · [complete](../../evidence/production/local-first/r1/batch/result.md)|
|2.4|Verify transfer across retries and old peers|Report batch count, final equality and fallback in focused test|Batch owner, 2.2 2.3|Reliable backup|W3 3–7|Run disposable check · [complete](../../evidence/production/local-first/r1/batch/result.md)|
|3.1|Select local path for prepared games|Trace both connectivity states to local walk and actions in phone evidence|Phone owner, 0.106 client|One gameplay path|W1 2–5|Audit, retain local routing · [complete](../../evidence/production/local-first/r1/phone/result.md)|
|3.2|Acquire hosted bookmark before local resume|Verify first import and safe unavailable state in phone evidence|Phone owner, 3.1, compatible v2 checkpoint|Existing game on phone|W2 5–12|Prioritize import, guard writes · [complete](../../evidence/production/local-first/r1/phone/result.md)|
|3.3|Connect worker to negotiated queue and automatic reconnect|Probe idle, reconnect and DM gating without duplicate fetches in fixture|Phone owner, 3.1, hello contract|Nonblocking services|W2 5–12|Wire, defer, wake · [complete](../../evidence/production/local-first/r1/phone/result.md)|
|3.4|Check foreground and recovery behavior|Record safe conflict and unavailable handling without gameplay on stale desktop|Phone owner, 3.2 3.3 and fixture|Prevent silent fallback|W3 3–7|Run focused checks · [complete](../../evidence/production/local-first/r1/phone/result.md)|
|4.1|Create isolated interrupted-network journey|Fixture seeds hosted save and instruments network counts in journey evidence|Journey owner, existing test harness|Representative path|W1 4–10|Seed, observe · [complete](../../evidence/production/local-first/r1/journey/result.md)|
|4.2|Observe travel, restart and drain|Record no foreground step exchanges, durable queue and matched arrival after batch upload|Journey owner, 4.1 2 3, disposable worker|Network-independent play|W3 4–12|Run and compare · [complete](../../evidence/production/local-first/r1/journey/result.md)|
|4.3|Prepare backward-compatible listener and Android package|Record staged and signed build checks, prior reader available|Lead, 2 3, release tools|Compatible rollout|W3 4–10|Stage, compare, build · [complete](../../evidence/production/local-first/r1/result.md)|
|4.4|Apply validated conversion, switch host and publish once|Record backup, current reader, listener and actual updater receipt|Lead, 1 4.2 4.3, system service and enrolled channel|Playable release|W4 5–12|Check idle, activate, verify, publish · [complete](../../evidence/production/local-first/r1/result.md)|

## Integration

All joins require the four direct children plus the explicit dependencies above. Lead reviews artifacts and records rollup in r1/result.md. No branch depends on its own join.

|ID|Inputs and method|Acceptance and handoff|Window and state|
|---|---|---|---|
|1|1.1–1.4 replay through both readers|Independent recovery and resumable current version|W3 3–6 [complete](../../evidence/production/local-first/r1/result.md)|
|2|2.1–2.4 combine sender and receiver|Bounded receipt chain and compatible fallback|W3 2–5 [complete](../../evidence/production/local-first/r1/batch/result.md)|
|3|3.1–3.4 join client to worker|Automatic import and recovery without remote movement for prepared games|W3 2–5 [complete](../../evidence/production/local-first/r1/phone/result.md)|
|4|4.1–4.4 reconcile verification and delivery|Migration, host and signed publication supported by receipts|W4 2–5 [complete](../../evidence/production/local-first/r1/result.md)|
|root|1–4 join original campaign with offline client and online backup|No loss on rehearsed migration, on-device travel across disconnect and eventual sync in fixture, live cutover and release disposition recorded separately from physical play|W4 2–5 [complete](../../evidence/production/local-first/r1/result.md)|

## Handoff

0.108 and 0.109 [first download recovery](../../evidence/production/local-first/r1/phone/import-retry.md) follow up on 3.2–3.4 with progress, bounded recovery and first import without a helper. The updater receipt only covers the package.

The original save is recoverable privately. The live desktop serves the converted bookmark on release107a. The Android update was published once and verified on the phone for installation. No further conversion is needed. Check the release receipt before any future publication. Activation on the physical phone is separate from the completed implementation and release checks.
