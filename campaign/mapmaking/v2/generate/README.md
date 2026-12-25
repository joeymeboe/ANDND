# Mapmaking V2.2

[Plan](../../../../design/production/mapmaking-v22.md) · [Benchmark and release](../../../../evidence/production/mapmaking/v22/root/receipt.md) · [V2.1 manager](../manager/README.md)

The generator converts a registered survey, a calibrated plan when available, and an inventory into a proposed scene. Run from the project root using Node 22 and the existing local Playwright and Chromium installation. Set `CHROME` for the executable if it differs from `/tmp/chromium`. Keep every input, capture, review decision and scene under the private workspace. The runner uses disposable journals and an offline WebGL browser.

## Run a batch

Use a new name. Choose the sample before inspecting its results. The default freezes every still-unbuilt entry in the original V2 assessment except those already live. Add `shell` to the freeze command to select empty existing scenes instead.

```sh
node campaign/mapmaking/v2/generate/trial.cjs freeze study01
node campaign/mapmaking/v2/generate/trial.cjs run study01 first
node campaign/mapmaking/v2/generate/trial.cjs score study01 first
node campaign/mapmaking/v2/generate/queue.cjs study01
```

Outputs live under `private/mapmaking/v2/study01/`. The cohort records source, assessment, original live catalog and reader hashes. A changed baseline requires a new named batch. A run writes build records, visits, frame hashes and image references. A frozen batch can be scored again after deployment. Its queue remains an archive and skips names already live.

Use `build`, `play`, and `render` separately in place of `run` to separate CPU work and browser launch. A render retry uses existing frame pairs and skips successes. Give a new label and one-based roster ordinals to revisit only affected cases. Record any intervention in the private `events.json` array as an object with `kind`, `description` and optionally the source `id`. Keep the first complete result and score in chronological order.

```sh
node campaign/mapmaking/v2/generate/trial.cjs run study01 revised 2 5
node campaign/mapmaking/v2/generate/trial.cjs score study01 first revised
node campaign/mapmaking/v2/generate/queue.cjs study01
```

The latest attempt for each identity wins, including failures. `queue.json` indexes original ordinal numbers by missing measurements, structures, object mappings, observation, route, and review needs. Groups can overlap. Its summary counts one primary issue per case. Assess visible pieces separately from a successful return trip. A failed approach may reflect an encounter. Never modify the party, skip an encounter or unlock an unavailable action to improve the score.

## Other campaigns

Instantiate one session per source set. Supply an input row, a register with matching contacts, actions and immutable walkable samples, and optional calibrated pixels or authored survey data. The loader can reuse the private source dossier for the current campaign. For a new source use the same registration format and a brief of structured objects. For example, in a script beside this guide, with `input` and `register` already loaded,

```js
const generator = require('./index.cjs').session();
const result = await generator.generate(input, register, {
  archive: false,
  brief: {objects: [
    {type: 'table', id: 'base'},
    {type: 'cup-set', on: 'base'},
    {kind: 'chair', count: 2, around: 'base'}
  ]}
});
```

Use this snippet in an async function. The geometry branch extracts proposed wall loops and compares contacts with registered measurements. It does not read arbitrary adventure PDFs. The contents branch uses stock, supports, relationship and clearance constraints. Inspect `result.row` for unsupported objects, refusals and holds. Unmeasured boundaries and partial visibility continue to restrict the output. No placement creates an action.

## Release an interior

The trial runner cannot approve a room. For a new room with unchanged measured geometry and complete evidence, the queue provides a pending `draft` object. Copy that object into a separate decision file beside the cohort. An independent reviewer must check the source, exceptions, both views at each width, actual controls and returned state. Enter reviewer, visual findings and evidence for every original note. Only after acceptance set decision to `approve`. Leave the hashes unchanged. A changed catalog invalidates pending decisions.

```sh
node campaign/mapmaking/v2/generate/approve.cjs stage private/mapmaking/v2/study01/decision.json
node campaign/mapmaking/v2/generate/approve.cjs publish private/mapmaking/v2/study01/decision.json
node campaign/mapmaking/v2/manager/index.cjs report
node campaign/mapmaking/v2/release/manage.cjs status live
```

Stage is optional. Publish repeats the same regeneration and isolated comparison, then commits one approved record through the existing two-catalog transaction. It compares both frames after normalizing session-specific choice tokens. A changed frame blocks publication. The original trial remains marked preview. This route covers complete, open interiors on registered geometry reached from a fresh disposable campaign. Supplementary geometry, earned routes, partial views, stateful controls and unresolved objects need further evidence in the authoring and review workflow. Use the existing release manager for previously authored studies.
