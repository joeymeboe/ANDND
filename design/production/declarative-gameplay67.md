# 67 · Declarative gameplay engine

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13 accepted

Express representative existing gameplay in data and compare the resulting legal actions, costs, state and outcomes with the reviewed versions. Preserve deterministic replay. Existing supported content must remain usable.

## What other games do

[Wesnoth events](https://wiki.wesnoth.org/EventWML) combine triggers with filters and a repeat policy. [Ink’s authoring guide](https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md) shows how prior choices and visit counts affect available dialogue. Separate eligibility from consequences and make repeatability explicit. A failed check or reload should never silently grant an item twice.

## Inputs and decisions

[Consequence engine](../../campaign/consequences/README.md), [G&G rulings](expedition65-review.md), compiler64 conditions and #66 reader. Keep the current 2014 rules. A new handler requires a reviewed rule and a test case. Narrative ambiguities stay visible.

**Contract.** A rule record names trigger, subject, condition, cost, repeat policy, typed effects and source. Compilation validates references. The writer checks the offer, commits effects in order and records a replayable result. #68 will produce these records.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. The coordinator accepts results in table order. The compiler, runtime and fixture authors can prepare in parallel against the shared contract. Final checks use the integrated outputs. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Start with #66’s validated catalog and reader interface when authorized. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 118 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Inventory existing condition and effect types and map three G&G examples to a supported vocabulary. | Compare the ledger to the vault, powder and cistern behavior. List each missing operation explicitly. | Rules author using the listed inputs after authorization | Reuse known mechanics before adding any. | After authorization, 8 min | complete · [evidence](../../evidence/production/declarative-gameplay67/rules/receipt.md) |
| 1.2 | Define versioned trigger, target, cost and repetition records in compiler64. | Validate a once-only and repeatable fixture. Reject an unknown actor, handler or trigger and retain the source location. | Rules author using the listed inputs after 1.1 | Make eligibility and cost machine-checkable. | After 1.1, 12 min | complete · [evidence](../../evidence/production/declarative-gameplay67/rules/receipt.md) |
| 1.3 | Resolve rule references and detect immediate trigger loops before packaging. | Reject a two-rule unbounded cycle. Accept a bounded state change and retain its trace. | Rules author using the listed inputs after 1.2 | Prevent stalled play and runaway effects. | After 1.2, 10 min | complete · [evidence](../../evidence/production/declarative-gameplay67/rules/receipt.md) |
| 2.1 | Bind offer filters to the active party and current world state. | Compare hidden, locked and eligible cases. A hidden choice must reveal no secret target in the player view. | Runtime author using the listed inputs after 1 | Keep visibility separate from permission. | After 1, 9 min | complete · [evidence](../../evidence/production/declarative-gameplay67/runtime/receipt.md) |
| 2.2 | Settle resource checks, rolls, delayed effects and changes as one operation. | Interrupt before and after a cost. Replay must charge once and schedule exactly one delayed event. Record state hashes. | Runtime author using the listed inputs after 2.1 | Protect progress under retries. | After 2.1, 16 min | complete · [evidence](../../evidence/production/declarative-gameplay67/runtime/receipt.md) |
| 2.3 | Express chained puzzles and dialogue through facts, counters and inventory. | Run both jug solutions and a dialogue branch with a prior clue. Require the correct reveal and no duplicated reward. | Runtime author using the listed inputs after 2.2 | Support multi-step authored decisions. | After 2.2, 16 min | complete · [evidence](../../evidence/production/declarative-gameplay67/runtime/receipt.md) |
| 3.1 | Convert the three reviewed examples to data alongside existing content. | Diff available actions, checks and consequences on known success and failure paths. Record any unmatched behavior. | Integration owner using the listed inputs after 2 | Prove the vocabulary is useful. | After 2, 14 min | complete · [evidence](../../evidence/production/declarative-gameplay67/fixtures/receipt.md) |
| 3.2 | Add a small unrelated adventure using only approved rule types. | Make one trap, NPC and item affect the ending. Require the expected second ending on a different route without adding code. | Integration owner using the listed inputs after 3.1 | Establish reuse beyond one scenario. | After 3.1, 9 min | complete · [evidence](../../evidence/production/declarative-gameplay67/fixtures/receipt.md) |
| 3.3 | Verify old and new save readers across the rule version boundary. | Resume both disposable versions and force an incompatible record. Require preservation of the earlier save and a readable issue. | Integration owner using the listed inputs after 3.2 | Avoid silent changes to existing campaigns. | After 3.2, 8 min | complete · [evidence](../../evidence/production/declarative-gameplay67/fixtures/receipt.md) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Rule vocabulary | 1.1–1.3 | Rules author | Compile the sample rules and a deliberately invalid set. Require stable identities, clear errors and no unbound effects. | 4 min | complete · [evidence](../../evidence/production/declarative-gameplay67/rules/receipt.md) |
| 2 | State changes | 2.1–2.3 | Runtime author | Replay a hazardous and a safe path after restore. Match costs, facts, inventory, witness state and objective changes with the rule ledger. | 4 min | complete · [evidence](../../evidence/production/declarative-gameplay67/runtime/receipt.md) |
| 3 | Compatibility | 3.1–3.3 | Integration owner | Load the converted sample through #66 in a disposable build and compare the original and new play traces before enabling any migration. | 4 min | complete · [evidence](../../evidence/production/declarative-gameplay67/fixtures/receipt.md) |
| root | Declarative gameplay engine | 1, 2, 3 | Coordinator | Require a loader-ready data pack and parity evidence for each converted behavior. Publish a supported operations list and route unsupported cases to review. | 4 min | complete · [evidence](../../evidence/production/declarative-gameplay67/receipt.md) |

## Evidence and continuation

[Acceptance and release](../../evidence/production/declarative-gameplay67/receipt.md) · [Supported operations and review limits](../../campaign/compiler64/gameplay67.md) · [Automation](../../evidence/production/declarative-gameplay67/automation.md) · [Usage](../../evidence/production/declarative-gameplay67/usage.json)

Astra 6.3 Low handled rules67 (1), runtime67 (2) and fixtures67 (3). Chat 1 coordinated, reviewed the evidence and published Android 0.150. The #66 reader accepts compiler64 version 2 with gameplay version 1. Existing campaigns keep their readers. The converted examples are test data. [#68](adventure-interpretation68.md) is next and remains planned.
