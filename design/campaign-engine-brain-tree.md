# Campaign engine · two linked encounters

Brain Tree 3×2 · Revision 2 · Desktop development · Owner is the campaign engineer in this chat.

This record governs the first independent campaign-engine milestone. Joey asked for parallel work while 0.16 is being tested. Prove a party can leave, return and resume across two distinct encounters without resetting the world. Three branches separate the world, journey and recovery. Each has three leaves, giving nine SMART tasks, three branch checks and one root check.

Use Node, public square fixtures, the shared 5e combat engine and Python plan checks. Keep the phone package, live saves, GM materials, provider and UI outside this experiment. Sites represent encounter spaces with an authored entry formation. This milestone tests discrete travel between them. Later integration can connect room movement and dialogue. No other chat output is required. Keep code in `campaign/expedition*.cjs`, checks in `tests/expedition.cjs` and proof in `evidence/campaign-engine/`.

## Execution schedule

For a single implementer the estimated active effort is **13–26 hours**, including **4–8 hours** of integration. The first complete journey accounts for **8–16 hours**. These are planning estimates for the sequence below, independent of the other five projects. There is no fixed delivery date. On failure, reopen the affected branch and recheck dependents before promotion.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Check encounter maps | — | W1 | 1–2 | complete | Scale, level, connectivity, solo arrival and site checks in tests/expedition.cjs |
| 1.2 | 1 | 2 | Connect return routes | 1.1 | W2 | 1–2 | complete | Cycle, detour and reverse duplicate checks |
| 1.3 | 1 | 2 | Create one party | 1.1 1.2 | W3 | 1–2 | complete | Frozen roster, site HP and visit assertions |
| 1 | root | 1 | Prepare a traversable world | 1.1 1.2 1.3 | W4 | 1–2 | complete | [World checks](../evidence/campaign-engine/checks.log) |
| 2.1 | 2 | 2 | Run legal turns | 1 | W5 | 1–2 | complete | Initiative, pending Shield and wrong-owner checks |
| 2.2 | 2 | 2 | Preserve retreat and victory | 2.1 | W6 | 1–2 | complete | Wounded enemy round trip, defeat and spent resources |
| 2.3 | 2 | 2 | Apply story consequences | 2.2 | W7 | 1–2 | complete | Two conditional messages and 24 travel minutes |
| 2 | root | 1 | Play a return journey | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Journey and regressions](../evidence/campaign-engine/checks.log) |
| 3.1 | 3 | 2 | Prevent duplicate actions | 2 | W9 | 1–2 | complete | Run, stale head, conflict and exact retry [checks](../evidence/campaign-engine/checks.log) |
| 3.2 | 3 | 2 | Replay a cold save | 3.1 | W10 | 1–2 | complete | Six interruptions in a [clean process](../evidence/campaign-engine/handoff.log) |
| 3.3 | 3 | 2 | Prove repeatability | 3.2 | W11 | 1–2 | complete | [Journey](../evidence/campaign-engine/journey.json) and [400 replays](../evidence/campaign-engine/sweep.log) |
| 3 | root | 1 | Recover after interruptions | 3.1 3.2 3.3 | W12 | 1–2 | complete | 60 checkpoints and corrupt imports in the [recovery group](../evidence/campaign-engine/checks.log) |
| root | — | 0 | Verify the campaign engine milestone | 1 2 3 | W13 | 1–2 | complete | [Combined checks](../evidence/campaign-engine/combined.log) and [release verification](../evidence/campaign-engine/release-check.log) |

## Work records

### 1.1 · Check encounter maps

- **Specific** — Compile a bounded collection of public encounter sites with the shared square rules.
- **Measurable** — Reject duplicate sites and incompatible starting levels. Record the fixture checks.
- **Achievable** — Compile both sites using Square.map and Square.create. No prerequisites.
- **Relevant** — A party must be valid at every destination.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours for implementation and checks.
- **Execution** — Read map IDs, entry floors and spawn points. Check both fixtures and invalid variants.

### 1.2 · Connect return routes

- **Specific** — Accept paired routes with authored minutes and optional victory requirements.
- **Measurable** — Reject dangling ends and a circular lock. Save the refusal cases.
- **Achievable** — Check reachability using a fixed point over sites and their victory facts. Requires 1.1.
- **Relevant** — Prevent impossible return trips and self-locked routes.
- **Time-bound** — W2, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Expand each pair in both directions. Walk from entry until the set stops growing.

### 1.3 · Create one party

- **Specific** — Create a seeded expedition with one shared roster, a visit counter and separate enemy records.
- **Measurable** — Check two independent foes, one visit and two actors. Save initial state assertions.
- **Achievable** — Initialize state using the validated entry map. Requires 1.1, 1.2.
- **Relevant** — Separate site progress from persistent character resources.
- **Time-bound** — W3, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Build the initial state with no earned outcomes and pin its content revision.

## 1 · Prepare a traversable world

**Integration** — Campaign engineer in W4. Allow 1–2 active hours to combine compiled routes and maps with the starting roster and inspect available destinations. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when one stable world can be created, a locked exit stays closed and invalid worlds fail. Record the world test group.

### 2.1 · Run legal turns

- **Specific** — Open initiative for a visible site enemy and route actions to the current owner.
- **Measurable** — Reject a wrong actor and travel mid-fight. Record legal initiative and turn results.
- **Achievable** — Resolve actions using the desktop adapter to the existing tactical rules. Requires 1.
- **Relevant** — An extra encounter must not bypass 5e turn ownership.
- **Time-bound** — W5, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Check visibility, start from the stored positions and apply legal actions to a copy.

