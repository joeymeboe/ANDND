# One-action rituals outside combat

[Backlog #33 · Priority 4](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · December 15, 2026 · In progress

**Outcome.** With `quickRitual` active, an eligible out-of-combat ritual takes one action. Preserve ritual eligibility, subjects, material requirements, costs, concentration decisions and ordinary combat casting. Off keeps the existing duration. Do not turn every spell with a ritual tag into an offered ritual.

**Why two branches.** First unify method eligibility and casting time, then verify use, expiration and replay with the actual controls. Reuse [saved preferences](optional-rules.md#rule-catalog), [grant checks](../../tests/dm-spell-rituals.cjs), [subject casting](../../campaign/session-senses43.cjs), [room powers](../../campaign/session-powers43.cjs) and [the spell program](spells.md). Current room paths include 606-second and 660-second rituals. Offers check delayed events and surviving subjects against casting time. One action corresponds to six seconds on the existing exploration clock. Other supported engines should use their established action unit.

**Boundary.** The host resolves method and actor before computing effective cast time. Pass that duration to availability, cost label, confirmation, commitment and elapsed-time handlers. After casting, apply the spell’s own duration from its normal origin. [Extended buffs #34](extended-buffs.md) determines any separate duration override. Changes to permissions, spell lists, combat timing, ritual copying or studying are excluded. The main uncertainty is how many independent ritual paths need the shared clock.

## Execution schedule

N = 2 and M = 2. All 4 SMART tasks and 3 integrations are expanded (7 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **13–28 hours**, including **3–7 hours** for integration. The checkpoint through W6 accounts for **12–25 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Locate eligible ritual entry points | — | W1 | 2–4 | checked | [review](../../evidence/production/spells/overnight/rituals/receipt.md) |
| 1.2 | 1 | 2 | Resolve effective time once | 1.1 | W2 | 3–6 | checked | [review](../../evidence/production/spells/overnight/rituals/receipt.md) |
| 1 | root | 1 | Join grants and timing | 1.1 1.2 | W3 | 1–2 | checked | [review](../../evidence/production/spells/overnight/rituals/receipt.md) |
| 2.1 | 2 | 2 | Honor event and duration boundaries | 1 | W4 | 3–6 | checked | [review](../../evidence/production/spells/overnight/rituals/receipt.md) |
| 2.2 | 2 | 2 | Show and restore the actual cost | 1 2.1 | W5 | 2–5 | checked | [review](../../evidence/production/spells/overnight/rules-phone/receipt.md) |
| 2 | root | 1 | Reconcile the timed cast and its display | 2.1 2.2 | W6 | 1–2 | checked | [review](../../evidence/production/spells/overnight/rules-phone/receipt.md) |
| root | — | 0 | Accept one-action exploration rituals | 1 2 | W7 | 1–3 | checked | [review](../../evidence/production/spells/overnight/rules-phone/receipt.md) |

## Work records

### 1.1 · Locate eligible ritual entry points

- **Specific** — Produce an inventory of actual ritual methods, entry checks, native casting times, resource debits and effect start rules.
- **Measurable** — Trace one sensory ritual, Identify and every additional executable family found. Distinguish slot, card, invocation, study, stored spell and ritual modes. Require every route classified. Record counts and unsupported methods.
- **Achievable** — Spell owner using grant records, [sensory fixtures](../../tests/production-senses43.cjs) and the existing spell adapter inventory. No prerequisites.
- **Relevant** — The rule applies to a casting method, not every use of a spell.
- **Time-bound** — W1, at implementation start. Allow 2–4 active hours including verification.
- **Execution** — Join granted methods to current offers and commit handlers. Identify duration literals in previews, subject survival, concentration and event checks separately.

### 1.2 · Resolve effective time once

- **Specific** — Define a deterministic duration calculation using validated method, combat state, active campaign policy and native cast time. Share it across display and commit.
- **Measurable** — For both 606 and 660 second baselines require six seconds only for active eligible exploration rituals. For Off, combat, slot and invalid cases require existing timing or refusal. Save the decision table and version binding.
- **Achievable** — Rules owner using the approved method list and [campaign preferences](../../campaign/session-rule-preferences.cjs). Requires 1.1.
- **Relevant** — Avoids shortening other methods or trusting a client-supplied duration.
- **Time-bound** — W2, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Calculate the cost before time-dependent checks. Recompute against the current offer at execution. Keep historical decisions tied to their own effective rules.

## 1 · Join grants and timing

**Integration** — Spell lead in W3. Allow 1–2 active hours. Requires 1.1, 1.2. Apply the duration resolver to each live handler and compare a baseline and accelerated method for the same actor.

**Acceptance** — Pass when every target and material restriction remains in force and only timing-dependent availability changes. Archive a mapping of handlers to cost and denial cases.

### 2.1 · Honor event and duration boundaries

- **Specific** — Use the effective cast time for interruptions, surviving subjects, time advancement and the independent effect timer.
- **Measurable** — Test an event due before, exactly at and just after completion, a subject expiring during casting and an active concentration choice. Require ordinary interruption policy, no skipped event, one clock advance on success and no duplicate payment. Record timestamps relative to the game clock and resource deltas.
- **Achievable** — Gameplay owner using [House clock](../../campaign/dm-house-events43.cjs), personal effects and concentration checks. Requires 1.
- **Relevant** — The shorter cast must not change effect duration or bypass genuine decisions.
- **Time-bound** — W4, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Replace method-dependent expiry offsets with an explicit completion instant. Preserve original end-focus decisions. Compare normal and shortened uses before and after a combat transition.

### 2.2 · Show and restore the actual cost

- **Specific** — Show effective casting time and the normal no-slot terms on every eligible offer. Carry the rule revision through confirmation, cancel and reopen.
- **Measurable** — With two campaigns and separate actors, toggle one setting and compare direct and suggested use. Require identical preview and receipt, no spend on cancel, no stale discounted cast and unchanged old pending saves. Save matched phone and host results.
- **Achievable** — Client and storage owner using [optional settings checks](../../tests/optional-rules-integration.cjs) and [session UI](../../game/session-ui.js). Requires 1, 2.1.
- **Relevant** — Players must see the duration they actually pay, even after switching campaigns.
- **Time-bound** — W5, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Refresh offers on rule edits, keep unsupported clients on their original path and reopen both pending and completed casts using disposable histories.

## 2 · Reconcile the timed cast and its display

**Integration** — Client lead in W6. Allow 1–2 active hours. Requires 2.1, 2.2. Compare the same ritual before and after a settings change, interrupted confirmation and cold restore. Include one nonritual control.

**Acceptance** — Pass when elapsed time, resources, subject eligibility, remaining effects and next decision match the host for every route. Capture the comparison and refusal categories.

## root · Accept one-action exploration rituals

**Integration** — Integration owner in W7. Allow 1–3 active hours. Requires 1, 2. Join the route inventory and playable comparison, including both timing families and a combat control.

**Acceptance** — Pass when all supported eligible exploration rituals take one action when enabled, unchanged modes retain their own terms and no new grant or double advance appears. Archive a coverage table and replay hashes.

## Automation and continuation

**Automation.** 1.1 can flag new ritual handlers missing a duration mapping. 1.2 and 2.1 can generate boundary cases from the same durations. 2.2 and root can compare normalized costs and clock receipts while preserving manual rules review.

[Overnight review](../../evidence/production/spells/overnight/rituals/receipt.md). [Final review](../../evidence/production/spells/overnight/rules-phone/receipt.md). 7/7 checks accepted. Both ritual settings, cancellation, cold confirmation and the companion clock passed.
