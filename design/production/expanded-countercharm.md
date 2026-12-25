# Expanded Countercharm

[Priority 4 · #18](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

Give eligible Bards and Paladins an optional one-action way to end both Frightened and Charmed within 30 feet. Preserve ordinary rules when disabled. Unlock level and recipients remain open decisions.

**Existing inputs.** [Rule catalog](optional-rules.md#rule-catalog), [class combat](../../game/creator-combat43.js), [tactics](../../game/tactics.js), [room powers](../../campaign/session-powers43.cjs). Existing fey status handling is one candidate source. Other explicit condition stores need reconciliation.

**Proposed contract.** Provisional for 1.1 review only. Compare party including self versus all creatures, unlock by class level versus a common level, required sight or hearing, blockers and empty-target behavior. Record class-specific choices and whether this supplements or replaces an existing action. Do not infer a decision from a default. Range uses authoritative effect distance including the boundary. [Diagonal movement](five-foot-diagonals.md) must not silently change a condition’s range. Bind the offer to actor, rules version and current state.

**Activation boundary.** [Optional rules](optional-rules.md) currently stores a preference only. Bind gameplay to an explicitly enabled, versioned campaign rule. Preserve previous histories and the disabled path. Resolve older saved preferences before enabling effects. Existing preferences alone do not authorize a retroactive change.

**First acceptance case.** Put one approved recipient with both conditions at 30 feet and another at 35 feet. Give the nearer one a separate unrelated status. On a successful action only the two approved conditions disappear from the nearer recipient. Apply a new source on the next turn to prove the action grants no immunity.

## Schedule

N = 2 and M = 2. The first branch delivers an approved condition rule and the second delivers a recoverable action. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Eligibility decision | — | W01 | 2–4 | checked |
| 1.2 | 1 | 2 | Condition transition | 1.1 | W02 | 5–10 | checked |
| 1 | root | 1 | An approved condition rule | 1.1, 1.2 | W03 | 2–4 | checked |
| 2.1 | 2 | 2 | Consistent action | 1 | W04 | 3–6 | checked |
| 2.2 | 2 | 2 | Persistence | 2.1 | W05 | 3–6 | planned |
| 2 | root | 1 | A recoverable action | 2.1, 2.2 | W06 | 2–3 | planned |
| root | — | 0 | Countercharm accepted | 1, 2 | W07 | 2–4 | planned |

**Uncorrected estimate** of 19–37 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Produce a decision table for the unresolved options and all sources of both conditions. | Enumerate below, at and above each proposed unlock, ally, self, neutral and hostile cases. Every row must have an evidenced decision or named unresolved question. Save table and approval state. | Rules designer uses the rule catalog and class handlers. Provisional choices require Joey’s ruling if no prior decision exists. | Defines who can remove what before spending an action. | W01 after kickoff | Inspect existing permissions, prepare alternative outcomes and isolate questions. Gate 1.2 on an approved policy. |
| 1.2 | Implement one eligible action removing all approved instances of both conditions and their restrictions. | Test inside, exactly 30 feet and beyond, separate and stacked sources, unrelated statuses, wrong class and no action. Require only eligible effects removed, one cost on success and none on refusal. Save state diffs. | Rules owner uses approved 1.1 decisions and actual condition adapters. | Stops an icon disappearing while its restriction remains. | W02 after 1.1 | Enumerate affected instances, clear source links safely and recalculate legal moves and targets. |
| 2.1 | Expose the same eligible offer and cost on supported tactical and room surfaces. | Compare actor switches, disabled rule, a stale offer and hidden recipients at two phone widths. No invented recipient or count. Require one commit per accepted tap. Save trace. | Client owner uses branch 1 and existing action menus. | Makes the action understandable without giving away unseen creatures. | W04 after 1 | Show disclosed scope, bind one ordinary command and recheck current eligibility. |
| 2.2 | Carry resolved condition removals across turns, encounter exit and resume. | Replay an accepted action twice, then restore and compare against uninterrupted play. No extra cost, resurrected old status or permanent immunity to a fresh source. Save journal diff. | Session owner uses 2.1 and disposable encounters. | Keeps the action correct after returning to exploration. | W05 after 2.1 | Commit once, cross the encounter boundary, restore and apply a fresh source. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Rules lead | W03 | Compare policy rows against resulting permissions and condition transitions. | All approved examples match and no unresolved branch is enabled. Save a decision crosswalk. |
| 2 | Client lead | W06 | Replay one party switch and condition clear through the client and restored host. | Costs, visible text and legal actions agree after the transition. Save one redacted transcript. |
| root | Reviewer | W07 | Compare both classes with an unaffected control class and a disabled campaign. | Each approved unlock and recipient rule passes at the range boundary. Record independent decisions and rule version. |

## Automation opportunities

- **1.1** Generate boundary fixtures for each policy without enabling one.
- **1.2** Diff affected and untouched conditions by source.
- **1** Flag unreviewed policy rows.
- **2.1** Compare all entry points against the same offer.
- **2.2** Exercise duplicate and cold replay from one fixture.
- **2** Compare before and after offer sets.
- **root** Map fixture results to approval rows.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/countercharm/receipt.md). 4/7 checks accepted. The optional level 6 action passed in isolation. Finish the encounter transition and controls in an eligible campaign.
