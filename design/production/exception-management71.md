# 71 · Automatic exception management

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13 accepted

Reduce repeated diagnosis across imports, map fitting, compilation and playtesting. Keep originals, accepted revisions and player saves immutable. Close an issue only with matching evidence from the failing step.

## What other games do

[Wesnoth’s maintenance tools](https://wiki.wesnoth.org/Maintenance_tools) support checking proposed content changes with a dry run. [OpenRA’s utility](https://github.com/OpenRA/OpenRA/wiki/Utility) distinguishes map rules checks from asset checks. [Unreal’s data validation](https://dev.epicgames.com/documentation/en-us/unreal-engine/data-validation-in-unreal-engine) exposes per-asset checks from a command line. Route a specific failure to a narrow repair and rerun its validator before accepting a change.

## Inputs and decisions

[Campaign import results](../../evidence/production/autonomous63/campaign3/receipt.md), [replay results](../../evidence/production/expedition65/audit/receipt.md), existing automation receipts and #66–70 outputs. Use disposable staging only. Preserve project approvals for release, licensing and sensitive data. A semantic ambiguity goes to an agent.

**Contract.** Each record names stage, source revision, location, reason, reduced reproduction, dependencies, allowed remedy, before/after checks and status. Derive an issue key from stable fields. Never loop on unchanged input or rewrite an accepted conclusion through a speculative fix.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. The work proceeds in table order, integrating each branch before starting the next. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Start when authorized with #66 error records. Historical examples can drive early checks. Require real outputs from #67–70 for final acceptance. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 100 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Normalize compiler holds, map mismatches and replay errors. | Ingest one of each. Require location, source revision, reason and an executable local reproduction or explicit missing input. | Tool author using the listed inputs after authorization | Avoid reading raw logs for routine cases. | After authorization, 8 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 1.2 | Group repeat failures and identify their first failing dependency. | Feed one missing doorway causing four failed routes. Emit one repair request and preserve all affected checks. | Tool author using the listed inputs after 1.1 | Limit redundant intervention. | After 1.1, 9 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 1.3 | Separate deterministic repairs from interpretation and protected decisions. | Classify stale generated output, ambiguous walls and an unsupported rule. Permit automation only on the deterministic case. | Tool author using the listed inputs after 1.2 | Prevent speculative edits. | After 1.2, 9 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 2.1 | Propose a reversible patch in an isolated copy with a readable diff. | Regenerate stale derived data. Compare original digests before and after and reject any change outside the allowed scope. | Pipeline author using the listed inputs after 1 | Keep the last working result intact. | After 1, 10 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 2.2 | Rerun the failed check and its affected consumers before accepting. | Create a patch that fixes placement but breaks a door. Require rollback and linked evidence of both outcomes. | Pipeline author using the listed inputs after 2.1 | Prevent regressions across steps. | After 2.1, 12 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 2.3 | Stop duplicate attempts and resume after a changed input. | Offer the same invalid patch twice. Require one attempt, then a distinct retry after revision change with the earlier evidence retained. | Pipeline author using the listed inputs after 2.2 | Avoid expensive retry loops. | After 2.2, 8 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 3.1 | Send the minimum useful case to the designated AI role in a local work queue. | Verify a packet contains the conflicting facts, safe options and affected checks without player data or unrelated files. | Coordinator using the listed inputs after 2 | Reduce context costs. | After 2, 9 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 3.2 | Reapply a resolved agent decision only to a matching source revision. | Resolve one case, reuse it on unchanged input and invalidate it on a changed map. Keep both outcomes in the log. | Coordinator using the listed inputs after 3.1 | Do not repeat a resolved judgment. | After 3.1, 10 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 3.3 | Compare first-run and repeat costs against a frozen batch. | Report automated closures, false repairs, remaining groups and separate worker and coordinator counts. Require no false closure in the control. | Coordinator using the listed inputs after 3.2 | Measure labor saved without a billing claim. | After 3.2, 9 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Issue intake | 1.1–1.3 | Tool author | Join observations from different stages without merging different causes. Save a redacted issue ledger. | 4 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 2 | Repair loop | 2.1–2.3 | Pipeline author | Exercise a safe repair, a failed repair and a repeat. Require a verified candidate or a preserved hold, never a silent overwrite. | 4 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| 3 | Exception-only review | 3.1–3.3 | Coordinator | Replay a mixed batch from saved evidence and evaluate the remaining agent work. Preserve unresolved decisions and release controls. | 4 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |
| root | Automatic exception management | 1, 2, 3 | Coordinator | Show verified automatic recovery, safe rollback and a single compact queue of genuine unknowns. Hand off the ledger and intervention comparison without automatic publication. | 4 min | complete · [evidence](../../evidence/production/exception-management71/receipt.md) |

## Evidence and continuation

The 61-group batch produced no false closures, one verified control repair, and one rollback. All 59 upstream cases stayed open. Supplemental checks reused reviewed decisions and regenerated pinned #70 reports for two packs. No changes to originals or automatic publication. [Checks and boundaries](../../evidence/production/exception-management71/receipt.md) · [Intervention](../../evidence/production/exception-management71/interventions.json) · [Token counters](../../evidence/production/exception-management71/usage.json) · [Automation](../../evidence/production/exception-management71/automation.md)
