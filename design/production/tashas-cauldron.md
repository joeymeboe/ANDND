# Tasha’s Cauldron of Everything for the 2014 rules

[Backlog #22 · Priority 4](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · December 15, 2026 · Planning only

**Outcome.** Identify every applicable option in the approved source, make each optional feature independently traceable and usable under its 2014 prerequisites, and preserve earlier rules. A player can see which option adds to or replaces an existing feature. Disabling one leaves unrelated options alone. A source listing or editor preview does not establish a playable effect.

**Why four branches.** Separate source reconciliation, rule compilation, playable effects and compatibility. Each has four independently verifiable outputs. [Character engine evidence](../../evidence/production/character-engines/v1/receipt.md) includes held rows and limited previews. [Five TCE feat previews](../../campaign/character-build/feats/receipt.md) and [spell sources](../../evidence/production/spells/1.1/register.md) are initial evidence, not a count of the book. [Character engines](character-engines.md) and [spells](spells.md) retain ownership of shared mechanics. [Xanathar’s Guide](xanathars-guide.md) and [other books](expansion-gaps.md) have separate inventories. Where sources overlap, keep a shared identity and preserve any rule differences by revision.

**Proposed scope.** Use the authorized edition and errata at kickoff. Include all game-relevant entries in the inventory. Separate player options from optional DM procedures, setting material, reprints and prose. W4 records a reason and next owner for every disposition. Prioritize the existing campaign and supported levels, without granting unearned advancement or enabling travel. Higher-level and unsupported mechanics remain explicit gaps. Do not declare full coverage while required entries, source access or disputed scope remain unresolved.

**Interface.** Each private row records canonical option, distinct feature ID, source location and digest, 2014 revision, parent, eligible level, prerequisites, replaces or augments relation, conflicts, picks, effects and evidence. The campaign authorizes an immutable set of feature IDs. The host evaluates a particular actor and opportunity, returns permitted choices and reasons, then validates and commits only an explicit legal selection. Bind the result to the save. Export only approved metadata and aggregates.

**Estimate basis.** W1–W5 inventory the approved material. W6–W15 price one representative implementation batch across the named families. Repeat those windows only for unmet rows, keeping individual receipts, then run W16–W21 on the complete candidate. Total book effort is provisional until W5 counts new mechanic families. Record missing source sections and exact resumption conditions. Do not extrapolate from spell counts alone.

## Execution schedule

N = 4 and M = 2. All 16 SMART tasks and 5 integrations are expanded (21 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **83–183 hours**, including **13–28 hours** for integration. The checkpoint through W10 accounts for **40–84 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Establish edition and source coverage | — | W1 | 3–6 | planned | — |
| 1.2 | 1 | 2 | Index individual options | 1.1 | W2 | 5–10 | planned | — |
| 1.3 | 1 | 2 | Reconcile existing support | 1.2 | W3 | 3–7 | planned | — |
| 1.4 | 1 | 2 | Specify selection and replacement rules | 1.2 1.3 | W4 | 4–8 | planned | — |
| 1 | root | 1 | Freeze the 2014 feature register | 1.1 1.2 1.3 1.4 | W5 | 2–4 | planned | — |
| 2.1 | 2 | 2 | Resolve independent campaign permissions | 1 | W6 | 3–6 | planned | — |
| 2.2 | 2 | 2 | Compile class choices and substitutions | 2.1 | W7 | 7–15 | planned | — |
| 2.3 | 2 | 2 | Compile origin and feat options | 2.1 | W8 | 5–10 | planned | — |
| 2.4 | 2 | 2 | Resolve spell and item grants | 2.1 2.2 | W9 | 5–12 | planned | — |
| 2 | root | 1 | Assemble a selectable batch | 2.1 2.2 2.3 2.4 | W10 | 3–6 | planned | — |
| 3.1 | 3 | 2 | Apply passive and derived effects | 2 | W11 | 5–10 | planned | — |
| 3.2 | 3 | 2 | Resolve active abilities and reactions | 2 | W12 | 7–16 | planned | — |
| 3.3 | 3 | 2 | Resolve ongoing effects and recovery | 3.1 3.2 | W13 | 5–12 | planned | — |
| 3.4 | 3 | 2 | Validate non-character procedures | 1 2 | W14 | 4–10 | planned | — |
| 3 | root | 1 | Verify gameplay by feature ID | 3.1 3.2 3.3 3.4 | W15 | 3–7 | planned | — |
| 4.1 | 4 | 2 | Expose source and selection on the phone | 2 3 | W16 | 4–9 | planned | — |
| 4.2 | 4 | 2 | Preserve existing campaigns and saves | 2 3 | W17 | 4–9 | planned | — |
| 4.3 | 4 | 2 | Test interactions with the base rules | 3 4.1 4.2 | W18 | 4–10 | planned | — |
| 4.4 | 4 | 2 | Close the coverage ledger | 1 4.3 | W19 | 2–5 | planned | — |
| 4 | root | 1 | Join compatible player-facing coverage | 4.1 4.2 4.3 4.4 | W20 | 2–5 | planned | — |
| root | — | 0 | Accept the reviewed expansion | 1 2 3 4 | W21 | 3–6 | planned | — |

## Work records

### 1.1 · Establish edition and source coverage

- **Specific** — Create a private section ledger distinguishing 2014 material, corrections, reprints, missing pages and incompatible versions.
- **Measurable** — Compare available sections with the approved contents list. Require a disposition and locator for each, with no silent missing range. Record coverage counts and missing inputs.
- **Achievable** — Source owner using authorized local references and [the spell index](../../campaign/dm-spell-sources.json). No prerequisites.
- **Relevant** — The original set must be known before judging completeness.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours including verification.
- **Execution** — Check source identities and locators, flag gaps where no authorized reference exists and withhold disputed text from conversion.

### 1.2 · Index individual options

- **Specific** — Assign stable feature IDs within class, subclass, origin, feat, spell, item and other applicable procedure families.
- **Measurable** — Require uniqueness and full section reconciliation. Split independently selectable siblings even if printed together. Save per-family counts and collisions.
- **Achievable** — Rules reviewer using the edition ledger and [builder contract](../../campaign/character-build/contract.md). Requires 1.1.
- **Relevant** — A single book switch would obscure individual rules and eligibility.
- **Time-bound** — W2, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Separate mandatory children from opt-in benefits and preserve dependencies, choice groups and exclusions.

### 1.3 · Reconcile existing support

- **Specific** — Map each option to an existing implementation, limited adapter, held entry or missing engine behavior.
- **Measurable** — Sample the five feat previews and spell-only subclass references. Require a trace to actual evidence for every claimed behavior and no automatic promotion from a name match. Capture the gap list.
- **Achievable** — Catalog owner using [review rows](../../evidence/production/character-engines/v1/review.csv), spells and feats. Requires 1.2.
- **Relevant** — Directs effort to missing playability and prevents duplicate grants.
- **Time-bound** — W3, after prerequisites clear. Allow 3–7 active hours including verification.
- **Execution** — Match by source and semantics. Compare reprints and corrected text privately, preserving distinct revisions where rules differ.

### 1.4 · Specify selection and replacement rules

- **Specific** — Derive eligibility, level, parent, replaces, augments and exclusion relationships. Specify treatment for other campaign procedures and record uncertain interpretations.
- **Measurable** — Validate one replacement, one addition, a conflict and a disabled source. Require every row assigned, no dangling parent, no cycle and no undocumented prerequisite. Save the rule graph summary.
- **Achievable** — Rules owner using [2014 engine work](02.md) and source evidence. Requires 1.2, 1.3.
- **Relevant** — Keeps original rules effective when an option is absent.
- **Time-bound** — W4, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Define an independent expected result for each family. Hold an unresolved comparison with its required reference and identify any scope question.

## 1 · Freeze the 2014 feature register

**Integration** — Source lead in W5. Allow 2–4 active hours. Requires 1.1, 1.2, 1.3, 1.4. Join the edition ledger, IDs, existing evidence and rule relationships. Select disjoint batches by engine need and estimate remaining work.

**Acceptance** — Pass when every indexed row has an owner and disposition, no duplicate revision is silently merged and each released batch has reviewed inputs. Archive the inventory digest, unknowns and remaining counts.

### 2.1 · Resolve independent campaign permissions

- **Specific** — Implement a host resolver for enabled feature IDs, prerequisites and conflicts with explicit absence behavior.
- **Measurable** — Turn one option on and off while a sibling remains enabled. Require no change to unrelated grants and reject unknown IDs, wrong editions and conflicting selections. Save permitted-set differences.
- **Achievable** — Policy owner using the register and [engine](../../campaign/character-build/engine.cjs). Requires 1.
- **Relevant** — Preserves feature-by-feature control under the 2014 baseline.
- **Time-bound** — W6, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Resolve prerequisites in order and validate all host facts independently of phone selections.

### 2.2 · Compile class choices and substitutions

- **Specific** — Produce class and subclass progression entries for reviewed features, including resources, replacement levels and valid choices.
- **Measurable** — Compare below, at and above each tested unlock, including a held parent and a repeated acquisition. Require one intended benefit and no simultaneous replaced feature. Record progression deltas.
- **Achievable** — Class owner using [class sources](../../campaign/character-build/classes/receipt.md) and [growth](../../game/creator-growth43.js). Requires 2.1.
- **Relevant** — A class option must work at its actual level without rewriting lower levels.
- **Time-bound** — W7, after prerequisites clear. Allow 7–15 active hours including verification.
- **Execution** — Prove a class with a reviewed parent first. Implement missing parent semantics before enabling children and keep unsupported levels unavailable.

### 2.3 · Compile origin and feat options

- **Specific** — Compile eligible origin adjustments and feat choices with budgets, prerequisite checks and conflict handling.
- **Measurable** — Exercise both party slots with a legal selection, illegal duplicate, missed requirement and an edited prerequisite. Require source-correct derived values and no repeated award. Save normalized sheet differences.
- **Achievable** — Creator owner using [lineage review](../../campaign/character-build/races/receipt.md) and feat previews. Requires 2.1.
- **Relevant** — Maintains legal combinations when choices alter earlier assumptions.
- **Time-bound** — W8, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Recompute dependencies from the trusted draft. Remove invalidated grants on edit and recheck the final selection.

### 2.4 · Resolve spell and item grants

- **Specific** — Bind relevant lists, equipment requirements and acquisition methods to canonical providers, keeping learning and actual use separate.
- **Measurable** — Compare allowed and excluded classes, alternate acquisition routes and missing required equipment. Require no duplicate spell, free preparation or item effect from catalog membership. Record grant provenance totals.
- **Achievable** — Content owner using [spell grants](../../campaign/dm-spell-grants.json) and [gear](../../game/creator-gear.js). Requires 2.1, 2.2.
- **Relevant** — Expanded lists must respect the original casting and equipment model.
- **Time-bound** — W9, after prerequisites clear. Allow 5–12 active hours including verification.
- **Execution** — Join verified source rows to existing routes. Add missing grants under their proper method and hold unsupported mechanics.

## 2 · Assemble a selectable batch

**Integration** — Builder lead in W10. Allow 3–6 active hours. Requires 2.1, 2.2, 2.3, 2.4. Join the feature policy and three option adapters into one immutable catalog for the current batch.

**Acceptance** — Pass when the offered set matches the independently derived eligible set for both actors, including disabled and conflicting options. Save the catalog digest and all unsupported rows.

### 3.1 · Apply passive and derived effects

- **Specific** — Implement conditional modifiers, proficiencies and derived values with explicit stacking and removal behavior.
- **Measurable** — Test each passive before and after activation, condition loss and restore. Require the predicted stat delta once, with no residual after removal. Save a modifier comparison.
- **Achievable** — Rules owner using [creator rules](../../game/creator-rules.js) and trusted sheets. Requires 2.
- **Relevant** — A listed benefit must influence the intended check or sheet value.
- **Time-bound** — W11, after prerequisites clear. Allow 5–10 active hours including verification.
- **Execution** — Use one calculation path for preview and resolution. Isolate replacements from additive modifiers and compare with base behavior.

### 3.2 · Resolve active abilities and reactions

- **Specific** — Implement reviewed action, target, save, timing, reaction and resource behavior for enabled features.
- **Measurable** — For each distinct mechanic compare an eligible use, invalid target, declined reaction where relevant and exhausted use. Require exact action and resource costs with no duplicate effect. Capture event deltas.
- **Achievable** — Combat owner using [tactics](../../game/tactics.js) and [combat adapters](../../game/creator-combat43.js). Requires 2.
- **Relevant** — Character options need actual in-play effects beyond the editor.
- **Time-bound** — W12, after prerequisites clear. Allow 7–16 active hours including verification.
- **Execution** — Route through existing host actions, binding eligibility and effect to the same feature ID. Prove one new primitive before applying it elsewhere.

### 3.3 · Resolve ongoing effects and recovery

- **Specific** — Preserve effects, associated entities, uses and recharge through elapsed time, combat entry, withdrawal and authorized rest where applicable.
- **Measurable** — Compare uninterrupted and restored play at activation, expiry and recovery. Require one owner, exact remaining duration and no unearned refresh or duplicate companion. Save lifecycle snapshots.
- **Achievable** — Lifecycle owner using [session powers](../../campaign/session-powers43.cjs) and [combat handoff](../../campaign/dm-house-lifecycle43.cjs). Requires 3.1, 3.2.
- **Relevant** — An optional effect must obey the same world clock and resource rules as other features.
- **Time-bound** — W13, after prerequisites clear. Allow 5–12 active hours including verification.
- **Execution** — Classify lifetime per effect, implement the appropriate transition and keep unsupported transitions explicitly held.

### 3.4 · Validate non-character procedures

- **Specific** — Implement applicable optional procedures outside the character sheet through their own approved triggers. Give every other row an evidence-backed disposition.
- **Measurable** — Compare enabled and disabled triggers, a missing prerequisite and a replayed event. Require only approved changes with correct audiences. If no applicable procedure exists, require independent source reconciliation. Record cases or exclusions.
- **Achievable** — Campaign owner using the source ledger, [rules plan](02.md) and disposable scene fixtures. Requires 1, 2.
- **Relevant** — Prevents a creator-only pass from being mistaken for book coverage.
- **Time-bound** — W14, after prerequisites clear. Allow 4–10 active hours including verification.
- **Execution** — Start with reusable procedures in public scenes. Require an authorized mapping before attaching anything to a private campaign. Record held mechanisms.

## 3 · Verify gameplay by feature ID

**Integration** — Rules lead in W15. Allow 3–7 active hours. Requires 3.1, 3.2, 3.3, 3.4. Run the batch through the same public character and campaign fixtures with optional features independent, combined and absent.

**Acceptance** — Pass when every enabled ID has its specified passive, active or procedure proof and matching lifecycle evidence where needed. Archive changed results, limitations and the next unprocessed family.

### 4.1 · Expose source and selection on the phone

- **Specific** — Show source, feature name, prerequisites, replacement consequences and applicable choices in creation, level-up and play.
- **Measurable** — At both standard phone widths compare host options and accepted selections for both slots. Require exact identities and clear replacement text. Save control and decision counts.
- **Achievable** — UI owner using [phone builder](phone-builder.md) and [session UI](../../game/session-ui.js). Requires 2, 3.
- **Relevant** — Players can tell which optional rule they are selecting.
- **Time-bound** — W16, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Project only supported options. Test Back, edit and a changed parent without carrying invalid picks forward.

### 4.2 · Preserve existing campaigns and saves

- **Specific** — Bind selected feature IDs and revision to new decisions. Keep historical characters and active effects on their original content.
- **Measurable** — Cold-load pre-expansion, mixed and revised saves with pending decisions. Require identical prior grants and next actions, and recoverable refusal on missing content. Record paired hashes.
- **Achievable** — Storage owner using [save work](28.md) and the existing reader revision. Requires 2, 3.
- **Relevant** — New defaults must not retrofit abilities into old games.
- **Time-bound** — W17, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Check reader dispatch and pinned catalogs first. Compare repeated opens and restore from a disposable backup.

### 4.3 · Test interactions with the base rules

- **Specific** — Generate focused checks for actual shared resources, conflicting replacements, parent changes and combinations with supported 2014 content.
- **Measurable** — Cover every declared conflict and affected grant pathway. Require enabled results to match reviewed expectations and disabled runs to equal baseline. Save failing IDs and disposition counts.
- **Achievable** — Reviewer using [character audit](../../tests/character-build.cjs) and the independent feature graph. Requires 3, 4.1, 4.2.
- **Relevant** — Interactions can break an otherwise correct individual feature.
- **Time-bound** — W18, after prerequisites clear. Allow 4–10 active hours including verification.
- **Execution** — Select overlapping features by shared resource or predicate. Reuse evidence on independent rows and isolate discrepancies by source revision.

### 4.4 · Close the coverage ledger

- **Specific** — Reconcile all required feature IDs to accepted behavior, audience, selection and restore evidence. Separate unsupported material from explicit exclusions.
- **Measurable** — Require one disposition for every source row and zero unsupported claims of playability. Publish a remaining list by dependency and record aggregate counts and version digests.
- **Achievable** — Independent reviewer using the frozen source universe and batch receipts. Requires 1, 4.3.
- **Relevant** — Prevents one successful batch from closing the full expansion.
- **Time-bound** — W19, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Compare source and output sets in both directions. Send unresolved mechanics back to the owning window and preserve validated batches.

## 4 · Join compatible player-facing coverage

**Integration** — Compatibility lead in W20. Allow 2–5 active hours. Requires 4.1, 4.2, 4.3, 4.4. Combine phone choices, existing saves, interaction checks and the source report on the same revision.

**Acceptance** — Pass when the editor and host agree for every admitted option, original saves remain stable and all exceptions are visible. Archive the versioned coverage table.

## root · Accept the reviewed expansion

**Integration** — Integration owner in W21. Allow 3–6 active hours. Requires 1, 2, 3, 4. Reconcile all batches to the complete approved source and demonstrate choosing, using, recovering and reopening independent features in a disposable party.

**Acceptance** — Pass when no required source gap or unsupported applicable feature remains, each optional feature is independently identified, and the 2014 baseline stays intact when absent. Save the reviewed scope, outcomes and pin summary.

## Automation and continuation

**Automation.** 1.2–1.4 can join aliases and flag missing or contradictory entries. 2.1–2.4 can generate eligibility boundaries. 3.3 and 4.3 can select only interacting features and compare restart snapshots. 4.4 and root should calculate remaining coverage from actual receipts. Source decisions and semantic expectations need independent review.

Only the plan has been prepared. Start 1.1 at kickoff after reconciling current files. Use only necessary offline checks with synthetic data and disposable saves. No live provider calls, personal records, phone operations or releases during planning. At implementation handoff, link redacted evidence under `evidence/production/tashas-cauldron/v1/<ID>/` from the schedule. Record actual inputs, failures, clearance conditions and the first unfinished action. Reopen affected dependents when a contract changes. The root requires independent review of the combined result.
