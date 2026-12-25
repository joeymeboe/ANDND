# Offline NPC decisions • Brain Tree 3 × 2

Revision 1, December 13, 2026 (Denver). The delegated XX choice gives three branches at each split, two splits deep. Nine leaves and four integrations cover a small read-only engine with one original example. One developer owns these files. No fixed deadline was set.

## Agreement

Given a trusted, authored policy and an existing AreaPlay story, show how two people respond differently as the active traveler speaks, proves a relationship and returns on a later shift. The same save and policy must always yield the same result, and private exchanges must stay with their participants. The pilot is successful when all four integrations pass in an offline process. This is a desktop developer component. No app integration, private campaign input, new save field, service, API key or phone release is required.

- Inputs are a parsed and verified 2014 5e Area, its AreaPlay state and a policy for that exact area revision.
- Deliver `campaign/npc-agency.cjs`, `campaign/npc-agency-example.cjs`, `tests/npc-agency.cjs` and `tests/npc-agency-tree.py`. Keep public verification records in `evidence/npc-agency/`.
- Use `view(area, play, policy)` for the active traveler's lines and `inspect(area, play, policy)` only for trusted developer diagnostics. The engine has no authority to change positions, facts, quest results or the clock. Duties change what people do at their existing locations.
- Risks include replay cost, mistaken witnesses and information carried in an authored response. Limit replay to 256 story commands, use explicit event links and require authors to review published lines. The same policy must be supplied on reload. A valid replay confirms internal consistency, without authenticating a save's origin.

## Execution schedule

The proposed active effort is **13–26 hours** including **4–8 hours** for integration. The first combined state through W8 accounts for **8–16 hours**. These provisional human engineering estimates are planning allowances. Windows describe work order and dependencies, independent of elapsed time.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Publish an original harbor | — | W1 | 1–2 | complete | [Case 1.1](../evidence/npc-agency/checks.txt) |
| 1.2 | 1 | 2 | Bind the cast to the scene | 1.1 | W2 | 1–2 | complete | [Case 1.2](../evidence/npc-agency/checks.txt) |
| 1.3 | 1 | 2 | Verify the play before deriving knowledge | 1.1 | W3 | 1–2 | complete | [Case 1.3](../evidence/npc-agency/checks.txt) |
| 1 | root | 1 | Verified inputs | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Case 1](../evidence/npc-agency/checks.txt) |
| 2.1 | 2 | 2 | Attribute each private claim | 1 | W5 | 1–2 | complete | [Case 2.1](../evidence/npc-agency/checks.txt) |
| 2.2 | 2 | 2 | Earn trust through a deed | 1 | W6 | 1–2 | complete | [Case 2.2](../evidence/npc-agency/checks.txt) |
| 2.3 | 2 | 2 | Advance duties on the area clock | 1 | W7 | 1–2 | complete | [Case 2.3](../evidence/npc-agency/checks.txt) |
| 2 | root | 1 | Separate knowledge and routine | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Case 2](../evidence/npc-agency/checks.txt) |
| 3.1 | 3 | 2 | Choose a motive and an action | 2 | W9 | 1–2 | complete | [Case 3.1](../evidence/npc-agency/checks.txt) |
| 3.2 | 3 | 2 | Limit the traveler view | 3.1 | W10 | 1–2 | complete | [Case 3.2](../evidence/npc-agency/checks.txt) |
| 3.3 | 3 | 2 | Recheck recovery and isolation | 3.2 | W11 | 1–2 | complete | [Case 3.3](../evidence/npc-agency/checks.txt) |
| 3 | root | 1 | Visible, repeatable NPC decisions | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Case 3](../evidence/npc-agency/checks.txt) |
| root | — | 0 | Offline NPC pilot | 1 2 3 | W13 | 1–2 | complete | [Case root](../evidence/npc-agency/checks.txt) |

### 1.1 · Publish an original harbor

- **Specific** — Build a pier, a loft, two named workers, a permit and a deadline in a public 5e Area fixture.
- **Measurable** — Require both people to be visible initially and a working round trip. Record the Area readback check.
- **Achievable** — Developer using the shared Area packer and AreaPlay commands. No prerequisites.
- **Relevant** — The evidence model needs a real scene with a meaningful witness boundary.
- **Time-bound** — W1 at implementation start. Allow 1–2 active hours.
- **Execution** — Pack and reload the example, start the party and walk up and back.

