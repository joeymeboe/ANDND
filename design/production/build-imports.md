# Import character builds from other apps

[Priority 5 · #29](../../TODO.md#priority-5) · [Requirements](../../ROADMAP.md#priority-5) · Brain Tree XX · Revision 1 · First verified adapter in 0.66

Open a compatible local export in the existing creator. Review what matches, resolve required gaps and save a new build only after explicit acceptance. Preserve the prior draft and existing characters on every failure.

**Existing inputs.** [Format research and first mapping](character-imports41.md), [creator contract](creator41.md), [character schedule](01.md#continuation), [creator UI](../../game/creator-ui.js) and [Android file flow](../../android/src/io/joey/briarwick/AreaDocuments.java). Research identified Foundry 12 dnd5e 3.3.1 JSON as a first candidate. Sample verification is still required.

**Import contract.** Use versioned local adapters. Every field maps to matched, needs review or unsupported, with provenance and a reason. Recognize Pathbuilder 2e as a different ruleset, never translate mechanics or fetch a lookup ID. Leave PDF totals, unknown bundles and mixed editions outside automatic conversion until independently verified. Never execute formulas, install content, follow URLs or persist raw exports. Derive totals from current approved rules.

**Estimate boundary.** The first adapter is provisional until sample access and version evidence are established. Additional formats require their own evidence and revised effort. Unknown acquisition waits are excluded.

**First acceptance case.** Start with the [researched field mapping](character-imports41.md#first-5e-mapping). Compare a verified Fighter and Wizard export to manual picks, including prepared spells. A Pathfinder export, a numeric lookup ID and an unknown edition must never populate 5e mechanics. If the input lacks base scores, show the unresolved choice instead of subtracting guessed modifiers.

## Schedule

N = 2 and M = 2. The first branch delivers a verified import adapter and the second delivers a reviewed new character. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Format evidence | — | W01 | 3–7 | checked |
| 1.2 | 1 | 2 | Local parser | 1.1 | W02 | 5–12 | checked |
| 1 | root | 1 | A verified import adapter | 1.1, 1.2 | W03 | 2–4 | checked |
| 2.1 | 2 | 2 | Review and resolve | 1 | W04 | 5–10 | checked |
| 2.2 | 2 | 2 | Validated new build | 2.1 | W05 | 4–9 | checked |
| 2 | root | 1 | A reviewed new character | 2.1, 2.2 | W06 | 2–4 | checked |
| root | — | 0 | Compatible import accepted | 1, 2 | W07 | 2–5 | checked |

**Uncorrected estimate** of 23–51 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Collect permitted disposable sample exports with exact application, format, system and edition identifiers. Produce an allowlist. | Verify one supported martial and caster candidate against real sample envelopes and identify Pathfinder, mixed editions and unknown versions. Save a redacted compatibility matrix. | Import owner uses prior research and authorized samples. Provisional sample access requires a genuine export before accepting a format. | Keeps unrelated game systems out of 5e mechanics. | W01 after kickoff | Inventory available exports, mark unverified formats and derive minimal original fixtures. |
| 1.2 | Produce bounded data-only parsing and field-level mapping to creator choices. | Test invalid shape, oversized input, nested payloads, duplicate bonuses, missing references, multiclass and executable content. Require safe refusal or explicit unresolved fields, zero external requests and no saved change. Save classification diffs. | Adapter owner uses 1.1 and verified field schemas. Select input size and depth caps from accepted samples before enabling. | Prevents unsafe or guessed character data. | W02 after 1.1 | Validate format and limits, retain only allowed fields, map source IDs and flag missing packs. |
| 2.1 | Add a local file entry and a preview showing mapped selections, unsupported features and necessary replacements. | At narrow width cancel, reselect, correct a missing choice and leave one unresolved. Require original draft retention on cancel and zero saves with required gaps. Save a review trace. | Creator owner uses branch 1 and the ordinary creator validation path. | Lets players correct incomplete exports before committing. | W04 after 1 | Stage one selected actor, display reasons, apply choices locally and recompute differences. |
| 2.2 | Revalidate the proposed character and companion on the host and create a separate saved build. | Compare against manual creation including base scores, level, health, equipment and spells. Require no duplicated bonuses, one save after retry and intact original after restart. Save normalized differences. | Session owner uses 2.1 and standard party build routines. | Makes accepted builds playable through the same rules. | W05 after 2.1 | Resolve catalog revisions, reject stale or missing choices, authorize creation and reopen. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Import lead | W03 | Run the eligible sample corpus through format detection and parsing. | Every admitted option maps back to a verified field. Unknown files cannot create drafts. Save format-specific evidence or hold until real samples exist. |
| 2 | Creator lead | W06 | Connect preview resolutions to the validated party save for both slots. | The saved review matches the confirmed choices, cancel is harmless and the source file is absent from the save. Record a round trip. |
| root | Reviewer | W07 | Compare each verified format to manual play and repeat a cross-ruleset refusal in the assembled client. | Require a supported end-to-end import and explicit unsupported cases. Record scope and route results back to #01 W10. No format is advertised from research alone. |

## Automation opportunities

- **1.1** Compare observed field paths and version tags.
- **1.2** Generate malformed copies from minimal fixtures.
- **1** Generate coverage by version and field.
- **2.1** Drive review screens from the same field matrix.
- **2.2** Compare imported and manually selected builds with identical inputs.
- **2** Diff preview choices against restored selections.
- **root** Publish a compatibility table from reviewed fixture results.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/import-source/receipt.md). [Final review](../../evidence/production/spells/overnight/import-source/receipt.md). 7/7 checks accepted. The first adapter accepts level 1 Human Fighter (Soldier) and Wizard (Acolyte) from Brainstorm Club, schema 2, 2014. Unsupported documents leave drafts untouched. The [assembled comparison](../../evidence/production/spells/overnight/release66.md) also refused a cross-system build. Other formats require their own adapter.