### 2.2 · Preserve retreat and victory

- **Specific** — Persist both actors, the enemy, spent resources and the result on every decision.
- **Measurable** — Verify a wounded opponent after withdrawal and a cleared site after victory. Capture both outcomes.
- **Achievable** — Update site state using the validated tactical result. Requires 2.1.
- **Relevant** — Repeated encounters should remember the last visit.
- **Time-bound** — W6, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Carry HP, charges and positions forward, apply recovery time and close terminal states.

### 2.3 · Apply story consequences

- **Specific** — Offer travel outside combat and expose only earned public consequences on arrival.
- **Measurable** — Check a locked route, travel in both directions, a return consequence and exact elapsed travel. Record the route assertions.
- **Achievable** — Compute the player view using the checked route pairs and completed encounters. Requires 2.2.
- **Relevant** — A player can see how an earlier decision affected another site.
- **Time-bound** — W7, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Advance the destination visit count once, keep party costs, and show authored text when its condition holds.

## 2 · Play a return journey

**Integration** — Campaign engineer in W8. Allow 1–2 active hours to play through two encounters and a return trip with the same party, checking resource continuity at the boundary. Requires 2.1, 2.2, 2.3.

**Acceptance** — Pass when each site resolves once, return travel retains both outcomes and spent resources stay spent. Save the journey test group.

### 3.1 · Prevent duplicate actions

- **Specific** — Bind commands to one run, world, actor and previous state with a distinct retry ID.
- **Measurable** — Refuse stale, conflicting and cross-run requests. Record an exact retry with a single effect.
- **Achievable** — Guard requests using an immutable state and a command log. Requires 2.
- **Relevant** — A repeated tap or reconnect must not charge twice.
- **Time-bound** — W9, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Match a retry against the saved command first and require the current head for new actions.

### 3.2 · Replay a cold save

- **Specific** — Restore a versioned save by replaying the original decisions from the seed.
- **Measurable** — Compare active and resolved checkpoints. Capture rejections for altered history and changed content.
- **Achievable** — Rebuild states using the command reducer and the checked campaign fingerprint. Requires 3.1.
- **Relevant** — A restart should return to the exact pending decision.
- **Time-bound** — W10, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Parse a bounded envelope, replay each command, check the resulting head and reject unsupported versions.

### 3.3 · Prove repeatability

- **Specific** — Build a repeatable offline demonstration with independent checks of the first and last site.
- **Measurable** — Run two seeds and a mid-turn restart. Save the generated summary and its verifier.
- **Achievable** — Exercise both party roles using Node and public sample data. Requires 3.2.
- **Relevant** — Reproduce failures without a device or a live campaign.
- **Time-bound** — W11, after prerequisites clear. Allow 1–2 active hours for implementation and checks.
- **Execution** — Run the fixture with fixed inputs, compare restored and continuous play, and record compact public evidence.

## 3 · Recover after interruptions

**Integration** — Campaign engineer in W12. Allow 1–2 active hours to replay a saved run, retry the last action, compare with uninterrupted play and exercise corrupt inputs. Requires 3.1, 3.2, 3.3.

**Acceptance** — Pass when a valid run matches exactly and negative cases fail without changing the original. Save the recovery test group.

## root · Verify the campaign engine milestone

**Integration** — Campaign engineer in W13. Allow 1–2 active hours to run the world, journey and recovery suites together, then run the upstream square checks and verify the release files stayed untouched. Requires 1, 2, 3.

**Acceptance** — Pass when both sites and consequences survive a cold reload, upstream checks pass and the 0.16 artifacts match their initial hashes. Record the commands and results.

## Decisions and continuation

The first run exposed two defects. A retreat behind a wall could leave no usable move. The [engine](../campaign/expedition.cjs) now offers a scouting approach along the shortest legal path when the party loses sight after withdrawing. This preserves wounds, charges, seed and enemy position. Every floor must have a connected walking surface. The [automated traveler](../campaign/expedition-demo.cjs) also tried to attack a defeated enemy during a pending death save. It now administers first aid when possible. Both reproductions and their cold restarts are covered in [the regression suite](../tests/expedition.cjs).

Run `node campaign/expedition-demo.cjs` for the public example. `bash tests/expedition.sh` checks the example, individual outcomes, malformed imports, paired directions, 60 checkpoints, clean-process recovery, both party leads across 200 seeds each, four existing suites and the 0.16 release digests. The [sweep](../evidence/campaign-engine/sweep.log) finished 399 return journeys and one defeat over 9,035 commands. Every replay matched. The separate [project interactions](../evidence/campaign-engine/pilots.log) test the other pilots without introducing a runtime dependency.

**Revision 2** — The solo arrival audit reopened 1.1 and its dependents. A surviving hero could otherwise arrive without the only companion who could see the next enemy. The compiler now requires an opening line of sight for the hero and rejects isolated squares. The revised fixture checks, both journeys, 400 replays and the combined suite passed again. No node IDs, dependencies or estimates changed.

**Scope of the save** — The log holds at most 1,500 decisions. A host reopening a known run should provide its separately retained head to `load(raw, expectedHead)`. A portable file alone cannot authenticate the sender or tell whether a newer save exists. Keeping just the decision log requires matching content and compatible rules. No live writer or save migration is connected.

**Continuation** — [Linked campaign and phone release](linked-campaign-brain-tree.md) follows this verified pilot. Connect these discrete encounter spaces to exploration exits on a disposable play. Preserve the current owner during a reaction, prevent double crossings on a retry and let only witnessed outcomes inform NPC dialogue. The app's normal save writer and the hosted DM remain separate integration work.