### 1.2 · Bind the cast to the scene

- **Specific** — Validate a compact policy for each participating worker with named duties, trust evidence, claims and ranked motives.
- **Measurable** — Reject a wrong area digest, duplicate actor, invalid reference and malformed rule. Record rejection cases.
- **Achievable** — Developer using the example and Area validators. Requires 1.1.
- **Relevant** — The evidence model depends on unambiguous identities and links.
- **Time-bound** — W2 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check exact keys, sizes, identifiers, schedule ordering, thresholds and which NPC sees each shown item.

### 1.3 · Verify the play before deriving knowledge

- **Specific** — Reconstruct up to 256 story commands from the starting seed, writer and party. Compare the full result with the supplied play.
- **Measurable** — Reject edited memories, clock or actor and an overlong play. Record a restored valid history.
- **Achievable** — Developer using AreaPlay.request, step and Area canonical serialization. Requires 1.1.
- **Relevant** — The evidence model must reject an edited claim or clock even if the history looks plausible.
- **Time-bound** — W3 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Replay each ID once and reject divergence. Leave board-dependent victory to a later integration.

## 1 · Verified inputs

**Integration** — Developer in W4. Allow 1–2 active hours. Requires 1.1, 1.2, 1.3.

Use the original scene to replay a valid save under its own policy. Attempt to substitute a different scene and alter the resulting memory.

**Acceptance** — Pass when the valid story survives JSON restoration and both substitutions fail. Record the results under case 1.

### 2.1 · Attribute each private claim

- **Specific** — Track exact authored statements by recipient, speaker and subject, keeping the latest confirmed value and source turn.
- **Measurable** — Require zero changes on proposal, cancellation, an unrelated phrase or a different witness. Record a correction that leaves the old quote intact.
- **Achievable** — Developer using verified AreaPlay memory and the claim dictionary. Requires 1.
- **Relevant** — A worker may react to a report without teaching a world fact to others.
- **Time-bound** — W5 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Index only accepted memory entries. Check conflicting reports from the two travelers.

### 2.2 · Earn trust through a deed

- **Specific** — Grant one trust point to the person who actually showed a specified item to its named recipient, once per configured event.
- **Measurable** — Require no trust from talk or cancelled proposals and no extra credit on retry. Record both visitors’ scores.
- **Achievable** — Developer using the verified command and the resolved show event. Requires 1.
- **Relevant** — Relationships can then change behavior without rewarding repeated prompts.
- **Time-bound** — W6 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check direct and confirmed paths and credit the acting visitor. Replay a duplicate request.

### 2.3 · Advance duties on the area clock

- **Specific** — Apply each worker’s ordered duties at authored ticks and retain a deterministic list of starts.
- **Measurable** — Require one jump and individual ticks to produce identical duty histories. Record the initial duty and the switch at each boundary.
- **Achievable** — Developer using the area clock and authored starts. Requires 1.
- **Relevant** — Each worker pursues a routine independent of the active traveler.
- **Time-bound** — W7 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare the ordered starts before, on and after a boundary and around a deadline.

## 2 · Separate knowledge and routine

**Integration** — Developer in W8. Allow 1–2 active hours. Requires 2.1, 2.2, 2.3.

Combine speech, proof, a traveler switch and advancing time in one play. Read both workers’ records from the restored state.

**Acceptance** — Pass when only the addressed relationship changes and duties still advance for everyone. Record case 2.

### 3.1 · Choose a motive and an action

- **Specific** — Select one current intention per worker and visitor. Gate responses by duty, claim and trust, with a neutral fallback.
- **Measurable** — Require a distinct behavior for an unknown visitor, a report, verified help and a superseding duty. Capture an equal-priority decision.
- **Achievable** — Developer using the separate relationship records and ranked goals. Requires 2.
- **Relevant** — The public answer needs a deterministic reason to change between visits.
- **Time-bound** — W9 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Choose the highest eligible rank, then ascending identifier. Reverse input order and compare decisions.

### 3.2 · Limit the traveler view

