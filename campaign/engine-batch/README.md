# Offline engine batches

[Results](../../evidence/production/engine-batch/receipt.md) · [Operating decisions](../../design/production/engine-batch.md) · [Mapmaking reference](../mapmaking/v2/generate/README.md) · [Spell builder](../spell-build/README.md)

Use Node 22 from the project root. The tools use reviewed local files and disposable examples. They never choose a live party, publish a catalog, change a setting, spend a slot or call a model.

```sh
node campaign/engine-batch/run.cjs
node campaign/engine-batch/run.cjs --from engines01 --save study02
node campaign/engine-batch/run.cjs --from engines01 --only characters,spells --target 5
node campaign/engine-batch/run.cjs --only classGrowth,classPowers
node campaign/engine-batch/inspect.cjs engines01 spells guidance
node campaign/engine-batch/inspect.cjs engines01 characters mystic-discipline/exp-nomadic-legend/exp-bestow-knowledge@mystic.2017.1
```

Without `--save`, results go to the terminal. Use a new lowercase name for each saved run. The original local reference is `private/engine-batch/engines01/`. A checkout without that reference can create a new baseline with `--save baseline`. Keep those files local. Use full runs for handoff. A scoped run compares only the selected builders and joins only those it has. It never imports unselected results into a new batch.

## Read the result

- `summary.json` lists successes, failures, reused builders and measurements. **Ready** means the specific offline preview passed. **Review** flags an unresolved decision or failed check. **Held** identifies a dependency or a deliberate exclusion. None of these states is permission to play or sign off a task.
- `queue.json` groups exact IDs by builder, status, cause and next step. Groups overlap. They are sorted by size to show repeated work. Use [TODO](../../TODO.md) for priority.
- `progression.json` lists classes, paths, supported depths and the first missing steps. `impact.json` connects spell IDs to character and magic rows. Changes include old links removed in the new run. Candidate dependencies confer no access.
- `delta.json` lists additions, changes, removals and regressions, plus an unchanged count. With no earlier result all identities are additions. A changed implementation can produce identical examples. Match behavior to its own evidence before signing off.
- `snapshot.json` stores the input hashes, summaries and rows for each successful builder. Use `inspect.cjs` to view one row with its dependencies and consumers. A stale snapshot still supports historical inspection and returns exit code 2. `SHA256SUMS` is written last. These are local integrity checks, never independent approvals.

Each builder runs in its own Node worker with an isolated module cache. The [worker](worker.cjs) records the public modules and directly read data, including VM scripts. Use synchronous, named public file reads and explicit imports for new adapters. Do not add implicit directory discovery, environment-dependent inputs, external requests or live records. Builders are trusted source code. Run a new baseline when changing the input discovery strategy. A previous builder can be reused only for the same Node version and matching recorded inputs. The joins and progression report are always recomputed. A changed input rebuilds its entire affected builder. Individual rows are compared after that build.

If an engine fails, its old rows are excluded and the other engines can still finish. Exit code 1 reports failed builders, broken cross-engine links, missing effect policies or an invalid command. Read the `failed` section before considering coverage. Fix the specific cause and resume with `--from` and a fresh name. A partial baseline can reuse successful builders. Use the last complete baseline for the final change comparison. A damaged or incomplete snapshot cannot supply cached evidence.

## Encounter placement

Use `node campaign/engine-batch/run.cjs --only encounters --save combat01` for a private geometry check. The default public batch omits this adapter. It uses the eight reviewed production authoring inputs listed in [worker.cjs](worker.cjs). Run `node campaign/engine-batch/run.cjs --only encounters --from combat01` to reuse unchanged inputs. A policy or survey change rebuilds this adapter. A HUD change does not. Use a new name to save changed results.

Each row represents a particular slot and approach. The solo example leads with the second character. The pair leads with the primary character and includes a follower. Occupancy, sight and admission are evaluated again during real play. A blocked first attempt stays in the queue even when a separate synthetic trial can place the roster after a nearby trigger is cleared. No campaign is changed.

Use a row ID from the saved queue to examine a blocked approach. Pass `solo` or `pair`. Add `after` only for a case with an alternate trial. Keep diagrams in the private working directory.

```sh
node campaign/engine-batch/encounters.cjs combat01 "$row" pair > private/engine-batch/approach.svg
```

See [placement policies and inputs](../../evidence/production/combat-engine/placement/receipt.md) and [what the journey actually verified](../../evidence/production/combat-engine/receipt.md).

## Class progression

The default target is **5**. The diagnostic switches `--target 12` and `--target 20` project the later work without raising level limits. Reaching a target in the report requires consecutive examples for both seats on every selectable path. A path starts at its own entry level after the parent levels. The report distinguishes a best path from the depth common to all paths. It lists disabled historical paths and grant-only references separately. Artificer currently has a reference only. Confirm its class reader before treating it as a selectable class.

Use the generated cases to develop and verify one missing step at a time. Pair a disposable advancement award with the previous sheet, replay it and refuse a repeated award. The list of future cases is a plan. It does not create a working level or change the Death House award limit. The Mystic preview still requires actual effects, recovery and client acceptance for item #4.

## What each builder does

| Builder | Output and limits |
|---|---|
| [classGrowth](classGrowth.cjs) · opt-in | Advances default builds sequentially for both seats. Checks the separate Mystic game reader alongside the desktop preview. |
| [classPowers](classPowers.cjs) · opt-in | Reconciles Mystic costs, talents, focuses and delayed starts. Pass an exact row ID to the [class inspector](../character-build/class-engine/README.md) for a reproducible example. |
| [characters](characters.cjs) | Joins reviewed classes, origins, feats and powers. Tries choices, both party roles for classes, grant reuse, prerequisites and legal power costs. [Template cases](template-cases.cjs) generate qualifying picks and denial examples. Unsolved examples stay in review. |
| [spells](spells.cjs) | Compiles and binds the current book. Compares against independent evidence, reference paths and actual reader inventory. No spell is cast. |
| [magic](magic.cjs) | Checks distinct shape, material and phase combinations in normal and reduced motion. Validates drawing commands. A silent branch can be intentional. Pixel appearance and in-map playback need separate evidence. |
| [preferences](preferences.cjs) | Generates a default case, each single change and extra selections to cover all pairs of values. Checks normalized storage and replay, separate from gameplay behavior. |
| [quests](quests.cjs) | Checks confirmed and cancelled Mine patrol approaches with two synthetic party orders, restoring each branch through the registered reader. The shared reader requires its [fixed authoring inputs](../playtesting70/inputs.json) and intro map. Lantern definitions remain under authoring, with execution grouped as held. Timed goals and unrestricted dialogue have no current witness. |

Run only the affected check under [tests/engine-batch](../../tests/engine-batch). [run.cjs](../../tests/engine-batch/run.cjs) covers invalidation, a failed sibling, damaged input, change grouping and progression boundaries with small fixtures.
