# Optional rules menu

[Backlog item 12](../../ROADMAP.md#completed-backlog-items) · [To-do list](../../TODO.md#priority-4) · [Execution schedule](#execution-schedule) · [Next steps](#decisions-and-continuation)

**Brain Tree XX · Revision 2 · December 15, 2026 · Menu and synchronization.** Joey authorized saving preferences only. The original 3 × 2 plan and identifiers remain. The gameplay pilot in 1.3 is replaced by a check that switching preferences cannot change game outcomes. Every rule effect remains a separate backlog item.

## What the player can do

Open **Optional rules** while building a party or from the current campaign. See what a rule changes before selecting it. Change one or several rules, apply once and continue with the same character. Reopening the game shows the saved preferences. Another campaign keeps its own choices.

**First playable check.** Save Unlimited carry weight and one-action rituals in campaign A. Leave B at its defaults. After restarting, A must remember both selections and B must still show Standard and Off. Editing either selection changes no inventory, character, ritual duration or other gameplay result. State clearly that saved choices have no effect yet.

## Scope and decisions

- **Campaign ownership.** Use one set of preferences per campaign for both party members. The desktop host owns committed values. The phone can edit a draft and display the host’s reply. [Larger text and Reduce motion](../../game/campaign-app.js) stay device preferences. The committed selection on the phone must match the stored desktop copy. A second desktop editor is outside this plan.
- **Preserve defaults.** An unchanged campaign plays by its existing rules. Keep old saves on their original reader and preserve all outcomes. Show why synchronization is unavailable on an older host. Keep fixed hit point progression. Massive damage is excluded.
- **Preferences only.** Save and edit all nine preferences independently. Do not activate gameplay effects, including the former ritual pilot. Show a persistent explanation of the distinction. No multiplier, speed, character grant, or retroactive change is authorized.
- **Player decisions.** Explain changes inline. **Apply** commits a changed selection once. Back or Cancel discards unapplied edits. No second confirmation. During combat, a pending decision, movement or another write, let the player read the rules and explain why editing must wait. A setting can never cancel, resolve or replay that action.
- **Verification.** Use public fixtures, disposable campaigns and the existing assembled phone preview. Preserve the [interaction conventions](../interaction-consistency.md). No provider request, player data, release or live service is needed to plan or test the tree. The normal [delivery process](../../AGENTS.md#playtest-delivery) applies after integration approval.

## Rule catalog

These are the nine [backlog options](../../ROADMAP.md#priority-4). The right column describes future gameplay work. Values are editable now as preferences only. No gameplay code should consume them.

| Item | Player label | Key | Future gameplay work |
|---|---|---|---|
| #13 | Carry weight | `carry` | One selector with Standard, Increased and Unlimited. Hold Increased until its multiplier is chosen. Validate the new limit against the current load. |
| #14 | Fast run | `fastRun` | Switch. Define speed and whether movement costs change before enabling it. |
| #15 | Racial feat at creation | `racialFeat` | Creation only. Offer one eligible feat per character. Skip an empty list. After start, display the chosen rule without changing either build. |
| #16 | Quick attunement | `quickAttune` | Switch. Attune in one action and unattune in ten minutes. Preserve item eligibility. |
| #17 | Five-foot diagonals | `fiveFootDiagonals` | Switch where movement rules differ. If already standard, say so. Keep blocked corners and terrain costs. |
| #18 | Expanded Countercharm | `countercharm` | Switch. Bards and Paladins clear Charmed and Frightened within 30 feet as an action. Resolve eligible recipients and unlock level first. |
| #19 | Increased XP | `increasedXp` | Switch after a multiplier is chosen. Explain that milestone campaigns such as Death House award no extra XP. |
| #33 | One-action rituals outside combat | `quickRitual` | Shorten eligible ritual casting only. Keep combat, slots, materials and other casting methods intact. |
| #34 | Extended buffs outside combat | `extendedBuffs` | Switch. A rest ends an exploring buff. The first combat starts its normal timer, which then continues. Specify behavior for already active buffs before enabling. |

## Agreements between branches

The three branches use the same versioned format. Their first tasks can proceed together. Accept each follow-up with its own evidence before integration.

1. **Definitions and values.** The [shared catalog](../../game/optional-rules.js) marks every effect inactive. Store only deviations from defaults in stable order, for example `{"v":1,"values":{"quickRitual":true}}`. Carry weight accepts `standard`, `increased` or `unlimited`. The other eight controls accept booleans. Reject unknown fields and unsupported versions.
2. **Durable state.** Negotiate `rules:1`. Send nondefault creation preferences as `optionalRules`. The desktop owns each campaign’s `rulePreferences` with its own revision. A `rules` request replaces that selection using the current campaign, gameplay stamp, preference revision and unique operation ID. The original gameplay journal keeps its existing history, reader and replay semantics.
3. **Editing.** The shared panel edits a local draft. Apply is available only for changes. Reset edits the draft. Accept the host’s reply as authoritative. Recover an uncertain result with a read before any new submission. An older host can continue ordinary play without receiving incompatible options.

## Execution schedule

In the original single-developer forecast, **uncorrected** active effort is **21–44 hours**, including **5–10 hours** of integration. Work through the desktop checkpoint in W8 accounts for **13–27 hours**. These are provisional, low-confidence developer estimates, with one window at a time. Each window includes its focused check. No deadline or budget was supplied. Elapsed delivery time is unknown. Record review waits, scope decisions and device delivery separately. Retain those figures as planning history. Revision 2 removes the gameplay pilot and runs the three branches in parallel.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Define the nine menu entries | — | W1 | 1–2 | complete | [Catalog](../../evidence/production/optional-rules/v2/1/receipt.md) |
| 1.2 | 1 | 2 | Resolve independent selections | 1.1 | W2 | 1–3 | complete | [768 combinations](../../evidence/production/optional-rules/v2/1/receipt.md) |
| 1.3 | 1 | 2 | Keep gameplay unchanged | 1.1 | W3 | 2–4 | complete | [Inactive effects](../../evidence/production/optional-rules/v2/1/receipt.md) |
| 1 | root | 1 | Publish the preference contract | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Shared contract](../../evidence/production/optional-rules/v2/1/receipt.md) |
| 2.1 | 2 | 2 | Start a campaign with versioned preferences | — | W5 | 2–4 | complete | [Initial selections and transport](../../evidence/production/optional-rules/v2/2/receipt.md) |
| 2.2 | 2 | 2 | Record a rule change exactly once | 2.1 | W6 | 3–6 | complete | [Independent revision and retries](../../evidence/production/optional-rules/v2/2/receipt.md) |
| 2.3 | 2 | 2 | Recover and replay each campaign independently | 2.2 | W7 | 2–4 | complete | [Verified recovery](../../evidence/production/optional-rules/v2/backup/receipt.md) |
| 2 | root | 1 | Verify the desktop campaign history | 2.1 2.2 2.3 1 | W8 | 1–2 | complete | [Desktop campaign history](../../evidence/production/optional-rules/v2/2/receipt.md) |
| 3.1 | 3 | 2 | Build a single accessible editor | — | W9 | 1–3 | complete | [Editor and accessibility](../../evidence/production/optional-rules/v2/3/receipt.md) |
| 3.2 | 3 | 2 | Choose rules during party creation | 3.1 2.1 | W10 | 2–4 | complete | [Party draft and start](../../evidence/production/optional-rules/v2/3/receipt.md) |
| 3.3 | 3 | 2 | Edit rules during play and reconnect | 3.1 2.1 | W11 | 2–4 | complete | [Edits, Back and reconnect](../../evidence/production/optional-rules/v2/3/receipt.md) |
| 3 | root | 1 | Verify both entry points on the phone | 3.1 3.2 3.3 2 | W12 | 1–2 | complete | [Both entry points](../../evidence/production/optional-rules/v2/3/receipt.md) |
| root | — | 0 | Save and recover two campaigns with different preferences | 1 2 3 | W13 | 2–4 | complete | [Paired campaigns and cold reload](../../evidence/production/optional-rules/v2/root/receipt.md) |

## Work records

The catalog, host and panel each have one writer. Desktop backups have a follow-up submission under 2.3. Follow-up rows record the individual checks from those submissions. The coordinator reviews the evidence for each integration under the [handoff guide](../../tools/handoffs/README.md). The final combined check has its own assignment.

Use `evidence/production/optional-rules/v2/<branch>/receipt.md` for public results. Keep temporary campaigns outside the evidence.

### 1.1 · Define the nine menu entries

- **Specific** — Translate the nine rows into a single public definition and preference module for the creator, session and host. All nine settings are available to save. No effect is active.
- **Measurable** — Compare keys with the nine backlog IDs. Require nine unique definitions, one three-way selector, eight switches and an inactive gameplay flag throughout. Record the key and capability list.
- **Achievable** — Rules developer using the backlog, current class choices and [client assembly](../../game/build.cjs). No prerequisites. Keep undecided values descriptive only.
- **Relevant** — Gives branch 1 one source for the meaning of each setting at both entry points.
- **Time-bound** — W1 at implementation start, uncorrected 1–2 active hours.
- **Execution** — Inspect current defaults, define entries, check coverage and pass the public examples to 1.2.

### 1.2 · Resolve independent selections

- **Specific** — Normalize each selection into the current format without mutating inputs. Discard explicit defaults while preserving all other choices.
- **Measurable** — Save the result for all 768 combinations of the selector and eight switches. Require stable round trips, independent defaults and rejection of malformed data, unsupported versions and unknown fields.
- **Achievable** — Rules developer using the public catalog and an offline Node fixture. Requires 1.1. Include the browser export in the fixture.
- **Relevant** — Lets two campaigns keep independent settings in one format.
- **Time-bound** — W2 after prerequisites clear, uncorrected 1–3 active hours.
- **Execution** — Normalize, reorder, compare, reset and exercise invalid inputs.

### 1.3 · Keep gameplay unchanged

- **Specific** — Keep selection handling independent of game decision code. Mark all nine effects inactive, including one-action rituals.
- **Measurable** — Record nine inactive flags and require no gameplay calls or shared mutable state in the preference module. Check the assembled game separately at root.
- **Achievable** — Rules developer using the exported catalog and a standalone browser fixture. Requires 1.1. Run without gameplay dependencies.
- **Relevant** — A saved preference does not authorize a change in game rules.
- **Time-bound** — W3 after prerequisites clear, uncorrected 2–4 active hours.
- **Execution** — Inspect imports and outputs, check isolation of defaults and verify the inactive flags.

## 1 · Publish the preference contract

**Integration** — Rules lead combines the catalog, validation and isolation checks in W4, uncorrected 1–2 active hours. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when browser and desktop use the same public preference contract, switches are independent and no effect is enabled. Save the normalization vectors and browser result for the two consumers.

### 2.1 · Start a campaign with versioned preferences

- **Specific** — Extend the [desktop session](../../campaign/session-desktop40.cjs) and transport with versioned preferences on start, edit and resume. Store preferences outside game decisions. Retain the existing [House reader](../../campaign/dm-house43.cjs) for gameplay.
- **Measurable** — Create default and custom parties using ordinary and [packed starts](../../game/dm-link.js). Require equivalent values, unchanged character drafts and valid transport limits, including 6,000 bytes for the packed file request. Reject malformed values before creating a save. Capture request sizes, selected reader and normalized responses.
- **Achievable** — Host developer using the agreed public schema, [link contract](../../tests/dm-link-contract.cjs) and disposable journal. No prerequisites. Keep exact-key checks on both normal and compressed inputs.
- **Relevant** — Gives branch 2 a trusted baseline that survives restarts without changing old characters.
- **Time-bound** — W5 at implementation start, uncorrected 2–4 active hours.
- **Execution** — Verify version negotiation and packed keys, bind initial choices to the campaign, then compare a cold resume with the original reply. Preserve the prior request shape for unchanged older clients.

### 2.2 · Record a rule change exactly once

- **Specific** — Save a validated replacement selection once per operation in durable campaign storage. Compare both the gameplay stamp and preference revision. Keep preference writes separate from gameplay choices.
- **Measurable** — A valid change advances only the preference revision. Replay, stale, empty or malformed requests must not create extra changes. Refuse edits during pending choices or combat. Save operation counts and gameplay state comparisons.
- **Achievable** — Host developer using the existing [desktop command route](../../campaign/session-zero44.cjs) and synthetic choices. Requires 2.1. Keep settings out of ordinary action suggestions and preserve the existing pending decision.
- **Relevant** — Makes per-campaign edits durable without spending a turn or requiring repeat confirmation.
- **Time-bound** — W6 after prerequisites clear, uncorrected 3–6 active hours.
- **Execution** — Bind the edit to the current view, validate again on commit, persist the preference and compare retry, stale and busy cases. Hand a deterministic history to 2.3.

### 2.3 · Recover and replay each campaign independently

- **Specific** — Extend the [synthetic journal scenario](../../tests/production-award-session43.cjs) to reopen a legacy campaign and two new ones, including a missing reply and a rejected write.
- **Measurable** — Restart with empty caches. Require identical gameplay history and selections for uninterrupted and restored runs. Capture the recovered values and the unchanged legacy and second campaign results. Require backup and restore to preserve later edits. Reject an incomplete generation without replacing any existing data.
- **Achievable** — Host developer using temporary storage, the current adapter and the preceding reader. Requires 2.2. Use existing local recovery fixtures and no real player save.
- **Relevant** — Prevents new defaults or later edits from rewriting earlier play or a second campaign.
- **Time-bound** — W7 after prerequisites clear, uncorrected 2–4 active hours.
- **Execution** — Compare a refused write with a committed one, reopen by play ID and verify the stored selections and gameplay state. Verify that recovery never resends a write. Keep the separate preference store and its presence marker with the matching [journal backup](../../campaign/session-backup40.cjs). Preserve legacy journal-only copies.

## 2 · Verify the desktop campaign history

**Integration** — Host lead joins start, preference edit and resume in one disposable desktop session in W8, uncorrected 1–2 active hours. Requires 2.1, 2.2, 2.3, 1.

**Acceptance** — Pass when the versioned host projection, journal and replay agree for new, changed, unchanged and older campaigns. Preserve one compact transaction trace and the expected public views for the phone. A read or refused change must add no gameplay effects.

### 3.1 · Build a single accessible editor

- **Specific** — Assemble one Optional rules panel for party setup and play from the public catalog. Include explanations, labeled switches, a single carry selector, a no-gameplay notice, Reset, Apply and Back.
- **Measurable** — At 320 and 390 CSS pixels with normal and larger text, verify readable wrapping, reachable controls, announced selection and disabled states, and keyboard access. Reset must change only editable draft entries. Capture focused views and draft differences.
- **Achievable** — UI developer using [CampaignApp](../../game/campaign-app.js), [the assembled client](../../game/build.cjs) and the public schema. No prerequisites. Use the shared vectors when published.
- **Relevant** — Gives both screens consistent controls and explains consequences before a player commits.
- **Time-bound** — W9 at implementation start, uncorrected 1–3 active hours.
- **Execution** — Render the shared panel, wire draft-only interactions, exercise the two widths and hand the same entry and return callbacks to 3.2 and 3.3.

### 3.2 · Choose rules during party creation

- **Specific** — Open the panel from New campaign and Your party in the [creator](../../game/creator-ui.js). Bind applied choices to the party draft outside both actor sheets. Include them in the versioned draft envelope and the final start request.
- **Measurable** — Edit with each character selected, cancel once, then apply and save a draft. Restore it and start once. Require the same actor, picks, choices and host values. An older draft keeps edition defaults. Record draft reads, return focus and start count. Opening, editing and Back send zero requests.
- **Achievable** — UI developer using the [creator harness](../../tests/house-creator-ui43.cjs), the shared panel and accepted start format. Requires 3.1, 2.1. Retain old draft checksum validation.
- **Relevant** — Keeps party preferences available during creation without changing either character.
- **Time-bound** — W10 after prerequisites clear, uncorrected 2–4 active hours.
- **Execution** — Version the draft envelope, restore old and new variants, preserve picks and character focus. Verify the exact selection sent on Start.

### 3.3 · Edit rules during play and reconnect

- **Specific** — Add an Optional rules entry beside the [campaign journal](../../game/session-ui.js). Show committed settings, allow changes when the host permits and refresh by `resume` after an interrupted submission.
- **Measurable** — Open, edit and cancel, then apply with a double tap and drop the reply. Expect zero writes on cancel, one write on Apply and a read on recovery. Test a stale view and a pending action. Preserve selected actor, opener focus, costs and the outstanding decision. Save request counts and screen text.
- **Achievable** — UI developer using the [paired browser harness](../../tests/spell-focus.cjs) and accepted host projections. Requires 3.1, 2.1. Use local replies for failure conditions.
- **Relevant** — Prevents conflicting local preferences, duplicate changes and accidental gameplay decisions.
- **Time-bound** — W11 after prerequisites clear, uncorrected 2–4 active hours.
- **Execution** — Apply only a changed draft, wait for the host, restore the correct opener and read current values on reconnect. Exercise both the header and device Back paths.

## 3 · Verify both entry points on the phone

**Integration** — UI lead mounts the same panel in the assembled creator and session client in W12, uncorrected 1–2 active hours. Requires 3.1, 3.2, 3.3, 2.

**Acceptance** — Pass when the same rules have matching labels and values in setup and play, players can see that all gameplay effects are inactive, Back restores the opener, and display preferences stay local. Record the two sizes, larger-text result and operation counts, reusing leaf captures for unchanged screens.

## root · Save and recover two campaigns with different preferences

**Integration** — Integration lead joins the shared preferences, desktop session and assembled phone client over an offline paired relay in W13, uncorrected 2–4 active hours. Requires 1, 2, 3.

**Acceptance** — Pass when A retains custom preferences, B keeps its defaults, a phone edit survives cold restart and the same gameplay remains available independently of the selection. Record the host and phone values, operation counts, gameplay comparison and linked branch evidence, including legacy recovery. Do not use player saves.

## Decisions and continuation

**Scope.** Backlog item 12 passed integrated review. All nine gameplay items stay open. Keep approval and delivery separate from isolated fixture work.

**Verification.** Run `python3 -B tests/optional-rules-tree.py` after a schedule change. It checks the plan only. When a requirement changes, reopen affected checks and dependent integrations, keep valid evidence and record the first unfinished action. A branch passes only when its children and its own acceptance check have evidence.

**Automation.** Use `python3 -B tools/automation.py optional-rules note` with each task ID, agent, repetition, solution and shared key. Include observations at handoff. At root, combine the findings with `python3 -B tools/automation.py optional-rules report`. Reuse matching checks and keep approval decisions with the designated reviewer.
