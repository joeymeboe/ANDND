# One decision for each routine action

[Backlog #37 · Priority 3](../../TODO.md#priority-3) · [Requirements](../../ROADMAP.md#priority-3) · Brain Tree XX · Revision 1 · December 15, 2026 · Offline integration reviewed

**Outcome.** Tap **Take wine glasses** in the Hunting Den once and receive the item once. A named action works the same from the object, label and menu. A typed question leaves the phone only on Send. Choosing a concrete DM suggestion acts once. Keep genuine target, cost, ambiguous subject and concentration decisions. Success requires equivalent state, costs and recovery across every route.

**Why three branches.** Decide what a tap authorizes, commit that exact decision once, then connect the distinct phone entry points. Reuse [interaction rules](../interaction-consistency.md), [existing controls](07.md), [the Ask flow](chatgpt-plan.md), [suggestion safety](dm-reasoning.md) and [concentration protection](spells.md). The typed flow already sends with one tap. Preserve that behavior. The current House reader normally creates a pending decision before confirmation.

**Proposed boundary.** A host-owned classification of the current offered action returns direct, choose details or protected decision. Bind a direct action to the same edition, actor, stamp, choice, displayed terms and operation as the normal flow. The client cannot set the classification. Only collapse a confirmation which adds no new information or choice. Existing pending saves must still accept their original Confirm or Cancel. Keep unknown and irreversible cases protected until reviewed. Reuse the [movement contract](player-on-map.md) for passage previews. A floor destination still ends at the landing unless the player deliberately chose to cross. Mixed clients fall back to their existing protocol. The largest uncertainty is preserving the reader history across an atomic operation. Resolve it in 2.1 before changing input behavior.

## Execution schedule

N = 3 and M = 2. All 9 SMART tasks and 4 integrations are expanded (13 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **28–55 hours**, including **6–12 hours** for integration. The checkpoint through W8 accounts for **19–35 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Inventory repeated decisions | — | W1 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 1.2 | 1 | 2 | Define direct-action eligibility | 1.1 | W2 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 1.3 | 1 | 2 | Bind all representations to one choice | 1.2 | W3 | 2–3 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 1 | root | 1 | Agree on the decision contract | 1.1 1.2 1.3 | W4 | 1–2 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |
| 2.1 | 2 | 2 | Commit a routine choice atomically | 1 | W5 | 4–8 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 2.2 | 2 | 2 | Fence duplicate operations and reopen | 2.1 | W6 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 2.3 | 2 | 2 | Separate question submission from suggestion execution | 1 | W7 | 3–5 | checked | [offline](../../evidence/production/spells/overnight/routine-host/receipt.md) |
| 2 | root | 1 | Join host and Ask decisions | 2.1 2.2 2.3 | W8 | 2–3 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |
| 3.1 | 3 | 2 | Remove redundant room prompts | 2 | W9 | 2–5 | checked | [offline](../../evidence/production/spells/overnight/routine-ui/receipt.md) |
| 3.2 | 3 | 2 | Remove redundant suggestion reviews | 2 | W10 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/routine-ui/receipt.md) |
| 3.3 | 3 | 2 | Protect real choices and interrupted input | 3.1 3.2 | W11 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/routine-ui/receipt.md) |
| 3 | root | 1 | Check the playable controls | 3.1 3.2 3.3 | W12 | 1–3 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |
| root | — | 0 | Accept one decision per routine action | 1 2 3 | W13 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |

## Work records

### 1.1 · Inventory repeated decisions

- **Specific** — Map each current action to its offered terms, possible follow-up questions and equivalent entry points.
- **Measurable** — Compare the example pickup, exits, targeted spells, resource choices, Ask submission and suggestions. Require a disposition and reason for every reachable confirmation family. Save counts by route.
- **Achievable** — Interaction owner using [House offers](../../campaign/dm-house43.cjs) and [session controls](../../game/session-ui.js). No prerequisites.
- **Relevant** — A button label alone cannot establish informed consent.
- **Time-bound** — W1, at implementation start. Allow 2–4 active hours including verification.
- **Execution** — Walk the existing transitions from offer to final effect. Mark repeated prompts and decisions with new information separately.

