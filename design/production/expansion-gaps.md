# Which other expansion books have gaps?

[Priority 4 · #23](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · Planning only

Produce a source-backed shortlist for deciding which additional books merit work under the 2014 campaign rules. Start with Fizban’s Treasury of Dragons and Mordenkainen Presents: Monsters of the Multiverse. Keep the outcome a review. No new content, imports, permissions or gameplay.

**Existing inputs.** [Spell publication review](../../evidence/production/spells/1.1/register.md), [source registry](../../campaign/dm-spell-sources.json), [character engines](character-engines.md) and [feat evidence](../../campaign/character-build/feats/receipt.md). The publication inventory supplies candidate labels. Its spell disposition cannot establish coverage in other categories.

**Proposed contract.** Use one row per publication, edition, category and canonical option. Record provenance, source access, alias or revision, existing implementation, evidence level, missing dependency and recommendation. Group reprints without erasing changed prerequisites or effects. Cross-reference Xanathar and Tasha under [#21](xanathars-guide.md) and [#22](tashas-cauldron.md). Separate 2024-only and unresolved material. Restrict source detail to authorized local records. Publish only permitted metadata and counts.

**First acceptance case.** For each named book, trace one player option and one nonspell category from publication to source evidence, catalog status and recommendation. A missing authorized source must yield an explicit unknown. Show a reprint next to its earlier version and count shared implementation work once.

## Schedule

N = 2 and M = 2. The first branch delivers a scoped source inventory and the second delivers a ranked gap report. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Book register | — | W01 | 2–4 | checked |
| 1.2 | 1 | 2 | Coverage inventory | 1.1 | W02 | 5–12 | planned |
| 1 | root | 1 | A scoped source inventory | 1.1, 1.2 | W03 | 1–2 | planned |
| 2.1 | 2 | 2 | Gap analysis | 1 | W04 | 4–8 | planned |
| 2.2 | 2 | 2 | Decision shortlist | 2.1 | W05 | 2–4 | planned |
| 2 | root | 1 | A ranked gap report | 2.1, 2.2 | W06 | 1–2 | planned |
| root | — | 0 | Review ready for decision | 1, 2 | W07 | 1–3 | planned |

**Uncorrected estimate** of 16–35 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Reconcile distinct expansion books, alternate labels and collections against the existing register. | Every candidate has a unique edition key and a disposition of review, existing plan, excluded or unresolved. Save counts and explicit reasons for both named books. | Source reviewer uses the prior index, pinned citations and local inventory. | Sets a defensible comparison boundary. | W01 after kickoff | Reconcile names and revisions, isolate related titles and record missing sources. |
| 1.2 | Map available player options, monsters, items and campaign tools by category, including nonspell content. | For each category distinguish verified presence, verified absence, unknown and outside scope. Require source pointers for positive or negative claims. Save private crosswalk and redacted totals. | Content reviewer uses 1.1 and authorized local evidence. Provisional book access is resolved by the register, with inaccessible categories explicitly unknown. | Avoids treating a missing spell row as an empty book. | W02 after 1.1 | Read category indexes, compare both named books first, then apply the same bounded review to other candidates. |
| 2.1 | Compare the source inventory to actual catalog entries, runtime handlers, UI, saves and tests. | Trace one known implementation, one partial entry and one unresolved source. Require distinct labels for preview, registered and playable coverage. Save discrepancies by edition. | Systems reviewer uses branch 1 and current module receipts. | Identifies work that changes play. | W04 after 1 | Check feature identities, identify replacements and link gaps to reusable engines. |
| 2.2 | Rank unique gaps by current campaign relevance, dependency readiness and remaining effort. | Each recommendation cites an evidence row and states the proposed first playable case or reason to defer. Both named books receive explicit outcomes. Save a short comparison. | Planner uses 2.1 and current priority boundaries. | Gives Joey a concrete choice about future scope. | W05 after 2.1 | Separate unknowns, remove duplicate ownership and summarize likely benefits and dependencies. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Source lead | W03 | Reconcile all dispositions and category counts with the frozen candidate set. | No double-counted reprints or unverified absences. Save a reconciliation table. |
| 2 | Planning lead | W06 | Join each recommendation to a technical gap and a source-backed category. | Every high-ranked gap is traceable and excluded work remains separate. Save the ranked list. |
| root | Independent reviewer | W07 | Trace both named books from register to shortlist and spot-check a reprint across editions. | Evidence supports the dispositions, unresolved access is visible and no recommendation changes the backlog automatically. Save a redacted decision brief. |

## Automation opportunities

- **1.1** Join publication aliases and detect duplicate edition keys.
- **1.2** Generate category rows and flag missing source pointers.
- **1** Check identity and totals automatically.
- **2.1** Match canonical IDs to available receipts without auto-approving behavior.
- **2.2** Group related gaps by missing engine capability.
- **2** Detect orphaned recommendations.
- **root** Generate the public summary from reviewed columns only.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

All seven nodes are planned. No execution evidence yet. On authorization reconcile sources and ownership, then start 1.1. Use only necessary offline checks with synthetic or disposable inputs. Preserve real saves. No live providers or release work. Keep restricted evidence private. Link redacted results under `evidence/production/expansion-gaps/` by task ID here. Record actual effort, waits, elapsed time, unresolved dependency and next action at each handoff. Reopen only affected checks when an input changes.

[Register review](../../evidence/production/spells/overnight/expansion-review/receipt.md) reconciled 179 labels. Unknown source categories remain open.