- **Specific** — Return only nearby names and authored action lines for the selected visitor. Keep diagnostics in a separate developer call.
- **Measurable** — Require zero raw quotes, hidden IDs, remote names, motives or other travelers’ reports in the returned fields. Record the changed view after a switch and a walk.
- **Achievable** — Developer using the current actor, location and ranked decisions. Requires 3.1.
- **Relevant** — Nearby witnesses should be predictable without disclosing private exchanges.
- **Time-bound** — W10 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare the exact public schema and content before and after moving, returning and changing speakers.

### 3.3 · Recheck recovery and isolation

- **Specific** — Run public adversarial and recovery cases against the two calls. Compare input snapshots and repeat calls after restoration.
- **Measurable** — Require identical results across reloads, no input mutation and no action past the ending. Record the regression run.
- **Achievable** — Developer using the offline example, frozen inputs and Node assertions. Requires 3.2.
- **Relevant** — A reproducible projection can be exercised safely alongside future campaign work.
- **Time-bound** — W11 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Restore while awaiting confirmation, retry the accepted action, advance through the deadline and compare inputs.

## 3 · Visible, repeatable NPC decisions

**Integration** — Developer in W12. Allow 1–2 active hours. Requires 3.1, 3.2, 3.3.

Exercise the entire story twice, once through a restored save. Compare the present traveler’s lines against the trusted decisions and retry after changing locations.

**Acceptance** — Pass when the same actor receives the same authored action after restoration and cannot see a distant worker. Capture case 3.

## root · Offline NPC pilot

**Integration** — Developer in W13. Allow 1–2 active hours. Requires 1, 2, 3.

Load the public module from a clean process, run the example from the first approach through a correction and shift change, then verify the structural plan and the independent behavior suite.

**Acceptance** — Pass when the public interface yields only the expected local actions, inputs remain unchanged and all behavior cases pass. Record both commands and results.

## Verification and next work

Run `python3 -B tests/npc-agency-tree.py` for document structure and `node tests/npc-agency.cjs` for behavior, from the repository root. Each behavior case matches the schedule ID. Reopen dependents after a failed check. Record the failure, repair and rerun the suite before closing an integration.

The desktop pilot passed the public checks. See [behavior evidence](../evidence/npc-agency/checks.txt) and [document check](../evidence/npc-agency/plan.txt).

A later milestone could bind a policy fingerprint to the campaign import, support verified combat results and long saves, and connect authored reactions to the normal conversation interface. Physical travel, NPC-to-NPC reports and durable world changes need separate witness and conflict rules before any integration into play.

## Using the pilot

The optional desktop example can be run from the repository root.

```sh
node - <<'JS'
const {AreaPlay:P}=require('./campaign/game-runtime.cjs')
const {area,play,policy}=require('./campaign/npc-agency-example.cjs')
const {view}=require('./campaign/npc-agency.cjs')
let state=play
for (const choice of [
  {verb:'consult',text:'I tell Nessa the cart is late.'}, {verb:'confirm'},
  {verb:'take',id:'slip'}, {verb:'show',id:'permit'},
  {verb:'switch'}, {verb:'advance',amount:4}
]) {
  state=P.step(area,state,P.request(area,state,choice))
  console.log(choice.verb,view(area,state,policy))
}
JS
```

Before confirmation Nessa counts the spaces in the hold. After confirmation she asks the traveler to find the driver. Showing a permit prompts her to reserve a space. Switch travelers and she goes back to counting spaces for that visitor. At tick four she hauls the plank aboard regardless of who visits. These lines represent current intentions. Repeated reads have no effects.

For another area, use its exact digest with version 1 of the policy. The example's `people` list is a working template. Each worker needs a shift starting at tick zero. Later shifts run until the next start or the story ending. A confirmed private quote must exactly match a claim entry to affect the belief for its topic. Unknown quotes remain recorded only by the story engine. Events in `proof` earn a point each when the visitor shows the item to that worker. Among goals matching the current duty, minimum trust and optional topic and value, higher priority wins. Ties use ascending goal ID. A worker defaults to the shift's action.

The pilot accepts up to 32 profiles and up to 32 entries in each profile list. The public result is an array of nearby `{name, line}` pairs. A closed story returns an empty array. Keep the policy and diagnostic output off the player interface. The developer must supply the same policy at each read. Defer unsupported play histories, including board victories, to the existing game.


Continue with [The Floodgate](npc-story-brain-tree.md) for the game integration and verified return from combat.
