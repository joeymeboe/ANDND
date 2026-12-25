# 2014 5e rules expansion · First milestone

[ANDND roadmap](../ROADMAP.md) · Brain Tree 3×2 · Revision 1 · Plan and execution

**Outcome** — Resolve ordinary ability checks, skills, passive checks and saving throws for the existing character profiles. A disposable history must resume the same decision, charge a roll once and refuse a changed history. [Campaign conversion](campaign-conversion-brain-tree.md) consumes the rules. It owns its source decisions independently.

**Basis** — The 0.16 baseline and Stage 8 review identify 19 unavailable rule families across 190 queued pages. Four check families touch 106 distinct pages. A mention is a lead. Success here authorizes no story content. Use the local 2014 reference, [character profiles](../game/characters.js) and the local Node runtime. The shared game and all live data remain read-only. No service, phone, packaging or delivery.

**Contract** — The developer owns the standalone CommonJS files under `campaign/rules-expansion`, synthetic tests and aggregate evidence. A trusted host supplies a validated character, a bounded DC and any situational advantage or disadvantage. Dice come from the host on confirmation. Return the modifier, selected die, total and comparison to the trusted host only. It keeps the expected history digest separately. This is a proposed integration interface. No change to existing saves or the DM writer.

## Execution schedule

All nine SMART leaves and four integrations are expanded. Windows give the order for one implementer. Estimated active effort is **13–35 hours**, including **4–8 hours** for integration. The first combined check at W8 accounts for **8–22 hours**. These are provisional engineering estimates, not elapsed times. No deadline or budget was set. No external wait is expected with the pinned inputs available. If they change, pause dependent checks and add review time before resuming. The next eligible row is the first unfinished row with verified inputs.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Reconcile coverage | — | W1 | 1–3 | complete | [Checks](../evidence/rules-expansion/scope.log) |
| 1.2 | 1 | 2 | Bind character math | 1.1 | W2 | 1–3 | complete | [Checks](../evidence/rules-expansion/math.tap) |
| 1.3 | 1 | 2 | Validate check requests | 1.1 | W3 | 1–3 | complete | [Checks](../evidence/rules-expansion/math.tap) |
| 1 | root | 1 | Trusted inputs | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Checks](../evidence/rules-expansion/all.log) |
| 2.1 | 2 | 2 | Select the rolling mode | 1 | W5 | 1–3 | complete | [Checks](../evidence/rules-expansion/math.tap) |
| 2.2 | 2 | 2 | Resolve active checks and saves | 2.1 | W6 | 1–3 | complete | [Checks](../evidence/rules-expansion/math.tap) |
| 2.3 | 2 | 2 | Resolve passive checks | 2.1 | W7 | 1–3 | complete | [Checks](../evidence/rules-expansion/math.tap) |
| 2 | root | 1 | 2014 check resolution | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Checks](../evidence/rules-expansion/all.log) |
| 3.1 | 3 | 2 | Store a pending choice | 2 | W9 | 1–3 | complete | [Checks](../evidence/rules-expansion/history.tap) |
| 3.2 | 3 | 2 | Refuse conflicting retries | 3.1 | W10 | 1–3 | complete | [Checks](../evidence/rules-expansion/history.tap) |
| 3.3 | 3 | 2 | Verify independent recovery | 3.2 | W11 | 1–3 | complete | [Checks](../evidence/rules-expansion/history.tap) |
| 3 | root | 1 | Disposable continuity | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Checks](../evidence/rules-expansion/all.log) |
| root | — | 0 | Rules handoff | 1 2 3 | W13 | 1–2 | complete | [Checks](../evidence/rules-expansion/all.log) |

### 1.1 · Reconcile coverage

- **Specific** — Identify four high-reuse families from the queue and map each to a supported input.
- **Measurable** — Recompute the union and verify the released checksums before naming any family. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the Stage 8 summary and the two 0.16 artifacts. No prerequisites.
- **Relevant** — R1 directs effort to repeated needs.
- **Time-bound** — Start at implementation start. Finish in W1, 1–3 active hours.
- **Execution** — Compare the four sets with the queue and document exclusions. See the schedule for status and evidence.

### 1.2 · Bind character math

