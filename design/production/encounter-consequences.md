# Encounter and consequence engine

Brain Tree XX · Revision 1 · Planning and execution · Tree name encounter-consequences

Build reusable offline encounter rules for the ANDND campaign. Verify changes to the world, combat interruptions, witness knowledge and choices on return. Integrate with the [current campaign bridge](../../campaign/continuity63.cjs) and [navigation pilot](../../evidence/production/autonomous63/continuity/receipt.md). Keep the established phone checkpoint readable, use disposable saves and keep private content out of public modules and evidence. No live model calls. This engine project does not authorize editing player data, new adventure outcomes or a campaign release. The separate installed-client work remains tracked by the continuity pilot. Use the existing writer, local rules, action IDs, combat resolver and prior replay evidence where applicable. Keep authoring separate from player-visible state.

The 3 × 2 shape gives each Low implementer one distinct interface. The helper counts nine leaves and four integration stages, 13 nodes in all, fully expanded. Root at depth zero owns integration. Nodes 1–3 are its direct children. Each decimal row belongs only to its integer parent at depth two. This is a reusable engine across the [quest](12.md), [gameplay](16.md) and [time](23.md) plans. Their controls are references. Their full campaign content is outside this engine check.

## Shared contract

Work in campaign/consequences/ with public synthetic fixtures, tests and author guidance. Save branch receipts and task-keyed automation observations under evidence/production/encounter-consequences/{core,actors,bridge}/. Keep campaign definitions under private/mapmaking/autonomous63/encounters/. CommonJS. The shared world adapter offers the same options and apply shape as continuity63. One versioned engine state under the outer journal, plain serializable data, stable string IDs, time in seconds. Use validated command IDs, never grant client-authored effects. Read-only option enumeration and checks. All actions and outcomes use deterministic rolls from the journal or existing resolver. Commit successful changes atomically. No duplicate consequences on retry. Keep save pins and replay stable across additive integration. 

Core owner publishes exact JS contract immediately to actors and bridge owners. Actor owner publishes definitions and combat handoff to bridge owner. Integrator owns scenario, public facade, compatibility, and simulation. Definitions specify conditions, events, authored exceptions, effects and alternative ways to reach essential objectives. Agent behavior and dialogue consume world state and emit authorized effects. A single committed state and deterministic ordering handle interruption, resumption, travel and time.

## Leaf plan

All time allowances are **uncorrected**, low confidence, active minutes from dispatch with no supplied deadline. Parallel starts use the interface specification above. References enable preparation while blocking IDs govern final verification. W1 starts at dispatch, W2 follows initial module checks and W3 follows dependency acceptance. Proposed active budgets include focused checks. Waiting for other branches is additional. External waits are not anticipated.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Version facts, time, actor relations and witness knowledge | Replay identical state, reject malformed saves and hidden fact leakage in fixture | Core Low, existing DMWorld controls, no blocker | Shared memory | W1, 4 min | Complete. Validated snapshots and viewer isolation |
| 1.2 | Resolve triggers, conditions, ordered consequences and delayed events | Test time boundaries, duplicate actions, conflicting events and rollback without double effects | Core Low using 1.1 | Safe changes | W1–2, 6 min | Complete. Verified deadline ordering, conflicting retries and rollback |
| 1.3 | Track objectives, alternate paths, rewards and loss of critical dependencies | Alternative survives a missing NPC, impossible cases reported, rewards once on replay | Core Low using 1.2 | Quest continuity | W2, 5 min | Complete. Exercised alternate route, missing actors and exactly-once reward |
| 2.1 | Turn NPC goals, attitudes, fear, allies and perception into reactions | Witness versus absent actor, flight, help, hostility and surrender give distinct legal results | Actors Low, contract then 1.1 for checks | Consistent NPCs | W1, 5 min | Complete. Checked witness, assistance and withdrawal |
| 2.2 | Select conditional dialogue, social checks and fallback on revisit | Check success, failure and unavailable speakers, no repeated first introductions | Actors Low using 2.1 and 1.2 | Responsive conversation | W1–2, 5 min | Complete. Tested pass, refusal, retraction and exhausted lines |
| 2.3 | Bind existing combat resolution to interruptions and aftermath | Fight interrupts dialogue, return or escape available, no repeated surrender combat or false reward | Actors Low using 2.1–2.2, existing combat | Preserve consequences | W2, 7 min | Complete. Verified drill attacks, escape, injury, knockout and reward |
| 3.1 | Expose engine through real offline campaign options and save replay | Existing route still works, new action survives restore and return, invalid command rejected | Bridge Low, continuity fixture, 1 and 2 for final check | Actual campaign use | W1–3, 6 min | Complete. Restored a legacy journal, refused stale commands and validated return |
| 3.2 | Supply source-grounded examples in three pilot locations plus reusable public authoring example | Each location exercises a new legal interaction and consequence with traceable provenance | Bridge Low, private pilot, 3.1 for check | Prove reuse | W1–3, 5 min | Complete. Bound the three locations, two-route investigation and standalone drill |
| 3.3 | Automate bounded branch exploration and seeded play, reporting impossible states and shortest reproductions | Same seed repeats, injected dead end detected, replay and quest/actor invariants checked on valid runs | Bridge Low using 3.1–3.2 | Replace manual branching checks | W2–3, 6 min | Complete. Replayed ordered and seeded branches, detected two injected faults |

