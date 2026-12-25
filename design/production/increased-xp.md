# 19 · Increase XP gain

[Priority 4](../../TODO.md) · [Roadmap #19](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

**Player outcome.** Increase newly earned experience in an eligible XP campaign using the campaign setting. A milestone campaign such as Death House explains why this choice has no effect. Existing totals and prior levels never change merely because the setting changes.

**Shape.** N = 3, M = 2. Three branches isolate award policy, accounting and campaign integration. This keeps milestone behavior independently verifiable. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[Optional rules](optional-rules.md#rule-catalog) already covers the menu, synchronization and preference-only behavior. Reuse the [schema](../../game/optional-rules.js), [panel](../../game/optional-rules-ui.js), [host tests](../../tests/optional-rules-host.cjs) and [backup checks](../../tests/optional-rules-backup.cjs). Keep one campaign setting for both characters. A saved preference alone cannot opt an older campaign into new gameplay. Bind effect support to the campaign reader, recheck the committed revision on use and preserve the other eight preferences. Keep unsupported combinations visibly inactive.

[House awards](../../campaign/dm-house-awards43.cjs) use queued level milestones. Preserve [award checks](../../tests/production-dm-awards43.cjs) and [session evidence](../../tests/production-award-session43.cjs). [Earlier world rewards](../../game/world.js) demonstrate XP arithmetic in another game path. They are not evidence of an XP-enabled paired reader. Do not ship that experiment or convert the current playtest to XP.

**Provisional decision.** The stored increasedXp field is a boolean. Joey has not selected the factor. Propose one reviewed rational factor greater than one for On, Off equal to one. Avoid a second preference until a selectable range is requested. Determine rounding, party division, cap and eligibility in 1.2. Use test-only factors during design. No XP-enabled release claim until a supported campaign reader can award actual XP.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 17–37 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 17–37 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Award inventory | — | W01 | 1–2 | checked |
| 1.2 | 1 | 2 | Multiplier policy | 1.1 | W02 | 1–2 | checked |
| 1.3 | 1 | 2 | Eligibility contract | 1.1 | W03 | 1–3 | checked |
| 1 | root | 1 | Approved XP contract | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | Exact award arithmetic | 1 | W05 | 1–3 | checked |
| 2.2 | 2 | 2 | Host award transaction | 2.1 | W06 | 3–6 | planned |
| 2.3 | 2 | 2 | Advancement thresholds | 2.2 | W07 | 2–4 | planned |
| 2 | root | 1 | Audited progression | 2.1 2.2 2.3 | W08 | 1–2 | planned |
| 3.1 | 3 | 2 | Applicable settings | 1 | W09 | 1–2 | planned |
| 3.2 | 3 | 2 | Award explanation | 2 3.1 | W10 | 1–3 | planned |
| 3.3 | 3 | 2 | Historical comparison | 3.2 | W11 | 2–4 | planned |
| 3 | root | 1 | Campaign comparison | 3.1 3.2 3.3 | W12 | 1–2 | planned |
| root | — | 0 | Accept increased XP | 1 2 3 | W13 | 1–2 | planned |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/increased-xp/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Choose eligible awards

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Trace active campaigns to award writers and classify numeric XP, milestones and unrelated rewards. | Record the supported reader for every XP path, one milestone example and any missing host integration. No unclassified award may be scaled. | Rules owner using current and earlier award sources at kickoff. | Identifies where the feature can really apply. | W01 at kickoff, 1–2 h. | Follow award events through saves. Mark test-only examples and identify the first legal XP consumer. |
| 1.2 | Produce an approved decision sheet for factor, eligible positive awards, recipient sharing, rounding and caps. | Calculate small, unevenly split and near-cap examples by hand. Require one reproducible integer outcome per recipient and a recorded factor decision. | Coordinator using sample awards and player input after 1.1. | Keeps progression predictable. | W02 after 1.1, 1–2 h. | Provisional. Show sample totals to Joey, confirm the choice before activation and document the order of operations. |
| 1.3 | Specify a tagged host award with kind, source event, campaign policy revision and eligible recipients. | Feed a milestone, XP, mixed reward and unknown kind. Preserve all non-XP components and deny ambiguous scaling. Save tagged results. | Host owner with event and policy records after 1.1. | Prevents accidental changes to milestones or currency. | W03 after 1.1, 1–3 h. | Identify trusted numeric awards, validate recipients and isolate the XP component. |

### 2 · Apply XP exactly once

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Build a deterministic calculator returning base, factor and final XP by recipient. | Compare zero, one, split, large and cap-edge cases against 1.2. Save exact integer results, safe overflow rejection and unchanged Off amounts. | Rules owner with the approved examples after 1. | Makes the promised factor testable. | W05 after 1, 1–3 h. | Check bounds, apply the selected order and round once. Reject unsupported numeric inputs. |
| 2.2 | Connect the calculator to the supported XP reader with a unique award identity and committed policy. | Grant once, retry and restore. Require one ledger effect and one balance increment per intended recipient, with no unearned XP. Save event counts and deltas. | Host owner with [journal](../../campaign/session-journal40.cjs) and the XP source identified in 1.1 after 2.1. | A real award must change play. | W06 after 2.1, 3–6 h. | Provisional if no paired XP reader exists. Bind a supported reader or retain a fixture-only hold until one exists. Never generate XP from milestones. |
| 2.3 | Reconcile credited XP with the existing level thresholds, cap and unspent remainder. | Cross one and multiple thresholds and test the cap. Save queue order, remaining XP and exactly one advancement per earned level under the selected reader. | Progression owner using the reader’s normal advancement checks after 2.2. | Prevents duplicate levels or discarded progress. | W07 after 2.2, 2–4 h. | Pass the final credit to normal progression, verify sequential choices and replay an interrupted level selection. |

### 3 · Explain and preserve awards

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Show the committed factor on supporting campaigns and a clear inactive explanation on milestone readers. | Change a campaign preference and cancel a draft. Save two-campaign comparisons showing no cross-campaign change or retroactive balance edit. | Settings owner with the existing optional rules panel after 1. | Players know when the setting applies. | W09 after 1, 1–2 h. | Read host capability, show the supported behavior and refresh after Apply without modifying the event history. |
| 3.2 | Display base XP, effective factor and final earned amount from the receipt to each authorized recipient. | Compare receipt and screen at 320 and 390 px. Require exact amounts, no private companion details and no bonus line for milestones. Save redacted views. | Client owner with [session UI](../../game/session-ui.js) after 2 and 3.1. | Explains gains without recalculating them. | W10 after 2 and 3.1, 1–3 h. | Render committed values and keep the same breakdown on return, without replaying gain messages. |
| 3.3 | Restore a legacy campaign, a current XP save and a Death House milestone fixture. | Compare pre-toggle balances, milestone queue and history to controls. Require only the next eligible XP event to change. Save per-reader deltas. | QA using disposable award and backup fixtures after 3.2. | Protects both progression systems. | W11 after 3.2, 2–4 h. | Switch Off to On and back around awards. Reconnect after a lost acknowledgment and verify one credit. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Rules lead · W04 · 1–2 h | Join the source map, factor and event schema into an edition-specific table. | Require independent expected totals and an explicit unchanged milestone path. Record unsupported reader gaps and keep them disabled. |
| 2 | Host lead · W08 · 1–2 h | Join calculation, posting and level processing across an award boundary. | Reconcile initial XP plus credits minus ordinary level costs to the final ledger. Preserve all non-XP effects. Save the reconciliation. |
| 3 | Client lead · W12 · 1–2 h | Combine the settings and award views with restore evidence. | Require the visible factor to match the committed policy on eligible events only. Record separate XP and milestone results. |
| root | Coordinator · W13 · 1–2 h | Compare matched XP and milestone journeys with the approved factor, reload and reader rollback. | Accept only actual supported XP credits, unchanged historical totals, identical milestones and no duplicated progress. Record a hold if only the calculator is available. |

## Automation and continuation

Use `increased-xp` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Review repeated award types | Generate a source-to-award inventory. Keep the multiplier and rounding decision human. |
| 2.1–2.3, 2 | Calculate threshold cases | Generate boundary values from the approved table and compare ledger sums to independent examples. |
| 3.1–3.3, 3, root | Compare campaign restores | Reuse paired histories and report only changed awards. Review milestone messaging. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[Overnight review](../../evidence/production/spells/overnight/xp/receipt.md). 5/13 checks accepted. The adapter doubles new numeric shares after division. No active paired campaign issues XP. Death House keeps its milestones.
