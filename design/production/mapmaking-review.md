# Mapmaking review automation · Brain Tree XX

Revision 1 · December 15, 2026 · Planning and execution · [Mapmaking V2](mapmaking-v2.md) · [Room Builder](room-builder.md)

## Brief

Reduce repeated agent work on the 64 post-pilot rooms by comparing proposed perimeters with separately registered floor plans, reconciling earlier blockers with current evidence and routing only useful visual work to lightweight reviewers. Success means reproducible private overlays with exceptions, an evidence-backed disposition for every baseline room and inherited issue, a tested visual queue and a joined work list. The Hunting Den remains the release reference. Preserve the original decisions and publication authority. Use local files and disposable evidence. No player records, provider calls, campaign edits or releases. Minimize testing and reuse unchanged results. No deadline supplied.

The helper gives three branches at each split and two levels below root. All nine tasks are depth 2 and have the integer prefix as their parent. The three depth 1 parents belong to root. Four integrations bring the total to 13 nodes, all expanded. This is separate from the original V2 development tree. Source geometry, evidence reconciliation and picture review use different skills and can proceed concurrently. Astra 6.3 high owns source, the coordinator owns reconciliation and integration, Sol 6.2 medium owns the visual tooling, and Terra 6.1 low is the first visual reviewer. Higher review is for exceptions.

The reference contract for each lane is the saved V2 assessment in private/mapmaking/v2/build and the matching frozen v1 inputs. Branch indexes live under private/mapmaking/v2/review/{source,reconcile,visual}/index.json with a version, inputSha256 of the original assessment bytes, summary and rows keyed by room ID. Screenshots, source pixels, object details, private keys and decisions stay private. Evidence and automation notes use evidence/production/mapmaking/review/{source,root,visual}. The tree name for the collector is mapmaking-review.

## Schedule

A branch starts with project setup. A task blocks only on the previous leaf within its branch. Other branches use the reference contract and do not block one another. The visual worker needs a prepared job from 3.2 and can work alongside the importer. The final join requires all three completed branches. Windows are **uncorrected** provisional active minutes from branch start, with integration allowances in active minutes after the last dependency. Parallel effort is distinct from elapsed time. Actual effort and external waits are unmetered. Uncertain evidence stays flagged and missing inputs stay open.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Link each proposed outline to a separate raster and calibration | Account for all 15 or mark missing sources in the index | Source worker, private survey and map assets, start | Avoid comparing the generated mask to itself | 0–5 | Locate references and verify transforms | complete |
| 1.2 | Draw registered edge overlays and quantify alignment | Inspect one overlay and detect an intentional shift or mismatch | Source worker, 1.1 and raster routines | Highlight the edges requiring judgment | 5–14 | Transform, score, annotate and retain uncertainty | complete |
| 1.3 | Batch comparisons and preserve proof of source and proposal versions | Every proposal gets one status and changed evidence cannot reuse the old comparison | Source worker, 1.2 and local disk | Recheck changed inputs only | 14–20 | Build the index, check cases, save aggregate evidence | complete |
| 2.1 | Bind the historical requests to the current room, survey and scene | All 64 unique decisions accounted for, unsupported changes held | Coordinator, saved registers and V2 assessment, start | Prevent stale evidence from retiring a task | 0–5 | Verify identities and decision hashes | complete |
| 2.2 | Classify stale technical blockers and remaining author decisions | Check agreement, conflict and missing-evidence cases with all reasons retained | Coordinator, 2.1, current sight and contact data | Suppress repeated work without changing release eligibility | 5–12 | Compare old checks to current measurements and exact rehearsal receipts | complete |
| 2.3 | Emit a prioritized, reusable queue for unresolved checks | Reconcile totals and show evidence reuse for an unchanged case, rejection for drift | Coordinator, 2.2, current visit evidence | Direct the next agent to concrete exceptions | 12–18 | Generate a private disposition ledger and group tasks | complete |
| 3.1 | Find usable view pairs and associate them with their scope | Inventory every remaining room and mark absent captures | Visual worker, existing local renders, start | Keep speculative art distinct from gameplay proof | 0–6 | Index files and hash comparisons | complete |
| 3.2 | Preflight pictures and prepare bounded lightweight review jobs | Broken or incomplete inputs must not receive a clear result | Visual worker, 3.1 and local image tools | Reduce unnecessary model work | 6–13 | Check images, group views and hand off only reviewable cases | complete |
| 3.3 | Import scoped reviewer decisions and escalate ambiguous cases | Demonstrate one actual review, stable reuse and refusal of a stale reply | Visual worker and Terra reviewer, 3.2 and saved imagery | Preserve visual judgment on demand | 13–21 | Inspect jobs, bind replies to hashes, record exceptions | complete |

| ID | Owner and prerequisites | Integration method and acceptance | Allowance | Status |
|---|---|---|---|---|
| 1 | Source, 1.1–1.3 | Compare registered sources with proposals, inspect diagnostics and record uncertain cases without approval | 3 | complete |
| 2 | Coordinator, 2.1–2.3 | Verify each saved issue has a disposition and stale evidence cannot remove required work | 3 | complete |
| 3 | Visual worker and coordinator, 3.1–3.3 | Join the preflight, actual agent replies, cache and escalation report | 3 | complete |
| root | Coordinator, 1, 2, 3 | Run the combined program on the 64 records, reject mismatched indexes, preserve the original authority, consolidate automation notes | 4 | complete |

## Checkpoint

All nine leaf tasks and all four integrations passed. The schedule above retains the original **uncorrected** assumptions. The source and visual specialists worked independently. The coordinator reconciled records, joined the outputs, reviewed discrepancies and used two low-effort Terra workers on separate visual batches. Original estimates were not calibrated against tracked effort.

- [1.1–1.3 and branch 1](../../evidence/production/mapmaking/review/source/receipt.md) cover independent calibration, private overlays and replay.
- [2.1–2.3, branch 2 and root](../../evidence/production/mapmaking/review/root/receipt.md) cover evidence matching, covered checks, escalation and integration on the full inventory.
- [3.1–3.3 and branch 3](../../evidence/production/mapmaking/review/visual/receipt.md) cover local discovery, lightweight review and digest-bound imports.
- [Combined automation report](../../evidence/production/mapmaking/review/root/automation.md) includes worker observations and follow-up improvements. [Operator instructions](../../campaign/mapmaking/v2/review/README.md) explain replay and the review boundary.

The next content decisions belong to Room Builder. Begin with the existing foyer evidence and check the actor's sight in the music room. The visual exception concerns an archived mirror image. No release action is part of this tree.