## Integration schedule

| ID | Owner and inputs | Acceptance and evidence | Window and status |
|---|---|---|---|
| 1 | Core joins 1.1–1.3 | One state and validated event path, stable save and objective results. Core receipt | W2, 2 min, complete |
| 2 | Actors joins 2.1–2.3 and 1 | Dialogue, reactions and combat agree on identity, outcomes and available choices. Actors receipt | W2–3, 2 min, complete |
| 3 | Bridge joins 3.1–3.3 after 1 and 2 | Replayed integrated journeys, compatibility, automation and exception evidence. Bridge receipt | W3, 3 min, complete |
| root | Coordinator reconciles 1–3 and focused checks | Accept only demonstrated behavior across all six systems, retain limits, report combined automation and update log | After 3, 3 min, complete |

## Final acceptance · Offline engine

The three Low workers implemented all nine leaves. All four integrations passed at the offline scope. [Authoring and play instructions](../../campaign/consequences/README.md) · [Evidence](../../evidence/production/encounter-consequences/receipt.md) · [Combined automation](../../evidence/production/encounter-consequences/automation.md).

1. [World state, events and goals](../../evidence/production/encounter-consequences/core/receipt.md) use a shared operation history. Time advances on committed journal actions. Conditions can compare a witness's remembered value even when the underlying fact has changed. Goal failure analysis uses authored route losses.
2. [Actors and reactions](../../evidence/production/encounter-consequences/actors/receipt.md) use the same records. The depot exercises simple close combat through the existing attack and damage helpers. Injuries belong to the drill. A trusted host supplies confirmed offenses. Interruption and surrender remove incompatible options.
3. [Campaign adapter and simulations](../../evidence/production/encounter-consequences/bridge/receipt.md) join the current world, profiles, previous saves and optional retry-safe submission. After the first integration, the core owner helped with [a second route to a campaign objective](../../evidence/production/encounter-consequences/core/addendum.md). No new branch or competing owner was needed. Player-visible facts and reaction choices survived return and restore.

At root review I took the seal in the depot, saved in combat, attacked, restored, disengaged and obtained directions by the remaining route. The restored choices and clock returned to the point before the attack. The seal stayed unavailable. The purpose of this pass was to check actual interaction through the terminal entry point after integration.

The campaign journal and the original House checkpoint remain separate. The rules pin must match for encounter saves. The private campaign keeps its existing travel and limited authored locations. Full tactical combat, equipment, injury and clock exchange with the House and Android presentation remain separate integration work. Browser and phone clients were not changed. A finite branch exploration cannot establish that every possible campaign path is solvable.

Proposed elapsed window 25–45 minutes uncorrected if the contract is agreed early. Work can overlap within each owner's active budget. Dependency order runs from core to actors to final bridge checks. No cycles. Uncertain combat or source constraints are resolved against local controls first and reported if unsupported. No inferred campaign completion.
