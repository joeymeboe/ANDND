# Combat engine · Brain Tree XX

December 16, 2026 · Revision 2 · Integrated in Android 0.123 · N = 4, M = 2. The helper counted 16 leaves, 5 integrations and 21 nodes. All expanded. Four disjoint roles cover placement, rules, presentation and integration. The dotted IDs give parent and depth. The four numbered parents belong to root. This is the working record.

Use the [requirements](encounter-placement-requirements.md) and [0.122](seamless-combat.md) as reference inputs. Run the existing encounters on the exploration map, preserving the party, trigger, tactical consequences, Game Log and offline replay. Prove one previously abstract group and a second data-only case. Inventory every occurrence and count unresolved layouts explicitly. No invented story changes, live provider, player data, camera reset or new renderer. Keep pre-upgrade histories playable. Joey asks for minimal checks. Reuse the existing armor journey. Use local fixtures and one scoped release. No supplied time budget or deadline.

## Interface and order

Keep the existing armor board and rule-rich group resolver. Placement.begin(s,f,p) sets f.field with surveyed links and version, f.origins indexed by original roster slot with layer, x, y triples for living enemies. Members keep their real positions. Grid, pos and world bridge to connected movement. Battle offers opaque actions and uses the existing grouped initiative. Projection receives the current scene and offers and gives the existing HUD distinct visible targets. Journal commands tag only new starts, retaining untagged and version 1 behavior. A fit failure retains the original playable resolver and is an explicit hold. Real source coverage and available release infrastructure must be checked.

The four roles can prepare against these interfaces immediately. The Achievable column lists blocking IDs for completion. Finish prerequisites left to right within each role, then assemble parents and root. Time-bound ranges are **uncorrected** active minutes after the stated prerequisite or kickoff, subject to geometry, save and host discoveries. Parallel work overlaps. External waits for a host or phone are separate and unknown. Execution steps below lead to the [evidence directory](../../evidence/production/combat-engine/) by branch or the integration receipt. Record actual findings below.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Index source locations, slots and marks | Reconcile all 12 types and occurrence keys in inventory | Spatial with House data | Preserve authored intent | Kickoff 3–7 | Join profiles and record policies | Complete |
| 1.2 | Solve simultaneous legal starts | Show retained party and distinct reachable foes or explicit hold on occupied starts | Spatial after 1.1 | No forced teleports | After 1.1, 5–12 | Filter, rank, fit and inspect | Complete |
| 1.3 | Reuse connected floor graph for groups | Demonstrate legal passage and wall rejection in placement evidence | Spatial after 1.1 | Shared world | After 1.1, 5–10 | Adapt geometry, inspect edge costs | Complete |
| 1.4 | Restore surviving slots and flag impossible fits | Same legal origins after return, no omitted enemies in fixture | Spatial after 1.2, 1.3 | Persistence | After fit, 4–9 | Reapply stored positions and check blockers | Complete |
| 2.1 | Offer legal movement in group turns | Verify costs, committed position and turn reset in fixture | Turns using graph 1.3 | Tap movement | After graph, 5–14 | Route, debit and record movement | Complete |
| 2.2 | Bind attack and ability targets to sight and range | Compare reachable and blocked offers for distinct foes | Turns after 2.1 | Legal individual selection | After movement, 5–12 | Inspect and constrain action grants | Complete |
| 2.3 | Resolve individual movement and pursuit | Check no attack through walls or extra movement on response | Turns after 2.2 | Enemy behavior | After targeting, 6–16 | Select, approach, remember and act | Complete |
| 2.4 | Preserve special effects and reactions | Verify saved decisions resume once in scoped examples | Turns after 2.3 | Rule continuity | After pursuit, 4–12 | Inspect resolution and compare effects | Complete |
| 3.1 | Project initiative and stable IDs | Check distinct visible enemies and hidden location omission | HUD with session contract | Information boundary | Kickoff 4–9 | Translate witnessed units and current IDs | Complete |
| 3.2 | Draw transient actors on current room | Check tokens leave static mesh intact in fixture | HUD after 3.1 | Keep 3D map | After IDs, 4–10 | Place temporary geometry and labels | Complete |
| 3.3 | Route projected taps to real actions | Confirm selected foe and move match offered IDs | HUD after 3.2, 2.1 | Direct controls | After offers, 4–10 | Wire distinct markers to existing menus | Complete |
| 3.4 | Preserve HUD across decisions | Verify pending, resume and hidden targets in projection | HUD after 3.3 | Steady camera and feedback | After taps, 4–8 | Inspect same surface and control state | Complete |
| 4.1 | Wire new starts, projection and exit | Inspect real trigger and survivor state, old board still selected | Coordinator with incident and session adapters, 1.2 | Enter and leave naturally | After placement, 5–10 | Version gate, restore, settle | Complete |
| 4.2 | Preserve journal and queued revisions | Check old and new replay against original heads and digests | Coordinator after 4.1 | Local first saves | After starts, 4–12 | Replay revision-specific choices | Complete |
| 4.3 | Reuse offline batch and report exceptions | Inventory all types, unchanged rerun reuses output, expose holds | Coordinator after 1.4 | Reduce repeat work | After inventory, 5–12 | Fingerprint, generate evidence and group causes | Complete |
| 4.4 | Exercise two real data-driven groups | Record distinct choices, save recovery, movement, exit and visual evidence | Coordinator after 4.2, 4.3 and 1–3 | Player acceptance | After joins, 6–18 | Run focused disposable journey and compare | Complete |

