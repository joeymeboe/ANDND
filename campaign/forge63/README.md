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

Each path uses either `order` with automatic combat or `ids` with explicit commands. The first path must finish in the ready standard party, seed 1–2147483646, using automatic approaches. The app taps each command on this path. Additional engine traces may use explicit walks or reverse party order. Default restore checks every checkpoint. Use `"restore":"final"` for one full replay on a long path. The default search budget is 64. Budget 0 verifies supplied paths alone and requires coverage of all tracked records and endings. Remaining unexplored alternatives are reported as unknown.

## Resolve scoped evidence

Use `{"mode":"resolve","input":"Room pier: Pier","options":{"all":true}}` or native #68 input. Answer each ticket job with its own ID and a value matching [the resolution contract](resolve/README.md). Repeat the command for pending batches. Inspect `resolution.json` for checked claims, automatic candidates, holds and geometry requests. With no template this mode ends after evidence checking. For compilation add a trusted `template` containing the spec with raw source and claim-bound requirements, plus plan-level id, summary, credits and paths. The driver inserts the input, options and fresh answers. Compilation verifies the claim bindings. Unsupported mappings remain held.

## Independent review and installation

Review the original scope, actual source permissions, hidden content, coverage, repair changes, full candidate and credits. A cited binding alone cannot establish fidelity. The local operator is the trust boundary. There is no authentication of reviewers on a shared account. Keep approval outside the work directory. Never copy a grant from a reply or use automatic self-approval. For an eligible candidate the reviewer supplies exactly `{"pin":"CURRENT_PIN","reviewed":true,"permission":"stage","holds":[]}`. The pin covers plan, proposal, checked spec, entry and mandatory traces.

```sh
node campaign/forge63/index.cjs private/plan.json private/exam --approval private/review.json
```

Chromium defaults to /tmp/chromium, overridable with CHROME. The reader assembles a fresh catalog copy and uses an isolated browser with requests intercepted locally. Each approved run retests app controls. Only a successful receipt with `stage.app.complete` counts. Treat any abandoned temporary directory as unverified.

For a separately authorized installation use permission `install` and add `--install PATH` pointing to an existing real #66 catalog outside the work directory. Use a disposable copy for tests. Operate with a single trusted writer. Only the approved manifest and verified pack are added. Identical entries are reused. Changed entries are refused. No release is performed.

The JS API is `await require('./campaign/forge63/index.cjs').run(plan,{dir,kind,worker,approval,install,review,intervention})`. Only dir is required. A worker takes a queue packet and returns a reply envelope. To withdraw a newly added unchanged entry, use `undo(directory,receipt.stage.installation)` with its original creation receipt. This moves the entry into a hidden archive and returns its location. No save files are accessed. Keep receipts private.
