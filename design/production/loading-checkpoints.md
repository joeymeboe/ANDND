# 42 · Local loading checkpoints

**[Scope for #74](universal-effects.md#supported-campaigns).** Measure a fresh start and supported resume separately. Retain checkpoint validation, bounded recovery and fault reporting. A damaged supported campaign must not silently reset or fall back to a retired reader. Earlier results retain their original scope. This instruction governs conflicting historical steps for #74 only.

Revision 1 · Plan and execute · 3 × 2 · Nine depth-two tasks and four integrations. The three branches separate reader trust, phone persistence and delivery. The root at depth zero accepts the three numbered branches. Each dotted ID belongs to its integer branch.

Keep the latest phone journal authoritative. Speed cold resumes of existing and new saves by persisting a local proof of previously verified history. Keep the map, game log, pending decisions, effects, receipts and desktop format intact. The first uncheckpointed resume can still require the old full verification. No network dependency or private material in the APK. One release and minimal tests.

The coordinator owns implementation and review. Start each slot after its listed inputs and preceding slot. All proposed time ranges are **uncorrected** active minutes, low confidence. Device waits are additional and unknown. No fixed deadline. IDs and evidence refer to this record and the [release receipt](../../evidence/production/loading-checkpoints/r1/receipt.md).

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
|1.1|–|Freeze the current desktop stores and inventory reader dependencies.|Record a consistent five-file copy and current backup agreement.|Lead, rescue and status tools|Protect progress.|S1 1–3|Capture a fresh set, inspect chain and receipts.|complete|
|1.2|1.1|Expose the reader's immutable state and history chain privately inside the worker.|Compare log, state and action proof with an ordinary resume in the fixture.|Lead, signed runtime bundle|Keep combat log and effects intact.|S2 5–12|Capture only verified records after a durable action.|complete|
|1.3|1.2|Prime the runtime with a verified prefix and replay only newer choices.|Count replay calls at unchanged and extended heads. Require zero and exact tail, with identical final results.|Lead, runtime hot cache|Remove repeated full replay.|S3 5–12|Check lineage, restore chain and retain full restore fallback.|complete|
|2.1|1|Bind each checkpoint to the installation, campaign, runtime and pack.|Corrupt a checkpoint and require rejection and a correct ordinary resume.|Lead, Web Crypto and IndexedDB|Reject stale or altered data.|S5 5–12|Authenticate a versioned worker-only record with a local key.|complete|
|2.2|2.1|Store one replaceable checkpoint separately from saves and sync.|Inspect the worker path and fixture for a durable record and unchanged save on resume.|Lead, post-commit handler|Avoid save loss or upload traffic.|S6 4–10|Defer writes, coalesce and tolerate missing storage.|complete|
|2.3|2.2|Restore on cold Resume without ever choosing a different save.|Verify a restarted worker opens the latest journal after a stale or damaged cache.|Lead, worker load path|Enable safe offline use.|S7 4–10|Bound the cache read, validate and use normal reader on any miss.|complete|
|3.1|2|Exercise a disposable cold restart and compare to normal replay.|Record exact revision, game log, action equality and replay counts across cases.|Lead, local Chromium and worker|Verify the speedup without player writes.|S9 5–15|Run one focused fixture, diagnose only failed checks.|complete|
|3.2|3.1|Package the signed Android update with unchanged service compatibility.|Require the signed client and worker to pass the standard release checks.|Lead, Android release pipeline|Preserve in-place upgrades.|S10 2–6|Bump both manifest fields and use the normal build.|complete|
|3.3|3.2|Publish once and reconcile the ZeroTier receipt.|Record exact reported delivery state separately from physical performance.|Lead, enrolled feed|Deliver the update.|S11 1–3 plus pickup wait|Check the existing receipt, publish with 3.2 and read status.|complete|

| ID | Needs | Method and evidence | Window | Status |
|---|---|---|---|---|
|1|1.1 1.2 1.3|Lead reviews the signed runtime adapter against the pinned reader. Accept only exact state and history with no change to desktop rules.|S4 1–3|complete|
|2|2.1 2.2 2.3|Lead reviews isolation, authentication, failure handling and journal precedence. Confirm in the shared 3.1 fixture.|S8 1–3|complete|
|3|3.1 3.2 3.3|Lead joins fixture and release evidence. Require a single published build and verified original backup.|S12 1–3|complete|
|root|1 2 3|Lead checks the combined proof, release receipt and automation notes. Record remaining device-only limits.|S13 1–3|complete|

All nine tasks and four integrations are complete. The [receipt](../../evidence/production/loading-checkpoints/r1/receipt.md) records the verified recovery copy, comparison results, automation report and Android delivery state. Actual handset load time is unmeasured.
