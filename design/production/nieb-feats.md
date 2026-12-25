# Nieb’s Critical Collection · revised 2014 feats

[Backlog #20 · Priority 4](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · December 15, 2026 · In progress

**Outcome.** Replace each listed 2014 base feat with its reviewed revision for new characters, once at creation and advancement on phone and desktop. Keep unlisted originals, exclude additions with no base equivalent and preserve old characters under their original rules. Compare Durable against the revised entry even if both texts appear together.

**Why three branches.** Source identity, rule behavior and character adoption have different failure modes. Reuse [character engines 3.1.2](character-engines.md), [feat evidence](../../campaign/character-build/feats/receipt.md), the [builder contract](../../campaign/character-build/contract.md) and [growth](../../game/creator-growth43.js). The existing 29 keys include two held Durable versions. They do not establish the full list.

**Inputs and open limits.** The [roadmap](../../ROADMAP.md#priority-4) identifies the [collection](https://dndncc.wikidot.com/feats) and [Durable example](https://dndncc.wikidot.com/feat:durable). These are future review targets. Use approved 2014 source records and current revision locators. No page text or restricted content in the published catalog. A local crosswalk binds base ID, source location, variant, digest, revision, disposition and proof. Exact matches needing missing material stay held until reviewed source and a unique pairing are available. No implicit substitution on new saves.

**Sizing assumption.** One reusable conversion pass plus one small exception batch. Repeat W5–W8 for additional mechanic families with their own evidence. Recalculate the total once W4 establishes the full roster. Every matched feat needs positive and denial coverage before root acceptance.

## Execution schedule

N = 3 and M = 2. All 9 SMART tasks and 4 integrations are expanded (13 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **38–80 hours**, including **8–16 hours** for integration. The checkpoint through W8 accounts for **25–54 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Establish both source inventories | — | W1 | 3–6 | checked | [review](../../evidence/production/spells/overnight/nieb/receipt.md) |
| 1.2 | 1 | 2 | Resolve replacements and exclusions | 1.1 | W2 | 3–6 | checked | [Review](../../evidence/production/spells/overnight/nieb-next/receipt.md) |
| 1.3 | 1 | 2 | Pin catalog selection by campaign | 1.2 | W3 | 2–5 | checked | [Review](../../evidence/production/spells/overnight/nieb-next/receipt.md) |
| 1 | root | 1 | Freeze the comparison roster | 1.1 1.2 1.3 | W4 | 2–4 | checked | [Review](../../evidence/production/spells/overnight/nieb-next/receipt.md) |
| 2.1 | 2 | 2 | Compile revised prerequisites and picks | 1 | W5 | 4–8 | planned | — |
| 2.2 | 2 | 2 | Implement actual effects | 1 | W6 | 6–14 | planned | — |
| 2.3 | 2 | 2 | Prove replacement parity and unaffected originals | 2.1 2.2 | W7 | 3–7 | planned | — |
| 2 | root | 1 | Join a reviewed effect batch | 2.1 2.2 2.3 | W8 | 2–4 | planned | — |
| 3.1 | 3 | 2 | Show one option at creation | 2 | W9 | 3–6 | planned | — |
| 3.2 | 3 | 2 | Apply the same rules at advancement | 2 | W10 | 3–6 | planned | — |
| 3.3 | 3 | 2 | Restore old and new characters | 3.1 3.2 | W11 | 3–6 | planned | — |
| 3 | root | 1 | Reconcile the two character flows | 3.1 3.2 3.3 | W12 | 2–4 | planned | — |
| root | — | 0 | Accept all listed replacements | 1 2 3 | W13 | 2–4 | planned | — |

## Work records

### 1.1 · Establish both source inventories

- **Specific** — Build independent base and collection indexes with canonical ID, aliases, edition, revision marker and source digest.
- **Measurable** — Check every available index row against its source location and identify missing sections. Require duplicate and unknown counts to balance. Record indexed totals and missing references.
- **Achievable** — Source reviewer using [feat catalog](../../campaign/character-build/feats/catalog.cjs) and approved base and collection references. No prerequisites.
- **Relevant** — A spell-derived roster could miss noncasting feats.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours including verification.
- **Execution** — Review approved lists privately and separate base text, revised text and additions. Preserve conflicts for review.

### 1.2 · Resolve replacements and exclusions

- **Specific** — Produce the crosswalk of matched replacements, untouched base entries, excluded additions and unresolved comparisons.
- **Measurable** — Require one disposition per source entry. Test a renamed entry, dual-text Durable, an unlisted original and a homebrew-only addition. Save pairing counts and conflicts.
- **Achievable** — Rules reviewer using indexed revisions and the roadmap Durable example. Requires 1.1.
- **Relevant** — Prevents accidental additions or selection of the old variant.
- **Time-bound** — W2, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Normalize spelling only for candidate matching. Verify identity and revision by source. Hold ambiguous pairs until the specific reference is supplied.

### 1.3 · Pin catalog selection by campaign

- **Specific** — Define deterministic resolution of the original and revised rule sets for new and existing characters.
- **Measurable** — Compare old pin, revised pin, missing revision and colliding aliases. Require exactly one selectable default per approved base ID, no extras and a clear hold for unresolved changes. Save ID-set differences.
- **Achievable** — Builder owner using [engine keys](../../campaign/character-build/engine.cjs) and existing character pins. Requires 1.2.
- **Relevant** — Existing characters must keep their original mechanics.
- **Time-bound** — W3, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Bind choice lists and evaluation to the same approved revision. Do not rewrite historical IDs or fall through to unreviewed variants.

## 1 · Freeze the comparison roster

**Integration** — Source lead in W4. Allow 2–4 active hours. Requires 1.1, 1.2, 1.3. Join source inventories and pin policy, including excluded and unavailable cases, into an accountable mapping for conversion.

**Acceptance** — Pass when all supplied entries reconcile, Durable chooses the revision or has an explicit source hold, and no ambiguity is silently approved. Archive the crosswalk digest and remaining gaps.

### 2.1 · Compile revised prerequisites and picks

- **Specific** — Compile each revised prerequisite, mutually exclusive pick and repeat limit with a stable acquisition ID.
- **Measurable** — Compare each matched row at the eligibility boundary and with a reused opportunity or wrong actor. Require exact allowed choices and zero grants on denial. Save per-ID results.
- **Achievable** — Character rules owner using [feat branch](../../campaign/character-build/feats/index.cjs) and builder contract. Requires 1.
- **Relevant** — Revisions must govern who may choose a feat.
- **Time-bound** — W5, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Extract conditions, implement shared predicates first and isolate exceptional restrictions. Keep unsupported rows unselectable.

### 2.2 · Implement actual effects

- **Specific** — Map each reviewed rule change to calculated sheet values, passive effects or authorized actions, including triggers and recharge where relevant.
- **Measurable** — For every changed clause compare an independently derived expected delta with a legal use and a near miss. Require correct resources, timing and stacking. Record the clause coverage table.
- **Achievable** — Gameplay owner using [templates](../../campaign/character-build/templates.cjs) and [game rules](../../campaign/game-runtime.cjs). Requires 1.
- **Relevant** — A revised label without the revised effect would mislead players.
- **Time-bound** — W6, after prerequisites clear. Allow 6–14 active hours including verification.
- **Execution** — Prove the Durable difference first when supported. Group other effects by mechanic, reuse primitives and report any missing hook instead of granting a placeholder.

### 2.3 · Prove replacement parity and unaffected originals

- **Specific** — Build a comparison between legacy and revised profiles before and after each acquisition.
- **Measurable** — Verify all matched identities against changed and unchanged clauses. Require identical unlisted results, no double benefits and no grant from excluded rows. Save a digest-keyed discrepancy report.
- **Achievable** — Independent reviewer using [builder checks](../../campaign/character-build/feats/check.cjs) and the source crosswalk. Requires 2.1, 2.2.
- **Relevant** — Prevents the replacement layer changing unrelated feats.
- **Time-bound** — W7, after prerequisites clear. Allow 3–7 active hours including verification.
- **Execution** — Generate cases independently of the new handlers. Compare both pins, reverse pick order and check any interacting grants.

## 2 · Join a reviewed effect batch

**Integration** — Rules lead in W8. Allow 2–4 active hours. Requires 2.1, 2.2, 2.3. Combine selection, effects and the independent comparison into the versioned builder. Forward only fully supported entries to the editors.

**Acceptance** — Pass when each approved row has an expected outcome for every changed clause and the roster separates all remaining holds. Archive per-batch results and updated coverage totals.

### 3.1 · Show one option at creation

- **Specific** — Expose the selected revision, eligibility and choices once per allowed creation opportunity in both party slots.
- **Measurable** — Compare phone and desktop eligible IDs, final sheet and rejected forged picks. Require a single default and no feat when the opportunity is absent. Capture normalized results.
- **Achievable** — Creator owner using [phone editor](../../game/creator-ui.js) and [creator checks](../../tests/house-creator-ui-edition43.cjs). Requires 2.
- **Relevant** — Creation must use the same rule as the host.
- **Time-bound** — W9, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Read the active catalog, render source and terms, revalidate after editing lineage or attributes and commit one legal acquisition.

### 3.2 · Apply the same rules at advancement

- **Specific** — Expose the revised feat through an earned advancement and enforce the existing opportunity budget.
- **Measurable** — Compare choosing the feat, choosing an ability increase and revisiting a spent award. Require one benefit per earned opportunity and correct prerequisites at that level. Save award deltas.
- **Achievable** — Growth owner using [advancement](../../game/creator-growth43.js) and the approved award flow. Requires 2.
- **Relevant** — Prevents a second benefit or a different revision on level-up.
- **Time-bound** — W10, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Share the creation resolver, recompute from the pre-award sheet, reject stale picks and verify derived values after rest.

### 3.3 · Restore old and new characters

- **Specific** — Check old creation, old pending advancement and new creation and advancement through cold load and backup restoration.
- **Measurable** — Require identical choices, costs and effects on each original revision. Removing a required revision must produce a recoverable hold without modifying the save. Record paired state hashes.
- **Achievable** — Storage reviewer using [save plan](28.md) and disposable reader revisions. Requires 3.1, 3.2.
- **Relevant** — Protects the character’s original rules across updates.
- **Time-bound** — W11, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Build separate old and new fixtures, reopen in both orders, compare next decisions and test missing content recovery.

## 3 · Reconcile the two character flows

**Integration** — Creator lead in W12. Allow 2–4 active hours. Requires 3.1, 3.2, 3.3. Compare creation, advancement and restored state on both clients using the same roster digest and equivalent legal opportunities.

**Acceptance** — Pass when both clients agree on every eligible revision and spend, including an old pin. Save the displayed and accepted ID differences.

## root · Accept all listed replacements

**Integration** — Integration owner in W13. Allow 2–4 active hours. Requires 1, 2, 3. Join the final source universe, all verified mechanic batches and both character flows against one immutable release candidate.

**Acceptance** — Pass when the complete base and collection lists reconcile, every match has one active revised default and passing effect checks, no unresolved match remains and old saves and unlisted feats retain their results. Archive totals and target revision.

## Automation and continuation

**Automation.** 1.1–1.3 can produce candidate matches, alias collisions and catalog diffs by digest. 2.3 and 3.3 can generate boundary and two-pin replay cases. Retain independent source interpretation and effect expectations. At root recalculate unmatched and untested counts on every accepted batch.

[Overnight review](../../evidence/production/spells/overnight/nieb/receipt.md). 1/13 checks accepted. 42 matching original names were indexed. Two replacement previews passed. All production switching remains held.
