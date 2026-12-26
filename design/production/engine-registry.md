# Central engine registry · Brain Tree XX

Revision 1 · N = 4, M = 2 · 16 leaves and five integrations, 21 nodes fully expanded. Plan and implement. Tree and batch name `engine-registry`. Numeric prefixes give parents at depth 1, leaves at depth 2. Top-level numbers belong to root at depth 0.

## Brief and interfaces

Developers should find the existing game system for each change, its source revision, dependencies, supported behavior, Brain Tree progress and remaining gaps without manually recounting files. A developer changing a shared system can see the other features to recheck before they reach players. No phone, save, gameplay, publishing, provider or Git configuration changes. Use the existing automation report for unattended refresh and a live command for direct queries. Accept when the current 58 listed systems can be browsed, dependencies resolve, progress has an explicit source or an unknown status, and a real report after an input change updates the output without a manual rebuild. Expose exceptions; never turn an inferred link or a passed schedule check into gameplay acceptance.

Shared reference contract, available immediately. Each tools/engine_registry/catalog/*.json holds a list of records. Required keys id (stable kebab-case), name, group (world/campaign/characters/gameplay/infrastructure/development), capability (one sentence), sources (nonempty list of public file paths or fnmatch patterns), depends (list of direct system IDs), plans (list of related design Markdown paths, primary first), limit (concise reviewed scope or gap). Optional version (documented engine edition), todo (integer primary item), coverage (dedicated/shared/related/none), state (override for ambiguous evidence such as retired trials or a pause). Record only attested details, no private files, generated documents as inputs, or mutable completion counts in metadata. Dependencies describe major logical inputs, not circular runtime callbacks. Completion reader progress(row, texts) takes this record and a mapping of project-relative paths to Markdown strings. Returns a JSON object with status, done, total, percent, source. Nulls for unavailable metrics. Coordinator owns the loader, rendering, checks, automation and remaining records.

No supplied budget or deadline. All windows below are uncorrected active minutes starting when listed prerequisites pass, or at assignment for independent tasks. Moderate uncertainty from heterogeneous older records. Four parallel roles, sequential work within each role as needed. No external waits expected. Elapsed time follows the slowest branch and final integration. Keep results and first unfinished work here. Contributors report against task IDs.

## Execution schedule

| ID | Depends | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 1.1 | — | Index world generation and maps from the six named authoring systems | All six map to public source and plan or declared gap | World uses local readers and guides | Identify generation to reuse | Assignment, 2–4 | Trace paths into world.json and inspect scope | complete |
| 1.2 | — | Index movement, sight, rendering, camera and world generation | Five distinct records with source matches | World reads client and campaign | Locate player-facing consumers | Assignment, 2–4 | Verify remaining world IDs and boundaries | complete |
| 1.3 | — | Map compiler, loader, runtime, interpretation, gameplay and consequence tools | Six records distinguish offline from live | World traces import and shared code | Preserve shared runtime decisions | Assignment, 2–5 | Inspect source and historical holds | complete |
| 1.4 | — | Document quest, DM, memory and Forge scope and inputs | Five records with resolvable paths | World reads operator and DM guides | Avoid conflating chat and gameplay | Assignment, 2–4 | Check campaign.json and flag gaps | complete |
| 2.1 | — | Register builder, assets, rig and imports | Four records with distinct ownership | Character reads tools and UI | Identify visual changes | Assignment, 2–4 | Map source files to characters.json | complete |
| 2.2 | — | Register classes, races, feats, Mystic, spell pair and packs | Seven records link reviewed scope | Character uses rule builder guides | Avoid false availability | Assignment, 3–6 | Compare readers and builder limits | complete |
| 2.3 | — | Index rules, combat, tactics, actions, magic effects and movement | Six records link actual execution | Character traces rule handlers | Expose shared dependencies | Assignment, 2–5 | Verify gameplay.json decisions | complete |
| 2.4 | — | Index inventory, progression, rules options, dice, audio and speech | Six records with source and coverage | Character uses public catalog and plans | Identify support boundaries | Assignment, 2–4 | Check overlap and links | complete |
| 3.1 | — | Read changing TODO evidence for identified items | Changed counts and missing entries handled in fixtures | Progress uses Python and TODO.md | Show grounded status | Assignment, 2–5 | Implement progress.py and verify | complete |
| 3.2 | — | Count explicit current schedule states for dedicated plans | Only complete identified schedules supply fractions | Progress uses tree validator or scoped parsing | Avoid guessing from prose | Assignment, 2–6 | Test changed and invalid rows | complete |
| 3.3 | 3.1,3.2 | Resolve conflicting, retired and unknown coverage | Overrides win and shared references never inflate totals | Progress uses catalog contract | Preserve uncertainty | After both readers, 2–4 | Exercise conservative fallback | complete |
| 3.4 | 3.3 | Verify status changes with representative current formats | Independent tests pass positive and negative cases | Progress uses local fixtures | Catch future drift | After 3.3, 1–3 | Record results and exceptions | complete |
| 4.1 | — | Index infrastructure and development and validate the catalog | 13 additional records, reject duplicate IDs, missing paths and broken relationships | Coordinator uses public source snapshot | Trust the index | Assignment, 4–8 | Implement catalog and validation, test malformed inputs | complete |
| 4.2 | 4.1 | Render human and machine views with revisions and impact lookup | Queries and deterministic output agree, edits affect relevant rows | Coordinator uses Python and public inputs | One source for people and automation | After 4.1, 4–8 | Implement CLI and compare fixtures | complete |
| 4.3 | 4.2 | Connect automatic refresh to normal development reports | Integration changes generated file, repeated run leaves bytes alone | Coordinator uses existing runner | Eliminate manual updates | After 4.2, 3–6 | Wire trigger and verify failure handling | complete |
| 4.4 | 1,2,3,4.3 | Demonstrate end-to-end on real workspace and isolated changes | All 58 present, edits, additions and invalid input exercised without player data | Coordinator uses offline checks | Verify automatic use | After joins, 3–7 | Inspect actual document, record results and link instructions | complete |

## Integration schedule

| ID | Depends | Owner and uncorrected allowance | Method and acceptance | Status |
|---|---|---|---|---|
| 1 | 1.1,1.2,1.3,1.4 | World and coordinator after leaves, 1–3 | Match 22 distinct world and campaign entries to source and plans | complete |
| 2 | 2.1,2.2,2.3,2.4 | Character and coordinator after leaves, 1–3 | Match 23 character and gameplay systems and review scope | complete |
| 3 | 3.1,3.2,3.3,3.4 | Progress and coordinator after leaves, 1–3 | Check returned provenance on live and synthetic schedules | complete |
| 4 | 4.1,4.2,4.3,4.4 | Coordinator after leaves, 2–4 | Confirm CLI and automatic refresh reproduce same document and diagnostics | complete |
| root | 1,2,3,4 | Coordinator after joins, 1–3 | Check coverage, dependency and update evidence, combine automation findings and preserve open limitations | complete |

## Evidence and continuation

Plan confirmed with the shape helper. The four roles used the same interface contract. All 16 leaf outputs and five integrations were checked.

### Results by task

- 1.1–1.4 and 1 · The [world](../../tools/engine_registry/catalog/world.json) and [campaign](../../tools/engine_registry/catalog/campaign.json) records cover 11 systems each. Verified source paths and review limits including the difference between authoring a pack and running it. The former selector, packaging holds and historical replay have explicit review notes.
- 2.1–2.4 and 2 · [Characters](../../tools/engine_registry/catalog/characters.json) and [gameplay](../../tools/engine_registry/catalog/gameplay.json) cover 11 and 12 systems. Matched source and plan links. Builder V2's display checks are distinct from #5. #36's earlier trial is labeled superseded without a percentage.
- 3.1–3.4 and 3 · [Evidence reader](../../tools/engine_registry/progress.py) and [synthetic cases](../../tests/engine-progress.py) passed. Confirmed Save V3 and Character Builder V2 at 21/21, Room Builder at 25/31, Mystic at 21/43 and local agents paused. The optional exact section selects the current Publishing V2 table (13/13) in a document also containing V1. Combined and malformed records do not imply additional acceptance.
- 4.1 and 4.2 · Added five [infrastructure](../../tools/engine_registry/catalog/infrastructure.json) and eight [development](../../tools/engine_registry/catalog/development.json) records. [Live lookup](../../tools/engines.py) and [registry checks](../../tests/engine-registry.py) passed for IDs, paths, dependency cycles, direct and inherited revisions, changed counts, additions, removals, explicit stop signals and overwrite protection. The rig file led to two direct matches and six downstream systems. Manual review confirmed all 64 page anchors and 347 links, including seven line references, plus the links from project guides.
- 4.3 and 4.4 · The [runner fixture](../../tests/automation-runner.py) now exercises the normal command in disposable Git. The first run overlapped ongoing edits and caught missing fixture inputs. Added the registry's own module coverage and validation fixture to the simulation. Verified automatic regeneration, unchanged modification time on repeat, new candidate detection, read-only history and preservation on invalid input, failed checks, pause and mid-check drift. Independent review led to normalizing relative paths, excluding the verified index from unmatched fixtures and rendering before the final snapshot comparison.
- 4 and root · The normal engine-registry batch generated [the page](../engines.md). The four checks (runner, engine-index, engine-progress and schedule) passed. [Operator instructions](../../tools/engine_registry/README.md) and project guidance now point to the same index. The live JSON showed 58 IDs, 95 direct relationships, 1,585 unique public source files and 120 unique linked documents. 32 percentages were sourced and 26 results used descriptive status. The scan found no unassigned candidates under its naming rules. These counts describe this integration only. The registry supersedes them as the project changes.

### Automation and limits

Normal reports reuse the public snapshot, validate the catalog, regenerate the index and list impact. Direct queries reflect current files between batches. The source scan links disabled paths for manual inspection. Updates to support claims, editions, out-of-pattern files and dependency intent still need review. It cannot discover the semantics of an arbitrary new system from a filename. No app build, release or save operations were required.

Batch observations, results and role counters use the existing private engine-registry reports. Counters remain provisional, unavailable readings are not zero and no token savings are claimed. No blocked work in this tree. For a new system add a catalog definition, then use the usual report.
