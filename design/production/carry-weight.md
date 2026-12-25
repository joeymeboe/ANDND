# 13 · Standard, increased and unlimited carry weight

[Priority 4](../../TODO.md) · [Roadmap #13](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

**Player outcome.** Set one carry-weight mode for the campaign. Each character sees their own load and capacity consistently during creation, pickup, transfers and reload. Unlimited removes the weight ceiling only.

**Shape.** N = 3, M = 2. Three branches define the capacity calculation, inventory transactions and player-facing behavior. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[Optional rules](optional-rules.md#rule-catalog) already covers the menu, synchronization and preference-only behavior. Reuse the [schema](../../game/optional-rules.js), [panel](../../game/optional-rules-ui.js), [host tests](../../tests/optional-rules-host.cjs) and [backup checks](../../tests/optional-rules-backup.cjs). Keep one campaign setting for both characters. A saved preference alone cannot opt an older campaign into new gameplay. Bind effect support to the campaign reader, recheck the committed revision on use and preserve the other eight preferences. Keep unsupported combinations visibly inactive.

[Creator gear](../../game/creator-gear.js) already reports load, coin weight, unknown contents and a base capacity of Strength × 15. [Gear checks](../../tests/production-gear43.cjs) supply comparison cases. Inventory changes can occur outside creation. Trace the [host reader](../../campaign/dm-house43.cjs) and [room actions](../../campaign/dm-house-rooms43.cjs) separately.

**Provisional policy.** Reuse Standard exactly where currently enforced. Confirm enforcement for other surfaces before changing them. Increased multiplies the reviewed capacity by a factor Joey has yet to select. Test symbolic factors above one. Reject a missing factor for active Increased play. Unlimited reports load and a distinct no-cap state. Propose allowing load-reducing actions while over capacity, with no forced drops. Resolve that behavior and unknown weights in 1.3. Do not add speed penalties or change ownership, slots or container restrictions.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 19–41 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 19–41 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Weight provenance | — | W01 | 1–2 | checked |
| 1.2 | 1 | 2 | Shared calculation | 1.1 | W02 | 2–4 | checked |
| 1.3 | 1 | 2 | Rule decisions | 1.1 | W03 | 1–3 | checked |
| 1 | root | 1 | Capacity policy | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | Starting loadout | 1 | W05 | 2–4 | checked |
| 2.2 | 2 | 2 | Pickup and transfer | 1 | W06 | 3–6 | checked |
| 2.3 | 2 | 2 | Changes while loaded | 2.2 | W07 | 2–4 | checked |
| 2 | root | 1 | One inventory policy | 2.1 2.2 2.3 | W08 | 1–2 | checked |
| 3.1 | 3 | 2 | Campaign control | 1 | W09 | 1–3 | checked |
| 3.2 | 3 | 2 | Load display | 2 3.1 | W10 | 2–4 | checked |
| 3.3 | 3 | 2 | Compatibility journey | 3.2 | W11 | 1–3 | checked |
| 3 | root | 1 | Consistent campaign views | 3.1 3.2 3.3 | W12 | 1–2 | checked |
| root | — | 0 | Accept carry weight | 1 2 3 | W13 | 1–2 | checked |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/carry-weight/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Define the load

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Inventory each source of carried weight and current enforcement by surface. | Compare a coin purse, stacked gear and nested pack with creator results. Record units, omissions and each item counted exactly once. | Gear owner with existing gear fixtures at kickoff. | Defines Standard without double counting. | W01 at kickoff, 1–2 h. | Trace item identities, prices versus weights and unknown entries. Record missing authority. |
| 1.2 | Define one pure calculation of load, base capacity and effective limit for an actor and committed mode. | Check just below, at and above a boundary in each mode. Save exact integer-unit comparisons, including a fractional test factor and a Strength change. | Rules owner using catalog weights after 1.1. | Keeps display and host arithmetic identical. | W02 after 1.1, 2–4 h. | Normalize quantities and coins, apply the reviewed capacity modifiers once and round only at a documented boundary. |
| 1.3 | Record the Increased factor, treatment of unknown weights and actions while overweight. | Require a recorded decision for each ambiguous case. Save a decision table with no fallback to free weight or silent item loss. | Coordinator with player policy input after 1.1. | Prevents invented campaign rules. | W03 after 1.1, 1–3 h. | Provisional. Present measured examples, confirm unresolved choices with Joey before activation and keep undecided modes inactive. |

### 2 · Apply inventory changes

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Apply the same capacity review to draft changes and final host acceptance for either party slot. | Compare both slots under the three modes. Record identical acceptance, remaining capacity and invalid-draft reasons without modifying the original draft. | Creator owner using [class choices](../../game/house-choices43.js) after 1. | Starting gear follows the campaign mode. | W05 after 1, 2–4 h. | Resolve the creation policy, recompute after Strength or gear edits and revalidate at start. For new campaigns propose Standard until a selection exists. Keep resumed campaigns on their pinned policy. |
| 2.2 | Validate the projected final inventories for take, give, drop, spend and container changes in one transaction. | Attempt a legal transfer, one over the limit and two deliveries of the same command. Record conserved totals and no partial moves, costs or duplicated objects. | Host owner using [journal](../../campaign/session-journal40.cjs) after 1. | Stops bypasses and item loss. | W06 after 1, 3–6 h. | Trace every write, calculate both actors before mutation and commit or decline once. |
| 2.3 | Recalculate when an effect expires, strength changes or a lower limit takes effect. | Lower capacity below the current load. Verify all possessions remain, permitted relief succeeds and disallowed gains leave both actors unchanged. Save the transition trace. | Rules owner with committed policy after 2.2. | A player must be able to recover. | W07 after 2.2, 2–4 h. | Apply the approved overweight policy, refresh offers and recheck old selections after mode changes. |

### 3 · Explain and preserve capacity

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Activate the existing carry selector only for readers supporting the reviewed policy. | Save each choice in one disposable campaign. Confirm the other campaign and the eight unrelated settings are unchanged. Record old-host fallback. | Settings owner with optional rules checks after 1. | Prevents campaign leakage. | W09 after 1, 1–3 h. | Display the confirmed Increased factor, reject unknown modes and refresh from the committed revision. |
| 3.2 | Show weight, effective limit, uncertainty and a short refusal reason on creation, inventory and item actions. | At 320 and 390 px compare identical totals and reasons by direct tap and label. Save screens showing an explicit Unlimited state and working Back. | Client owner with [session UI](../../game/session-ui.js) after 2 and 3.1. | Explains why an item can or cannot be taken. | W10 after 2 and 3.1, 2–4 h. | Reuse formatted values, preserve the selected character, update both inventories after transfer and expose unknown weights. |
| 3.3 | Restore legacy, Increased and Unlimited campaigns after a transfer and an interrupted mode edit. | Compare replayed ownership, weights and choices to pre-restart records. Require no stale draft change, duplicate pickup or retroactive penalties. Save comparison hashes. | QA using disposable backups after 3.2. | Preserves existing characters. | W11 after 3.2, 1–3 h. | Capture baselines, interrupt Apply, reopen the committed revision and inspect a second actor and campaign. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Rules lead · W04 · 1–2 h | Combine the calculator and decision table into an edition-bound policy consumed by creation and play. | Match independent samples including unknown contents. Save signed-off expectations for all three modes and legacy behavior. |
| 2 | Host lead · W08 · 1–2 h | Join draft, final loadout and live transfers against the same capacity revision. | Run create, pick up, transfer and lower the limit. Require matching host totals and no lost items. Save the inventory differences. |
| 3 | Client lead · W12 · 1–2 h | Join control, inventory panels and restored campaign state. | Show the same load on all entry paths and one accepted or refused change after reconnect. Record UI and host comparisons. |
| root | Coordinator · W13 · 1–2 h | Compare one identical pickup under all modes, then transfer and reopen. | Verify Standard parity, the approved Increased boundary, Unlimited weight bypass only and no loss on downgrade. Retain the decision table and journey receipt. |

## Automation and continuation

Use `carry-weight` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Count contents and limits | Generate boundary cases from catalog units. Keep the factor and missing-weight policy for review. |
| 2.1–2.3, 2 | Compare inventory deltas | Check ownership and conservation across command variants. Review legitimate consumption. |
| 3.1–3.3, 3, root | Recheck repeated panels | Compare semantic load labels to the host receipt and retain a manual clarity check. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[Overnight review](../../evidence/production/spells/overnight/carry/receipt.md). [Final review](../../evidence/production/spells/overnight/carry-final/receipt.md). 13/13 checks accepted. The same pickup, mode change, interrupted transfer and restored journals passed. Unknown loads remain lower bounds.