- **Specific** — Adapt the project character contract for six ability modifiers, eighteen skills and six saves.
- **Measurable** — Compare the two classes and supported levels against independently computed totals including training and equipped bonuses. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the original character factory and reference profiles. Requires 1.1.
- **Relevant** — R1 prevents duplicate proficiency and equipment bonuses.
- **Time-bound** — Start after prerequisites clear. Finish in W2, 1–3 active hours.
- **Execution** — Validate actors and compare each modifier with independent expectations. See the schedule for status and evidence.

### 1.3 · Validate check requests

- **Specific** — Declare the four forms with exact fields, default skill pairings and bounded DCs.
- **Measurable** — Reject unknown names, mismatched pairs, extra keys and invalid DCs before resolving a die. Record results in the scheduled evidence.
- **Achievable** — The module developer works using plain data and negative synthetic cases. Requires 1.1.
- **Relevant** — R1 prevents silently changing unsupported rules.
- **Time-bound** — Start after prerequisites clear. Finish in W3, 1–3 active hours.
- **Execution** — Define the schema, test each invalid class and check unchanged inputs. See the schedule for status and evidence.

## 1 · Trusted inputs

**Integration** — W4, 1–2 active hours. Requires 1.1, 1.2, 1.3. The module developer will combine the queue scope, character adapter and typed requests in a single preview API.

**Acceptance** — Pass when all four forms preview for real fixture characters and malformed requests fail before rolls. Record the combined result in the evidence linked in the schedule.

### 2.1 · Select the rolling mode

- **Specific** — Reduce situational sources and armor into normal, advantage or disadvantage.
- **Measurable** — Check both directions, repeated sources and cancellation against expected die counts. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the existing equipment profile and mode matrix. Requires 1.
- **Relevant** — R2 determines how many dice a roll may consume.
- **Time-bound** — Start after prerequisites clear. Finish in W5, 1–3 active hours.
- **Execution** — Combine explicit sources with built-in penalties and compare every combination. See the schedule for status and evidence.

### 2.2 · Resolve active checks and saves

- **Specific** — Compare selected d20 plus modifier to DC and expose the calculation.
- **Measurable** — Exercise ties, one below, natural extremes and bad dice with exact expected totals. Record results in the scheduled evidence.
- **Achievable** — The module developer works using synthetic character sheets and supplied faces. Requires 2.1.
- **Relevant** — R2 preserves distinct skill and save math.
- **Time-bound** — Start after prerequisites clear. Finish in W6, 1–3 active hours.
- **Execution** — Test high and low die selection, one-die rolls and refusals. See the schedule for status and evidence.

### 2.3 · Resolve passive checks

- **Specific** — Compute the passive score from the same inputs without dice.
- **Measurable** — Check the base of ten, both five-point shifts, ties and rejection of supplied faces. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the common check planner and zero-face cases. Requires 2.1.
- **Relevant** — R2 handles observation without an invented roll.
- **Time-bound** — Start after prerequisites clear. Finish in W7, 1–3 active hours.
- **Execution** — Compare passive totals to manual examples and assert a zero dice budget. See the schedule for status and evidence.

## 2 · 2014 check resolution

**Integration** — W8, 1–2 active hours. Requires 2.1, 2.2, 2.3. The module developer will join mode selection and both resolution paths in one deterministic API.

**Acceptance** — Pass when the same character passes active, passive and save comparisons with no input mutation. Record the combined result in the evidence linked in the schedule.

### 3.1 · Store a pending choice

- **Specific** — Build a disposable history with actor, decision, revision and explicit preview, cancel and confirm.
- **Measurable** — Switch actors after cancellation and resume a pending check with no committed dice. Record results in the scheduled evidence.
- **Achievable** — The module developer works using detached JSON histories and the resolver. Requires 2.
- **Relevant** — R3 preserves the intended actor across interruptions.
- **Time-bound** — Start after prerequisites clear. Finish in W9, 1–3 active hours.
- **Execution** — Prepare, round-trip, cancel, then prepare another actor. See the schedule for status and evidence.

### 3.2 · Refuse conflicting retries

- **Specific** — Keep a request identity and settled event index for each history.
- **Measurable** — An exact retry is a no-op and conflicting, stale or repeated settlement fails without mutation. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the command history and strict input schema. Requires 3.1.
- **Relevant** — R3 avoids consuming a second roll on a repeated request.
- **Time-bound** — Start after prerequisites clear. Finish in W10, 1–3 active hours.
- **Execution** — Submit duplicates before and after reload and compare the original history. See the schedule for status and evidence.