## Integration

| ID | Children | Owner, method and acceptance | Uncorrected active minutes after children | Status |
|---|---|---|---|---|
| 1 | 1.1–1.4 | Spatial joins policy and graph, checks deterministic roster and failure handling | 3–6 | Complete |
| 2 | 2.1–2.4 | Turns joins movement and targeting, checks ordinary action and reaction paths | 3–7 | Complete |
| 3 | 3.1–3.4 | HUD joins projections to existing scene, checks controls without leaking positions | 3–7 | Complete |
| 4 | 4.1–4.4 | Coordinator compares campaign, replay and batch evidence, accounts for uncovered cases | 4–9 | Complete |
| root | 1–4 | Coordinator accepts combined live path and coverage, builds matching desktop and signed Android via usual procedure, records delivery separately | 5–15 | Complete |

## Execution and continuation

The 16 leaf tasks and five integrations are complete for the single-encounter scope. [Release evidence and limits](../../evidence/production/combat-engine/receipt.md) covers the individual checks and handoffs. [Combined automation](../../evidence/production/combat-engine/automation.md) records observations by task. Original effort ranges above are uncorrected. Comparable active timings were unavailable.

- [1 · Placement](../../evidence/production/combat-engine/placement/receipt.md) keeps versioned policies apart from generated positions. It preserves survivor identities and reports unavailable layouts.
- [2 · Turns](../../evidence/production/combat-engine/turns/receipt.md) supports spatial movement, interruptions, sight and enemy decisions without replacing the group resolver.
- [3 · Presentation](../../evidence/production/combat-engine/hud/receipt.md) attaches numbered visible targets to the current canvas, tracker and controls.
- [4 · Integration](../../evidence/production/combat-engine/receipt.md) recorded two real activations, one integrated phone-sized journey, matching replay and a cached 76-approach placement batch. The five conditional trials remain explicit. They all place when the neighboring danger has already been cleared in the example.
- Root activated the matching desktop and published signed Android 0.123 once. Initial receipt PUBLISHED awaiting phone pickup.

### Further requirements

The wider requirements remain open for merging unrelated threats mid-fight, admitting a distant companion during combat and classifying decorative objects for rules such as cover and difficult terrain. Current movement excludes untriggered dangers. Separate encounters resolve in sequence. A player can still play the prior group rules when no legal formation fits. Keep those cases distinct from demonstrated map play.
