# Mapmaking Engine V2.1 · Brain Tree XX

Revision 1 · December 15, 2026 · Plan and execute · [V2](mapmaking-v2.md) · [Review](mapmaking-review.md) · [First release](../../evidence/production/mapmaking/review/pair/receipt.md)

## Brief

Joey wants fewer agent decisions between a reviewed room and a real playtest. Build a desktop release manager, architecture resolver and batch playtester. Measure them on the existing twelve queued studies. Use the initial queue without substitution, preserve the deployed catalog, account for every attempt including failures and distinguish original work from benchmark intervention. A held room is a valid benchmark outcome. No live provider calls, invented travel, game changes, Android install, production publication or player journal access. Reuse unchanged evidence. No new furnishing, tracing or visibility engine. Use focused negative cases only where they protect a changed decision. No user deadline.

N = 3, M = 2. The independent responsibilities each require three tasks. Nine depth-two leaves, three depth-one integrations and root make 13 expanded nodes. IDs give the parent by dropping the last component. Root owns 1, 2 and 3. Branches work concurrently using the following available contracts as references. Completion dependencies are explicit below.

The local V2 build assessment, frozen V1 inputs and reviewed host are the sources. Architecture resolve({inputs,register,assessment}) gives rows by id with covered, open, and proof details. Batch index gives one id and digest per study with status, stage, capture and metrics. Manager joins these by digest with current review and visit proof. It separates recommendations from explicit decisions and offers an operator path to compare and publish approved changes. Private data and usage records stay under private/mapmaking/v2. Only totals and technical conclusions leave that folder.

All windows below are **uncorrected estimates**, minutes from kickoff. Each interval budgets active effort for the assigned role. Elapsed target 30 minutes with parallel branches including an allowance for rendering and aggregate checks. No external wait assumed. Closed routes, browser access and nonstandard interactions may reduce coverage. Keep those outcomes visible. Measure actual elapsed separately from role effort.

## Leaf plan

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Freeze queue, catalog, usage and intervention definitions | Match 12 unique hashes to unchanged live head, record starting counters | Coordinator, local reports and account tool, start | Preserve denominator and costs | 0–4 | Snapshot and cross-check private baseline | complete |
| 1.2 | Match architecture, notes and verified visits to release decisions | Retain unsupported findings, reject mismatched scope or stale input and issue exact decision drafts | Coordinator after 1.1, review proofs and branch contracts | Remove the single hold restriction safely | 4–12 | Join by candidate and revalidate before preparation | complete |
| 1.3 | Stage exact approved builds and automate comparison, recovery and reporting | Reject missing approval, keep dry run isolated and require matching catalog before applying | Coordinator after 1.2, existing manager and compare | Remove manual delivery steps | 12–16 | Prepare and check an isolated transaction and negative cases | complete |
| 2.1 | Identify reviewed supplements with matching authority | Account for 65 rows, distinguish changes in travel or missing pins | Geometry worker, registered inputs, start | Reuse stable measurements | 0–5 | Compare source and registration with earlier pins | complete |
| 2.2 | Join both sides of openings, separate measurements and marker-only options | Count each pair once, never clear conflict by estimate | Geometry worker after 2.1, V2 survey | Avoid duplicate width interventions | 5–10 | Pair, classify and check a disagreement | complete |
| 2.3 | Classify transfers, landing evidence and missing measurements | Supported landings preserve current offers and unknowns stay open | Geometry worker after 2.2, renderer contract | Avoid treating stairs as doors | 10–14 | Check accepted and unresolved paths | complete |
| 3.1 | Freeze visit manifest against host and scene hashes | Reject stale or duplicate jobs and distinguish reusable evidence | Batch worker, local queue, start | Guarantee fair inputs | 0–4 | Define durable manifest and cache | complete |
| 3.2 | Run isolated offered approaches, actions, restore and return | One disposition per attempted id even on failure, never use player data | Batch worker after 3.1, released reader and disposable visits | Exercise actual gameplay | 4–9 | Run harness with per-room failure handling | complete |
| 3.3 | Bind matching 320 and 390 WebGL captures and aggregate outcomes | Missing or stale captures cannot count, interrupted render can resume separately | Batch worker after 3.2, existing browser harness | Reuse real presentation proof | 9–13 | Connect renderer, verify failure and resume accounting | complete |

## Parent integrations and execution order

| ID | Owner | Dependencies | Method and acceptance | Window | Status |
|---|---|---|---|---|---|
| 1 | Coordinator | 1.1–1.3, 2, 3 | Combine exact review and operational paths. Check dry decision and failure gates before using results. | 16–19 | complete |
| 2 | Geometry worker | 2.1–2.3 | Run one aggregate assessment with scoped refusals and save redacted technical evidence. | 14–16 | complete |
| 3 | Batch worker | 3.1–3.3 | Check manifest and control flow without consuming the actual trial. Save instructions and fixture results. | 13–15 | complete |
| root | Coordinator | 1, 2, 3 | Run the frozen batch once, reconcile proof and cases, verify no live changes and report token and usage deltas plus automation. | 19–30 | complete |

Parallel order follows 1.1 → 1.2 → 1.3, 2.1 → 2.2 → 2.3 → 2 and 3.1 → 3.2 → 3.3 → 3. Join 1 after all three lines, then root. No cycles. Operator decisions, case-specific changes, reroutes, retries and visual judgments during the measured run count separately. One batch launch, infrastructure work, usage readings and aggregate reporting are outside per-room interventions. Never call a held case hands-free completion.

## Integration checkpoints

- 1.1–1.3 and 1 · The frozen list matched the assessment, active 0.53c host and three-room catalog. No benchmark study had a previous runtime visit. [Manager](../../campaign/mapmaking/v2/manager/index.cjs) and [transaction](../../campaign/mapmaking/v2/manager/transaction.cjs) passed the [scoped check](../../evidence/production/mapmaking/v21/root/check.cjs) for combined evidence, false approval, stale evidence, disposable commit and rollback. No production change.
- 2.1–2.3 and 2 · [Technical receipt](../../evidence/production/mapmaking/v21/architecture/receipt.md). All source rows and reciprocal pairs accounted for. Ten supplemental findings covered. Retain unverified outlines, conflicts and unsupported landings. A supported endpoint cannot create a cut or change travel.
- 3.1–3.3 and 3 · [Batch receipt](../../evidence/production/mapmaking/v21/batch/receipt.md). The queue matches the original 12. Synthetic failures and recovery verified before the release-snapshot benchmark.
- root · [Final benchmark](../../evidence/production/mapmaking/v21/root/receipt.md) and [combined automation](../../evidence/production/mapmaking/v21/root/automation.md). All 13 nodes complete. Fresh 1/12, assisted 5/12, visually clear 3/12, ready for decision 1/12. The two assisted batches preserved the original 12 and isolated ten entry stops. Four shared interventions and five visual judgments. Never promote an earlier walker result or a floor flagged by review.
- December 15, 2026 · Kickoff recorded at 2:37 PM MST. Implementation and review through 2:54:43 PM MST took about 18 elapsed minutes, excluding final documentation. Original **uncorrected estimate** was 30 minutes elapsed including reporting. Parallel agent effort is not measured by elapsed time. The coordinator owned 1 and root, geometry21 owned 2 and visits21 owned 3. No release from this benchmark.
- Final record at 2:58 PM MST · Approximately 21 minutes elapsed including reporting. Account usage and thread totals are in the private benchmark log.
