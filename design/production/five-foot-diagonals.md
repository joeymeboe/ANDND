# Five feet for every legal diagonal

[Backlog #17 · Priority 4](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · December 15, 2026 · Accepted

**Outcome.** Each legal square-grid diagonal contributes five base feet, including consecutive moves. Existing terrain, elevation, occupancy and posture rules still apply. The projected path, desktop validation, actual spending and reopened state must agree.

**Existing behavior.** [SquareMap](../../game/square-map.js) already charges five base feet on ordinary level steps, uses eight neighbors and rejects diagonals if either orthogonal side is impassable. [Hex tactics](../../game/tactics-map.js) has six axial directions. [House steps](../../campaign/dm-house-crossings43.cjs) use the surveyed graph. Neither an axial coordinate difference nor adjacent artwork establishes a square diagonal. [Menu #17](optional-rules.md#rule-catalog) explicitly allows an already-standard result.

**Why two branches.** Establish legal edges and current costs separately from the integration that displays, spends and restores them. Use `fiveFootDiagonals` only where a supported ruleset actually differs. On an already compliant board show that the rule is standard, without inventing an alternating Off cost. On a board with no legal diagonals describe it as inapplicable. W1 determines whether any distinct cost path exists. No new routes, diagonal permissions or changes to spell range, sight or hex distance.

## Execution schedule

N = 2 and M = 2. All 4 SMART tasks and 3 integrations are expanded (7 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **10–21 hours**, including **3–6 hours** for integration. The checkpoint through W6 accounts for **9–19 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Classify movement surfaces | — | W1 | 1–3 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| 1.2 | 1 | 2 | Define the authoritative base cost | 1.1 | W2 | 2–4 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| 1 | root | 1 | Freeze the distance contract | 1.1 1.2 | W3 | 1–2 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| 2.1 | 2 | 2 | Align preview and expenditure | 1 | W4 | 2–4 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| 2.2 | 2 | 2 | Present effective behavior and preserve replay | 1 2.1 | W5 | 2–4 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| 2 | root | 1 | Reconcile route and settings behavior | 2.1 2.2 | W6 | 1–2 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |
| root | — | 0 | Accept diagonal movement consistency | 1 2 | W7 | 1–2 | checked | [review](../../evidence/production/spells/overnight/diagonals/receipt.md) |

## Work records

### 1.1 · Classify movement surfaces

- **Specific** — Trace each active preview, controller, host and replay path to its topology and actual charge function. Deliver the affected surface list.
- **Measurable** — Probe level straight steps, a pair of legal diagonals, a blocked corner and a cardinal-only or hex negative case. Require a documented standard, differing or inapplicable result for every consumer. Record costs and refusals.
- **Achievable** — Rules owner using the three map readers and [route fixtures](../../tests/square.cjs). No prerequisites.
- **Relevant** — Avoids double-discounting standard movement or changing unrelated grids.
- **Time-bound** — W1, at implementation start. Allow 1–3 active hours including verification.
- **Execution** — Follow actual neighbor calls from player and enemy routes. Distinguish movement budgets from straight-line range and animation.

### 1.2 · Define the authoritative base cost

- **Specific** — Reuse a compliant cost function or change only the differing base component. Apply existing modifiers once after validating the edge.
- **Measurable** — Require one, two and three level diagonals to cost 5, 10 and 15 base feet. Test both blocked sides independently, occupied endpoint, rough terrain, prone movement and vertical change against existing allowances. Save a directed edge table.
- **Achievable** — Movement owner using [SquareMap](../../game/square-map.js) and trusted per-campaign values. Requires 1.1.
- **Relevant** — Preserves obstacles and modifiers while removing any escalating base price.
- **Time-bound** — W2, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Resolve adjacency and corner legality before costs. Keep the old result when Off. For an already compliant function retain its code and attach the evidence instead.

## 1 · Freeze the distance contract

**Integration** — Rules lead in W3. Allow 1–2 active hours. Requires 1.1, 1.2. Join the surface inventory and expected edge costs into shared legal and illegal examples for the planner, desktop and UI.

**Acceptance** — Pass when all supported edges have one authoritative cost, blocked corners have no priceable move and axial paths remain identical. Save the coverage matrix and the list of unchanged handlers.

### 2.1 · Align preview and expenditure

- **Specific** — Use the same contract for cheapest path, player and enemy spending, displayed distance, remaining allowance and server validation wherever applicable.
- **Measurable** — Compare a mixed path, a budget exactly equal to cost, one over budget and a forged shortcut through a blocked corner. Require exact preview and debit parity, legal detours only and no partial spend on denied submissions. Record traces.
- **Achievable** — Gameplay owner using [square travel](../../game/square.js), [tactical movement](../../game/tactics.js) and the observed host route. Requires 1.
- **Relevant** — The player must be able to trust the highlighted distance.
- **Time-bound** — W4, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Follow the whole candidate path with each edge’s true origin. Validate on fresh state, preserve tie-breaking and check the next legal targets.

### 2.2 · Present effective behavior and preserve replay

- **Specific** — Show standard, effective, unsupported or inactive status per surface. Keep original rules for historical commands and reprice future routes on a rule change.
- **Measurable** — Toggle in campaign A, leave B unchanged and restore an old pending route. Require current labels, old costs on old decisions, no forged edge on resume and no cross-campaign change. Save paired snapshots.
- **Achievable** — Settings owner using [menu](../../game/optional-rules-ui.js), [saved settings](../../campaign/session-rule-preferences.cjs) and [backups](../../tests/optional-rules-backup.cjs). Requires 1, 2.1.
- **Relevant** — A preferences-only value must not silently rewrite travel history.
- **Time-bound** — W5, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Use the authoritative preference revision at a valid decision boundary. Invalidate stale previews. Where already standard, show that fact in both states and avoid a redundant rules fork.

## 2 · Reconcile route and settings behavior

**Integration** — Client and host lead in W6. Allow 1–2 active hours. Requires 2.1, 2.2. Compare the pending, committed and restored versions of a legal path and a blocked alternative through both entry points.

**Acceptance** — Pass when the displayed and validated totals agree after editing settings, and the blocked path never becomes legal. Capture before-and-after costs and selected policy.

## root · Accept diagonal movement consistency

**Integration** — Integration owner in W7. Allow 1–2 active hours. Requires 1, 2. Match every classified movement surface to a verified current behavior or a verified inapplicable classification. Reuse unchanged parity evidence.

**Acceptance** — Pass when consecutive legal diagonals each add five base feet, all modifiers and corner protections survive, unsupported surfaces gain no edges and old saves reopen unchanged. Archive the cost comparison and any no-change decision.

## Automation and continuation

**Automation.** 1.1 and 1.2 can enumerate a small square neighborhood with independent blocked-side masks and expected costs. 2.1 and 2.2 can reuse these fixtures through preview, host and replay. Root review distinguishes a verified existing rule from an unimplemented alternative.

[Overnight review](../../evidence/production/spells/overnight/diagonals/receipt.md). 7/7 checks accepted. All legal squares use five feet before modifiers. The existing grid already enforces this and prevents corner cutting.
