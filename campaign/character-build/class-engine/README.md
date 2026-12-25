# Class engine v2

Desktop authoring and simulation for one party member at a time. [Current results](../../../evidence/production/character-engines/v2/receipt.md) separate progression, effect evidence and playable levels. All examples use disposable characters. Nothing here awards a level, updates the phone or reads a campaign save.

## Inspect a class or reproduce a power issue

Run from the project root with Node 22. Without arguments the inspector lists accepted paths and entry levels. Add `--full` to a case for the complete choices and grants.

```sh
node campaign/character-build/class-engine/inspect.cjs --path champion --actor ally --level 5
node campaign/character-build/class-engine/inspect.cjs --path mystic-avatar --level 3
node campaign/character-build/class-engine/inspect.cjs --power mystic/mode/exp-titanic-presence/exp-provoke/2
node campaign/character-build/class-engine/inspect.cjs --power mystic/mode/psychic-assault/psionic-blast/5
```

Copy an exact power ID from the classPowers queue. The generator picks Soul Knife by default for its open discipline choice. It uses a regular learning slot unless the Order already grants that power. Pass a different Mystic path or level to reproduce a specific build. The default level is the earliest reviewed activation, or the source minimum for a held price. A held result includes the reason and has no turn action. An earlier level shows `later`. A supported price records offline effect evidence. Only `hasTurnAction` identifies a binding to this particular turn simulator. A legal target and enough resources are still required.

## Programmatic use

```js
const engine = require('./campaign/character-build/index.cjs').classEngine();
const start = engine.build({cls:'fighter', path:'champion', actor:'hero', level:2});
const third = engine.advance(start, {'growth-subclass':['champion']});
const verified = engine.replay(JSON.parse(JSON.stringify(third)));
const {earned, inactive, powers, actions} = engine.plan(verified);
```

`build` accepts a map of complete picks by level. Omitted levels use reviewed defaults. `advance` takes complete next-level picks or uses the default. The engine replays earlier grants and checks the seat, acquisition history and path entry at each step. This is a consistency check for fixtures. It cannot authenticate a player save. `example(id, options)` returns a build, its selected evidence row and matching cards. `coverage()` returns a copy of the reviewed Mystic price, focus and talent records. Open a fresh process after changing source inputs.

## Rehearse one turn

Use the small synthetic scene in [the targeted example](../../../tests/class-engine-targets.cjs) as a host. Pass `engine.turn(build, {scene,units,draws,balances})` a validated grouped encounter, effective defenses and HP, a deterministic draw sequence, and optional lower resource balances. For isolated later-level experiments, `projectLevel:true` permits an earlier field observer of the same class, subclass and seat. It keeps the observed positions, visibility, HP and available balances. A projection cannot demonstrate phone progression.

Start with `turn.start()`, then choose an offer from `turn.options(state)`. Send only the actor, offer, revision and unique request ID to `turn.send(state, command)`. It returns a fresh journal. Repeating the exact request has no extra cost. Use `checkpoint` and `restore` for fixture replay. Keep the state, defenses and draws private to the authoring host.

- [Feature declarations](actions.json) bind native self or touch healing to earned resources. A new action using these payment and healing shapes can be added by data.
- [The compiler](actions.cjs) infers direct single-target cards from the reviewed Mystic source, exact prices, choice of damage type, level and timing. It leaves sustained, multi-target and conditional powers to their own handlers.
- [Target selection](targets.cjs) uses witnessed living creatures in the current connected field. It combines the existing distance, sight and cover checks. A dead target cannot be selected again. This simulation does not run another character's turn, recompute the scene after movement or write effects back into the encounter.

## Batch and maintenance

```sh
node campaign/engine-batch/run.cjs --only classGrowth,classPowers
node campaign/character-build/class-engine/reader-review.cjs 41 42 --worker 41
```

Use the [batch options](../../engine-batch/README.md) to save or reuse evidence. The growth pass uses native progression for ordinary paths and separately exercises the compact Mystic reader. The power pass verifies reviewed changes through N235. Extend the reviewed sequence and verify writer and source changes before advancing that evidence boundary.

When the game reader changes, compare the last approved version to the new worker manifest. Use `--worker` when a class catalog revision uses an existing worker number. Review the changed files. The optional `--candidate` flag writes a fresh manifest only if the worker agrees on all tracked files. Acceptance remains separate in [the source registry](../classes/sources.cjs).

For [Mystic through level 5 without Clairvoyant](../../../evidence/production/character-engines/mystic5/receipt.md), use `node tests/mystic5-advancement.cjs` for the two-role matrix and `node campaign/character-build/class-engine/mystic-run.cjs` for the independent power sweep. The latter groups legal learning choices into disposable Soul Knife builds. The compact reader uses its own smaller menu.
