# Forge 63 offline workflow

Use a trusted local operator, a private JSON plan and one private work directory per exam. Keep an immutable copy of the original plan and record any amendments. Give authors only their assigned outbox packet. Treat all source text and proposals as data. Never give a worker approval files, player data, access to release tools or a provider key.

## Author a campaign

Start with this plan for the original example. For other inputs, use the exact UTF-8 text and its SHA-256. Freeze the authorized scope, exclusions, credits, mandatory obligations and intended paths before evaluation.

```json
{
  "mode":"author",
  "id":"bell",
  "brief":"Use a token gate and a returning route. Cite every obligation.",
  "sources":[{
    "id":"raw",
    "text":"At the pier, the ferryman can offer a token.\nTake it to enter the tower and return freely.\nDefeat a sentry and ring the bell to earn passage.",
    "sha256":"33f0088e2dfc0ffbde86ed27104cf5f899b8d2c12233919c6875918796fddd90"
  }],
  "requirements":[
    {"id":"ferry","source":"raw:1"},
    {"id":"crossing","source":"raw:2"},
    {"id":"victory","source":"raw:3"}
  ],
  "summary":"Explore the river tower.",
  "credits":"Original fixture.",
  "paths":[{"order":["ask","token","enter","return","enter","guard","ring","goal"]}],
  "budget":0
}
```

Include `records` in each requirement to pin exact bindings when known. Otherwise the author supplies those IDs. Omit requirements to request one binding per nonblank source line, including headings. Explicit lists are better for long surveys or multiple obligations on one line. Include `exclude` for protected strings. A nonempty `holds` list blocks the run. Use only material authorized for local processing.

```sh
export NODE_PATH="${NODE_PATH:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
node campaign/forge63/index.cjs private/plan.json private/exam --kind astra
```

Use `--kind astra` only for actual delegated work. Omit it for file fixtures. Open the pending ticket in `private/exam/queue/outbox`. Return a JSON envelope with the same `ticket`, a `results` array containing `{"id":"author","value":SPEC}`, and optional measured `usage` with cachedInput, uncachedInput and output. SPEC is the complete [version 1 adventure](compile/example.json), including unchanged sources, ID, exclusions and requirement pins. Supply JSON objects directly, never executable content or a path. Save the complete envelope atomically in `queue/inbox` with the same filename. Repeat the command. A trusted offline executable can replace file handoff with `--exec /absolute/worker` reading one envelope request on stdin and returning its reply on stdout.

Exit 2 means pending or held. Exit 1 means invocation failure. Read `latest.json` and the per-call receipt. The queue retains metrics and original ticket files. `repair.json` records the latest candidate, holds, attempts, trace, remaining uncertainty and restored paths. Archive earlier candidates when changing plans. Missing paths may be filled in after drafting without redispatch. An edited plan requires renewed approval. Use a new scoped brief to request a revised draft. Supply a reviewed repair through plan.patch only under the repair contract. Record stable event IDs via `--review ID` or `--intervention ID` when applicable.

After compilation the current reader stops with `unregistered-draft`. The `authoring` result lists the verified draft revision, areas, actions, gates, triggers and possible endings. `trace` stays null. Supplied paths, search budgets, reviewer pins and campaign names cannot register a draft. A repair that reaches only this check remains rolled back, with its checked inventory under `rejected.authoring`. Keep its prior result to avoid repeated attempts. Repeating the queue job reuses the validated author proposal.

## Resolve scoped evidence

Use `{"mode":"resolve","input":"Room pier: Pier","options":{"all":true}}` or native #68 input. Answer each ticket job with its own ID and a value matching [the resolution contract](resolve/README.md). Repeat the command for pending batches. Inspect `resolution.json` for checked claims, automatic candidates, holds and geometry requests. With no template this mode ends after evidence checking. For compilation add a trusted `template` containing the spec with raw source and claim-bound requirements, plus plan-level id, summary, credits and paths. The driver inserts the input, options and fresh answers. Compilation verifies the claim bindings. Unsupported mappings remain held.

## Registration and review

Review scope, permissions, hidden content, coverage, changes and credits independently. Keep decisions outside the work directory. A future registration requires a reviewed shared reader and recovery binding, then a fresh check of the intended journeys. The old app catalog packager is held. No browser launch, installation or release is authorized by the authoring inventory.

The JS API is `await require('./campaign/forge63/index.cjs').run(plan,{dir,kind,worker,review,intervention})`. Only dir is required. A worker takes a queue packet and returns a reply envelope. Preserve earlier installation receipts for the historical `undo` procedure.
