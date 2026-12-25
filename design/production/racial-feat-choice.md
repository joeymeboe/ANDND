# One additional racial feat at creation

[Priority 4 · #15](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

When enabled, let each eligible party member choose one additional racial feat. Skip an empty list. No substitute feat, automatic pick or loss of a normal feat slot.

**Existing inputs.** [Engine 3.2.3](character-engines.md#3--feat-builder), [feat checks](../../campaign/character-build/feats/receipt.md), [creator](death-house/creator.md) and [optional rule catalog](optional-rules.md#rule-catalog). Desktop eligibility already has preview evidence.

**Proposed contract.** Use racialFeat at creation only. Pass the pinned source set, lineage and sublineage, current base choices, acquired feats and prerequisites into the same feat evaluator. Recompute without the candidate’s own grants. Store one provenance-tagged award per eligible actor and rules revision. [#21](xanathars-guide.md) owns Xanathar coverage and [#20](nieb-feats.md) owns replacements. This plan consumes approved definitions from any supported source.

**Activation boundary.** [Optional rules](optional-rules.md) currently stores a preference only. Bind gameplay to an explicitly enabled, versioned campaign rule. Preserve previous histories and the disabled path. Resolve older saved preferences before enabling effects. Existing preferences alone do not authorize a retroactive change.

**First acceptance case.** Use a reviewed feat with a sublineage prerequisite. Select it, change only the first member to a nonqualifying lineage and switch seats twice. The stale feat and its dependent grant must disappear. An empty pool adds no extra prompt. Repeat with the rule off to establish the baseline.

## Schedule

N = 2 and M = 2. The first branch delivers one valid racial award and the second delivers creation and replay. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Eligible choices | — | W01 | 3–6 | planned |
| 1.2 | 1 | 2 | Award validation | 1.1 | W02 | 4–8 | checked |
| 1 | root | 1 | One valid racial award | 1.1, 1.2 | W03 | 1–3 | planned |
| 2.1 | 2 | 2 | Creator selection | 1 | W04 | 3–6 | checked |
| 2.2 | 2 | 2 | Saved effects | 2.1 | W05 | 4–8 | planned |
| 2 | root | 1 | Creation and replay | 2.1, 2.2 | W06 | 2–4 | planned |
| root | — | 0 | Creation bonus accepted | 1, 2 | W07 | 2–4 | planned |

**Uncorrected estimate** of 19–39 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Return ordered eligible IDs, follow-up options and exclusion reasons from the feat evaluator. | Compare qualifying, wrong lineage, unmet ability, illegal duplicate, disabled source and empty lists. Require exact expected IDs and no silent substitute. Record the matrix. | Rules owner uses approved feat fixtures and lineage exports. | Bounds the bonus to valid choices. | W01 after kickoff | Reconcile prior previews, classify supported racial entries and exercise negative pairs. |
| 1.2 | Validate a separate per-actor creation award and its dependent picks at final build. | Try zero, one and two choices when required, plus stale lineage and no candidate. Accept exactly one complete award or skip an empty pool. Record grant and normal-slot differences. | Rules owner uses 1.1 and existing party validation. | Prevents duplicate grants or an unusable character. | W02 after 1.1 | Recompute candidates, reject stale IDs, resolve required picks and tag derived effects. |
| 2.1 | Show an additional choice only when required for the active member. Explain prerequisites and invalidation. | Switch party members and ancestry, then Back. Only invalid dependent picks clear. Empty pools proceed with no prompt. Save a two-slot walkthrough. | UI owner uses branch 1 and [creator UI](../../game/creator-ui.js). | Lets the player choose without blocking ineligible characters. | W04 after 1 | Render eligible options, collect subchoices and show the resulting character changes. |
| 2.2 | Persist the locked creation choice and restore its approved effects exactly once. | Compare uninterrupted and restored starts, level gain and a legacy save. Require equal grants per actor, no retroactive choice and no duplicated modifiers. Save sanitized diffs. | Session owner uses 2.1 and existing build replay. | Carries the award through progression. | W05 after 2.1 | Validate on host, commit with source pin, restore, advance and compare. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Rules lead | W03 | Join eligibility and grant evaluation for two different lineages. | Only the intended eligible actor receives one extra award. Save independent expected grants. |
| 2 | Creator lead | W06 | Create mixed eligible and ineligible parties and reopen each draft and campaign. | The final review, saved IDs and active effects agree for both seats. Save fixture receipts. |
| root | Reviewer | W07 | Compare the integrated campaign with the disabled rule and a previous edition. | At least one real supported choice works end to end and all skip paths are clean. If no approved option exists, hold positive acceptance for a reviewed source. Record source coverage. |

## Automation opportunities

- **1.1** Generate prerequisite boundary pairs from approved entries.
- **1.2** Compare normal and bonus grant ledgers.
- **1** Cross-check the award count against eligible pools.
- **2.1** Exercise draft changes for both slots.
- **2.2** Diff derived stats and resources by grant origin.
- **2** Reuse one party trace for draft and save comparisons.
- **root** Flag options missing positive evidence.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/racial/receipt.md). 2/7 checks accepted. Wood Elf Magic is optional at creation. Finish the other source options and remaining spell effects.
