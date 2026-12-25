# 16 · Quick attunement and ten-minute removal

[Priority 4](../../TODO.md) · [Roadmap #16](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

**Player outcome.** When enabled, attuning an eligible item costs one action. Voluntarily ending the bond takes ten minutes of game time. The item and its label lead to the same action, cost and owner.

**Shape.** N = 3, M = 2. Three branches cover bond eligibility, the two timing paths and campaign recovery. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[Optional rules](optional-rules.md#rule-catalog) already covers the menu, synchronization and preference-only behavior. Reuse the [schema](../../game/optional-rules.js), [panel](../../game/optional-rules-ui.js), [host tests](../../tests/optional-rules-host.cjs) and [backup checks](../../tests/optional-rules-backup.cjs). Keep one campaign setting for both characters. A saved preference alone cannot opt an older campaign into new gameplay. Bind effect support to the campaign reader, recheck the committed revision on use and preserve the other eight preferences. Keep unsupported combinations visibly inactive.

Use the existing verified ownership checks in [spell access](../../campaign/dm-spell-access.cjs) and [stored spells](../../campaign/dm-spell-storing.cjs) as downstream consumers. [House time and effects](../../campaign/dm-house-events43.cjs), [clock checks](../../tests/production-dm-clock.cjs) and [session effects](../../campaign/session-effects43.cjs) are integration references. A flag on an item is insufficient proof of a complete attunement workflow.

**Proposed contract.** The desktop owns the item instance, bonded actor, ability to end the bond, remaining slots, action receipt and game clock. Only timing changes. Keep ordinary restrictions, involuntary loss rules and existing Off behavior. Identify missing base mechanics in 1.1 before enabling affected items. For the long action, propose keeping the bond active until completion and retaining elapsed game time on interruption without silently resuming. Resolve progress and cancellation policy in 2.3.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 20–43 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 20–43 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Item support list | — | W01 | 1–3 | checked |
| 1.2 | 1 | 2 | Eligibility query | 1.1 | W02 | 2–4 | checked |
| 1.3 | 1 | 2 | Bond state | 1.1 | W03 | 2–4 | checked |
| 1 | root | 1 | Verified item lifecycle | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | One-action attune | 1 | W05 | 2–4 | checked |
| 2.2 | 2 | 2 | Ten-minute release | 1 | W06 | 2–5 | checked |
| 2.3 | 2 | 2 | Interrupted work | 2.2 | W07 | 2–4 | checked |
| 2 | root | 1 | Costed transitions | 2.1 2.2 2.3 | W08 | 1–2 | checked |
| 3.1 | 3 | 2 | Rule activation | 1 | W09 | 1–3 | planned |
| 3.2 | 3 | 2 | Item controls | 2 3.1 | W10 | 2–4 | planned |
| 3.3 | 3 | 2 | Resume a pending release | 3.2 | W11 | 2–4 | planned |
| 3 | root | 1 | Recoverable item flow | 3.1 3.2 3.3 | W12 | 1–2 | planned |
| root | — | 0 | Accept quick attunement | 1 2 3 | W13 | 1–2 | planned |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/quick-attunement/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Verify the bond

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Map reviewed item instances to requirements, owner, limits and effects for the supported edition. | Record examples for a valid bond, an ineligible item and a restricted removal. Fail if an offered case lacks an authoritative rule or working effect. | Item owner using spell access and item records at kickoff. | Prevents enabling unsupported items. | W01 at kickoff, 1–3 h. | Trace real consumers and mark explicit exclusions. Choose an original disposable item with an observable benefit. |
| 1.2 | Return actor-specific attune and remove offers from current custody, prerequisites, slots and existing bonds. | Save allowed and denied results for wrong owner, full slots, duplicate bond, restricted release and changed prerequisites. Query must cause zero mutations. | Rules owner with reviewed eligibility list after 1.1. | The timing option cannot bypass restrictions. | W02 after 1.1, 2–4 h. | Centralize checks and return only visible reasons. Repeat each check at commit. |
| 1.3 | Define persistent item and actor references and derive active benefits from one authoritative relation. | Bond and release two distinct copies in isolation. Save effect and slot counts showing one grant per eligible instance and none after removal. | Host owner with item and grant adapters after 1.1. | Prevents duplicate benefits. | W03 after 1.1, 2–4 h. | Index stable instances, separate ownership from attunement and invalidate grants when authority ends. |

### 2 · Charge time and actions

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Route one legal attune through the current action budget in combat and the reviewed action equivalent in exploration. | A legal use spends exactly one action. Wrong turn, no action, cancellation and duplicate dispatch spend no extra action. Save budget and benefit deltas. | Combat owner using host encounter and time rules after 1. | Implements the requested fast bond. | W05 after 1, 2–4 h. | Map each legal context, recheck custody and budget, commit the grant and expense atomically. |
| 2.2 | Schedule a voluntary release against the shared game clock with a unique pending identity. | Check one clock unit before completion, at exactly ten minutes and after a repeated completion event. Record a single release at the deadline with no earlier effect loss. | Time owner using the host clock after 1. | Avoids wall-clock or double charging. | W06 after 1, 2–5 h. | Convert ten minutes to engine units, process intervening events in order, check eligibility again and release once. |
| 2.3 | Resolve cancellation, a fight starting, lost custody and competing attempts while removal is pending. | Inject each interruption before completion. Save elapsed time, bond and slots. Require the approved outcome and no delayed second release. | Rules owner and coordinator using clock fixtures after 2.2. | Protects both actors during interruption. | W07 after 2.2, 2–4 h. | Provisional. Review interruption policy, distinguish involuntary endings, invalidate stale timer identities and resume only when the policy allows. |

### 3 · Expose and recover the choice

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Bind quickAttune to the approved reader and display availability in campaign settings. | Compare On, Off and unsupported readers. Save policy IDs proving no change to other preferences and no shortened timing from a draft. | Settings owner using optional rules after 1. | Only the intended campaign opts in. | W09 after 1, 1–3 h. | Read committed policy. Pin the starting terms of a pending action or defer settings edits until resolution. |
| 3.2 | Display actor, bond, limits, actual cost, progress and interruption status wherever the item is offered. | Test tap, label and Back at 320 and 390 px. Save identical terms, one submitted action and the preserved selected character. | UI owner with [session controls](../../game/session-ui.js) after 2 and 3.1. | Makes timing and ownership understandable. | W10 after 2 and 3.1, 2–4 h. | Use one target, display game time remaining, remove unavailable actions and refresh on actor switch. |
| 3.3 | Reopen disposable journals before and after completion, including a dropped reply. | Record one retained bond before the deadline and exactly one removal afterward. Require identical grants and costs after replay and no new bonds in a legacy save. | QA with [journal](../../campaign/session-journal40.cjs) after 3.2. | Avoids repeating or losing progress. | W11 after 3.2, 2–4 h. | Interrupt the connection at each commit boundary, reload from host state and compare old and new readers. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Rules lead · W04 · 1–2 h | Join the support list, eligibility query and saveable relation into one fixture. | Compare eligibility and actual feature access before, during and after a bond. Save matching grants and refusals. |
| 2 | Host lead · W08 · 1–2 h | Join immediate attunement and scheduled removal with interruption handling. | Run the same item through a legal turn, failed release and complete removal. Verify exact charges and one active grant at most. Save event order. |
| 3 | Client lead · W12 · 1–2 h | Combine menu, item sheet and recovery under both actors. | Verify a stale sheet cannot move another actor’s bond and an interrupted release is explained. Save the paired UI and ledger trace. |
| root | Coordinator · W13 · 1–2 h | Compare On and Off with one supported item through action, benefit, ten-minute release, interruption and cold restore. | Require only the agreed timing changes, no bypass of restrictions, no double spend and unchanged legacy behavior. Retain the reviewed timeline. |

## Automation and continuation

Use `quick-attunement` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Check instance and actor combinations | Generate eligibility pairs. Review source exceptions. |
| 2.1–2.3, 2 | Advance many clock boundaries | Use a deterministic clock and compare slot and cost deltas. Review interruption semantics. |
| 3.1–3.3, 3, root | Repeat reload and actor switches | Replay pending receipts with lost replies. Review player explanations. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[Overnight review](../../evidence/production/spells/overnight/attune/receipt.md) · [Bond and timed release](../../evidence/production/spells/overnight/attune-next/receipt.md) · [Independent check](../../evidence/production/spells/overnight/attune-check/receipt.md). [Room action and interruptions](../../evidence/production/spells/overnight/attune-combat/receipt.md). 8/13 checks accepted on the disposable host. Two copies grant and release independently. No eligible House issuer was found. The live rule remains unavailable.
