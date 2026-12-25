# 24 · Suggest the best party member for a skill check

[Priority 5](../../TODO.md) · [Roadmap #24](../../ROADMAP.md#priority-5) · Brain Tree XX · Revision 1 · In progress

**Player outcome.** When a check can be delegated, suggest the strongest eligible party member and let the player choose. Keep personal checks with their original actor. The speaker, party leader and each character’s knowledge remain independent of the roller.

**Shape.** N = 3, M = 2. Three branches isolate eligibility and ranking, the authorized choice and resolution, and the player-facing journey. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[Quality-of-life brief](../bg3-quality-of-life.md) specifies a suggestion and explicit player choice. [DM rules](../../game/dm-rules.js) expose a read-only preview. [House checks](../../campaign/dm-house-events43.cjs) can spend inspiration and other abilities during resolution. Reuse [eligibility checks](../../campaign/dm-house-rooms43.cjs), [skill fixtures](../../tests/production-dm-skills41.cjs) and [journal receipts](../../campaign/session-journal40.cjs). The related [animated dice plan](animated-dice.md) can display an authorized result later. No animation dependency.

**Proposed ranking.** For checks explicitly marked delegable, compare the effective skill modifier available without optional spending. Include applicable passive bonuses and penalties. Display already applicable advantage or disadvantage if permitted. Use it to distinguish equal bonuses, then prefer the current eligible actor on a true tie and label tied candidates equally. The recommendation describes a bonus. Do not predict success. Never use secret DCs, concealed information or a speculative roll to rank. Confirm this policy in 1.3. Unknown, personal, passive, group and saving-throw cases retain their existing behavior.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 21–44 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 21–44 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Check ownership | — | W01 | 1–3 | checked |
| 1.2 | 1 | 2 | Candidate query | 1.1 | W02 | 2–4 | checked |
| 1.3 | 1 | 2 | Read-only ranking | 1.2 | W03 | 2–4 | checked |
| 1 | root | 1 | Reviewed recommendation | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | Authorized offers | 1 | W05 | 2–4 | checked |
| 2.2 | 2 | 2 | Selected resolution | 2.1 | W06 | 3–6 | checked |
| 2.3 | 2 | 2 | Personal outcome and retries | 2.2 | W07 | 2–4 | checked |
| 2 | root | 1 | One authorized result | 2.1 2.2 2.3 | W08 | 1–2 | checked |
| 3.1 | 3 | 2 | Roller picker | 2.1 | W09 | 2–4 | checked |
| 3.2 | 3 | 2 | Prompt recovery | 3.1 2 | W10 | 2–4 | checked |
| 3.3 | 3 | 2 | Two-character journey | 3.2 | W11 | 1–3 | checked |
| 3 | root | 1 | Choice journey | 3.1 3.2 3.3 | W12 | 1–2 | checked |
| root | — | 0 | Accept skill suggestions | 1 2 3 | W13 | 1–2 | checked |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/skill-check-suggestions/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Identify the best eligible roller

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Classify each supported check by initiating context, speaker, whether another actor may act and who may learn its result. | Record delegable, personal, passive, group and unknown examples. Require explicit permission for every delegable case and conservative handling for every unclassified check. | Rules owner using room and skill sources at kickoff. | Prevents changing a personal check. | W01 at kickoff, 1–3 h. | Trace existing handlers and assign a narrow allowlist. Keep required tools, knowledge, presence and attempt limits in the contract. |
| 1.2 | Return only present capable party members independently entitled to attempt this check. | Test separation, incapacitation, prior attempts, missing prerequisites, restricted knowledge and a single eligible member. Save exact eligible sets with zero leaked exclusion reasons. | Host owner using party and action eligibility after 1.1. | A high bonus never grants eligibility. | W02 after 1.1, 2–4 h. | Check the initiating offer, evaluate candidates independently and suppress unnecessary choice when no alternative exists. |
| 1.3 | Compute effective modifiers and a stable recommendation from the authorized set without invoking a live roll. | Compare expertise, penalties, tied bonuses and advantage against hand-calculated cases. Require identical recommendations when only hidden facts change and no random, resource or state changes. Save rank vectors. | Rules owner using DM preview after 1.2. | A trustworthy suggestion costs nothing. | W03 after 1.2, 2–4 h. | Confirm tie policy, derive only free applicable modifiers, compare to independent expectations and withhold ranking if inputs are not safely available. |

### 2 · Commit exactly the chosen check

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Project a small optional list of permitted rollers, safe bonus hints and recommendation beside the original choice. | Compare old and new clients, tampered candidates and an unseen fact substitution. Require no new action for the old reader, no hidden DC or clue and a rejected forged choice. Save redacted payloads. | Transport owner with [host reader](../../campaign/dm-house43.cjs) after 1. | Exposes only a choice the player may make. | W05 after 1, 2–4 h. | Bind candidates to play, actor, revision and check identity. Keep actor IDs internal where possible. |
| 2.2 | Resolve the check on the chosen sheet while preserving the speaker and interaction context. | Choose the recommendation and an eligible alternative in matched fixtures. Require one attempt, proper roller modifiers and costs, no debit to the other actor and unchanged party control. Save event deltas. | Host owner using existing check handlers after 2.1. | The player can overrule the recommendation. | W06 after 2.1, 3–6 h. | Recheck current eligibility and cost, resolve once, apply ordinary failure or success and consume the correct attempt allowance. |
| 2.3 | Apply knowledge to designated witnesses, retain speaker identity and deduplicate the accepted command across replay. | Test hidden clues, stale choices, actor switch, duplicate confirmation and interrupted replies. Save one result, no unauthorized knowledge and no extra charge. | Campaign owner using session receipts and [personal fixtures](../../tests/house-map-personal.cjs) after 2.2. | Changing the roller must not transfer private facts. | W07 after 2.2, 2–4 h. | Separate initiator, performer and witnesses. Revalidate before commit, invalidate changed offers and restore the committed result. |

### 3 · Keep the choice in the player’s hands

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Show the recommendation, allowed alternatives and permitted reason inside the current prompt. | At 320 and 390 px, use a direct tap, label and Back. Require equal costs, preserved focus and speaker, and no command from opening or dismissing the list. Save public views. | UI owner using [session controls](../../game/session-ui.js) after 2.1. | A suggestion must not select or roll automatically. | W09 after 2.1, 2–4 h. | Label the current roller and best bonus, explain ties and use the original prompt when no meaningful choice exists. |
| 3.2 | Reconcile picker state with fresh offers after cancellation, changed party conditions, disconnection and reopen. | Withdraw the preferred roller before commit. Require a refreshed choice or clear refusal, no substitution and no stale reroll. Save command counts and recovery states. | Client owner with [paired connection](../../game/zero-link44.js) after 3.1 and 2. | Protects deliberate player choices. | W10 after 3.1 and 2, 2–4 h. | Invalidate stale options, preserve the context on return, resume the confirmed result and fall back to ordinary checks on legacy clients. |
| 3.3 | Exercise a shared investigation, a personal conversation and an unavailable companion in one disposable story. | Compare visible evidence, selected character, check ownership and speaker before and after each choice. Require no suggestion for the personal case and one correctly attributed shared roll. Save filtered traces. | QA using public skill fixtures after 3.2. | Tests the intended experience across entry paths. | W11 after 3.2, 1–3 h. | Run recommendation and override branches, vary hidden information, reload and compare each actor’s permitted view. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Rules lead · W04 · 1–2 h | Join ownership, candidate filtering and read-only scoring into a single query. | Prove no choice on personal checks and the highest eligible bonus on shared checks. Save known-answer and privacy comparisons. |
| 2 | Host lead · W08 · 1–2 h | Combine offer, selection, resolution and witness filtering against a shared check. | Compare each character’s history and visible outcome through retry and reload. Require one legitimate attempt without an implicit actor switch. Save journal differences. |
| 3 | Client lead · W12 · 1–2 h | Combine picker, reconnect and two-character evidence in the assembled UI. | Verify correct labels, tie handling and refusal without abandoning the initiating panel. Record the comparison at both widths. |
| root | Coordinator · W13 · 1–2 h | Compare recommended, overridden, personal and stale cases against the original reader. | Require accurate eligible ranking, an explicit choice, one authorized resolution, unchanged speaker and no knowledge leakage. Record independent acceptance. |

## Automation and continuation

Use `skill-check-suggestions` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Compare eligibility and modifiers | Generate candidate permutations with known answers. Review which checks allow delegation. |
| 2.1–2.3, 2 | Replay receipt and witness checks | Diff actor-specific journals across retries. Keep knowledge policy under review. |
| 3.1–3.3, 3, root | Repeat picker journeys | Drive both widths from the same offers. Review clarity of explanations and ties. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[Overnight review](../../evidence/production/spells/overnight/suggestions/receipt.md). [Final review](../../evidence/production/spells/overnight/suggestions-final/receipt.md). 13/13 checks accepted. One shared attempt by the selected character from a known threshold or its label, preserving personal outcomes and speaker. Only supported shared physical checks qualify.