### 3.3 · Verify independent recovery

- **Specific** — Replay the bounded journal against a separately supplied trusted digest and scenario.
- **Measurable** — Reproduce the same receipt after serialization and reject changed faces, rules, actor or history order. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the local hash library and isolated plays. Requires 3.2.
- **Relevant** — R3 protects continuity across a cold restart.
- **Time-bound** — Start after prerequisites clear. Finish in W11, 1–3 active hours.
- **Execution** — Replay every prefix then mutate one field at a time. See the schedule for status and evidence.

## 3 · Disposable continuity

**Integration** — W12, 1–2 active hours. Requires 3.1, 3.2, 3.3. The module developer will combine the history, retry guard and replay in a two-character exercise.

**Acceptance** — Pass when a resumed play matches uninterrupted play, with no second charge or accepted corrupted receipt. Record the combined result in the evidence linked in the schedule.

## root · Rules handoff

**Integration** — W13, 1–2 active hours. Requires 1, 2, 3. The module developer will exercise the exported API from a clean process with real profiles and a synthetic scenario.

**Acceptance** — Pass when all three branch checks pass together, the negative fixtures stay closed and release checksums are intact. Record the combined result in the evidence linked in the schedule.

## Continuation

**Verified revision 1** — All 13 nodes passed for this bounded milestone. The [resolver and history](../campaign/rules-expansion/index.cjs) run outside the app. Run `bash tests/rules-expansion.sh` and `python3 -B tests/rules-expansion-trees.py` from the project root. The combined log records both release checksums and a cross-process handoff.

- R1 uses [the scope audit](../tests/rules-expansion-scope.py) and [independent sheet expectations](../tests/rules-expansion-math.cjs). The 2014 Player’s Handbook, printed pages 7, 12, 15, 173–175 and 179, supplies the regular checks, proficiency, dice and passive rules. Use the default skill pairings. Both supported fighter kits apply the existing armor penalty to Stealth.
- R2 passed on 32 sheets across levels 1, 5 and 6, all 18 skills and all 441 count pairs from 0 to 20. The 1–30 DC and source-count bounds are deliberate input limits. Natural endpoints use the ordinary total. Active checks and saves require exactly one or two d20 faces. Passive checks require none.
- R3 passed [two-character replay](../tests/rules-expansion-history.cjs) at all eleven prefixes and a [clean process transfer](../tests/rules-expansion-handoff.cjs). The same request and payload never append twice. After cancellation a different actor may prepare the decision. A settled decision ID cannot be reused even by a different actor. Allocate separate IDs for separately authorized attempts. A shell pipe now carries the private test checkpoint across processes after the sandbox blocked Node’s synchronous child-process capture.
- **Host use** — Inject the validated Characters module into `createRules(C)`. Supply `preview(actor, spec)` or `resolve(actor, spec, faces)` with kind, ability, dc, optional skill and counts of advantage and disadvantage. For continuity use `session({id, actors, decisions})`, then start, send, checkpoint and restore. Decisions have an id and a check. Commands carry request, revision, verb, actor, decision and faces only on confirmation. Keep the exact serialized bytes and store the trusted head independently. The API accepts trusted in-memory state for send. Restore untrusted bytes first. The digest does not authenticate a malicious writer who controls both copies. Limits are eight actors, 128 decisions and 512 commands per disposable exercise.

**Original handoff** — The [conversion trial](campaign-conversion-brain-tree.md) now consumes this API. Next, inventory additional rule modifiers and design paired refusal tests against the 2014 reference before changing the adapter. Keep the profile contract fixed for this handoff. No current module blocker. Stage 6 and the live writer remain outside this milestone. A document pass alone proves no behavior. The next milestone can review skills with nonstandard abilities, expertise, opposed rolls and effects on a save. Zero-HP actors are refused. The host checks eligibility and determines applicable circumstances before binding. No general status, spell, trap, monster or progression engine is assumed. A changed core profile requires rerunning branch 1 and its dependents.

**Follow-up** — [Continue with the linked 3×2 record](rules-expansion-modifiers-brain-tree.md). This keeps the original pilot as the comparison set. For release checks, use the embedded HTML in the frozen 0.16 APK. The working game advances separately.