### 1.2 · Define direct-action eligibility

- **Specific** — Produce an allowlist keyed by action semantics and whether all terms are already fixed and visible.
- **Measurable** — Hold the wording constant while changing target, cost, actor or concentration. Require direct status only for a fully specified routine choice. Record the classification matrix.
- **Achievable** — Rules owner using current host actions and existing spell prompts. Requires 1.1.
- **Relevant** — Protects meaningful decisions while eliminating repeated ones.
- **Time-bound** — W2, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Start with the named pickup. Extend by verified family. Fall back to the chooser on ambiguity or missing terms.

### 1.3 · Bind all representations to one choice

- **Specific** — Define a common activation record for an object, label, menu or suggested action, including the selected character and current terms.
- **Measurable** — Match IDs across the four sources for a shared offer. Reject retired markers, colliding labels and mismatched prices. Save comparison rows.
- **Achievable** — Client owner using [RoomView](../../game/minimap.js) and the desktop action list. Requires 1.2.
- **Relevant** — Equivalent controls must never charge different actors.
- **Time-bound** — W3, after prerequisites clear. Allow 2–3 active hours including verification.
- **Execution** — Trace every listener to the same handler. Keep dragging, walking past and opening a panel separate from intentional activation.

## 1 · Agree on the decision contract

**Integration** — Interaction lead in W4. Allow 1–2 active hours. Requires 1.1, 1.2, 1.3. Join the family inventory, eligibility check and entry bindings in a versioned fixture for the host.

**Acceptance** — Pass when all entry points agree and an unknown family retains its protective prompt. Archive the approved fixture and exceptions.

### 2.1 · Commit a routine choice atomically

- **Specific** — Resolve one current fully specified choice through normal guards and effects under one durable operation.
- **Measurable** — Compare an ordinary two-stage pickup with a direct pickup from the same disposable state. Require identical inventory, actor, cost, witnesses and consequences with no pending remainder. Record state deltas.
- **Achievable** — Host owner using [session commit](../../campaign/session-desktop40.cjs) and the House reader. Requires 1.
- **Relevant** — Removing a screen must preserve gameplay semantics.
- **Time-bound** — W5, after prerequisites clear. Allow 4–8 active hours including verification.
- **Execution** — Inspect revision and capacity constraints. Use a versioned command if one operation cannot safely retain existing replay semantics. Never send an automatic second client request.

### 2.2 · Fence duplicate operations and reopen

- **Specific** — Preserve durable operation identity, stale-state refusal and pending legacy choices across restart.
- **Measurable** — Drop a reply after commit, retry its operation, replay a stale ID, then reopen an older pending save. Require one charge, zero duplicate grants and working Confirm and Cancel in separate old copies. Save receipt deltas.
- **Achievable** — Storage owner using [journal receipts](../../campaign/session-journal40.cjs) and [replay fixtures](../../tests/production-journal40.cjs). Requires 2.1.
- **Relevant** — Recovery must never repeat an action.
- **Time-bound** — W6, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Compare cold and uninterrupted results. Reconcile uncertain delivery from the saved revision before accepting a new choice.

### 2.3 · Separate question submission from suggestion execution

- **Specific** — Keep one typed Send and turn a current accepted suggestion into an ordinary offer reference only.
- **Measurable** — Simulate editing, quick answers, double Send, decline, stale suggestion and explicit selection. Require zero dispatch before Send, one stub dispatch for Send and no game write on reply. Record dispatch and selection counts.
- **Achievable** — DM owner using [Ask adapter](../../campaign/ask-dm47.cjs) and [request tests](../../tests/ask-dm47.cjs). Requires 1.
- **Relevant** — A question does not grant permission to play.
- **Time-bound** — W7, after prerequisites clear. Allow 3–5 active hours including verification.
- **Execution** — Reuse the operation proof. Bind a unique suggestion to the latest validated choice and refuse an expired or changed binding.

## 2 · Join host and Ask decisions

**Integration** — Desktop lead in W8. Allow 2–3 active hours. Requires 2.1, 2.2, 2.3. Run a routine offer directly and through a stub suggestion, then reopen both copies and compare operation histories.

**Acceptance** — Pass when both paths have matching outcomes and one logical commit, and a pending earlier decision remains untouched. Save the replay comparison.

### 3.1 · Remove redundant room prompts

- **Specific** — Route all concrete room activations to the negotiated direct action handler with input locked during submission.
- **Measurable** — At 320 and 390 px activate the pickup by object, label and list in separate fresh copies. Require one tap, one acquisition, no second dialog and no pickup from camera motion. Capture UI counts.
- **Achievable** — Client owner using [session UI](../../game/session-ui.js) and [room controls](../../tests/house-map-controls.cjs). Requires 2.
- **Relevant** — This is the player-visible improvement in the Den.
- **Time-bound** — W9, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Replace unconditional reviews only for currently eligible offers. Keep ambiguous picking and separate crossing previews.

### 3.2 · Remove redundant suggestion reviews

- **Specific** — Offer one explicit action button with the actual subject and cost. Keep draft recovery and the ordinary detail flow.
- **Measurable** — Exercise Send, edit, Back, cancel, suggestion acceptance and an option requiring a target. Require one Send, no repeat review and a target prompt before any unresolved effect. Save transitions.
- **Achievable** — Client owner using [Ask phone tests](../../tests/ask-dm-phone47.cjs). Requires 2.
- **Relevant** — Keeps DM suggestions optional and straightforward.
- **Time-bound** — W10, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Route acceptance through the room action handler. Return to the response on decline and refresh changed terms without resubmitting.

### 3.3 · Protect real choices and interrupted input

- **Specific** — Deliver a regression comparison of protected prompts and changed decisions across the new routes.
- **Measurable** — Keep or Replace must remain available before spending. Back, Stop, actor switch and lost connectivity must add zero unintended actions. Record costs, navigation and dispatch differences.
- **Achievable** — Reviewer using [interaction checks](../interaction-consistency.md) and existing spell examples. Requires 3.1, 3.2.
- **Relevant** — Proves that prompt removal did not silently choose a target or spend a resource.
- **Time-bound** — W11, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Replay paired permission changes, then compare ordinary and interrupted visits against the host receipts.

## 3 · Check the playable controls

**Integration** — Client lead in W12. Allow 1–3 active hours. Requires 3.1, 3.2, 3.3. Combine both sets of controls with protected choices on the same phone-sized build and paired stub.

**Acceptance** — Pass when each intentional selection produces one expected transition, no retired view acts and genuine decisions remain reachable. Capture one trace per distinct handler.

## root · Accept one decision per routine action

**Integration** — Integration owner in W13. Allow 2–4 active hours. Requires 1, 2, 3. Compare the Den pickup, a suggested equivalent, one protected spell choice and a legacy pending action from disposable checkpoints.

**Acceptance** — Pass when named actions require one activation, typed Send dispatches once, a replay adds no effect and protected choices preserve actor and costs. Archive the redacted before-and-after table.

## Automation and continuation

**Automation.** 1.1–1.3 can generate a table of confirmation families and handlers. 2.2 and 3.3 can reuse one fault injector for stale, duplicated and lost replies. The root can compare counts automatically. Keep the distinction between routine consent and a consequential choice under review.

See the [accepted comparison](../../evidence/production/spells/overnight/release61.md) and its links to the decision inventory, controls and joined journals.
