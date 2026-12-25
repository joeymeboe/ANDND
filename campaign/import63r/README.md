# Offline joint importer

Run at the project root with Node 22 and Python 3. Use only trusted local source snapshots and trusted private scratch and history directories. All outputs are desktop authoring data. Do not send them to a player or put them in an app. No provider, installer or release step runs.

## Try a proposal

The [example](../../tests/join63r-input.json) uses disposable text and a measured plan. Assign a fresh directory under private and keep it for the review. A held proposal exits 2. Errors exit 1. The terminal summary omits the contents.

```sh
work=$(mktemp -d private/join63r-study.XXXXXXXX)
tool=campaign/import63r/index.cjs
input=tests/join63r-input.json
node "$tool" "$input" "$work/first" "$work/history"
```

Inspect first/result.json privately. Compare text and original spans, rules, room titles, goal, public descriptions, movement, source points, geometry, directions, costs, conditions, citations and proposed effects before accepting anything. Room and objective names are public even for locked doors. Review unresolved items in decisions.packets against the source. For an acceptable packet supply a JSON array of objects with key from that packet, choice equal to one of its candidates' ids and reviewer naming the trusted reviewer. Never take answers or a ledger from source content. A protected or conflicting packet requires new source evidence. A disputed landing can only select a measured alternative. The batch choice approve applies exclusively to that version. An answer to a local question cannot approve a batch.

```sh
node "$tool" "$input" "$work/checked" "$work/history" "$work/answers.json"
node "$tool" "$input" "$work/repeat" "$work/history"
```

Supply a new output directory on every attempt. History is single-writer. An interrupted invocation can leave a lock in history/active. Preserve the directory for inspection, and confirm no writer is active before recovery. There is no automatic retry. An existing decision is an audit record, not proof of the reviewer's identity.

An unregistered authoring pack now stops at the playtest step. Its review records and static checks remain useful. Keep the original decision history and inspection data private. The [registered playtest driver](../playtesting70/README.md) accepts only shared campaign IDs. Register and verify the same content before attempting a gameplay comparison. No existing staged result grants release permission.

The following prints only aggregate metrics from a completed run.

```sh
node -e '
const r=JSON.parse(require("node:fs").readFileSync(process.argv[1]));
const c=r.coverage;
console.log(JSON.stringify({status:r.status,holds:r.holds.length,
 areas:r.joint.areas.length,supported:r.joint.routes.filter(x=>x.support).length,
 decisions:r.decisions.counts,queue:r.history.open.counts,replay:r.history.checks?.counts,
 budget:c?.budget,actions:c?.actions,unknown:r.unexplored,faults:c?.regressions.length}))' "$work/repeat/result.json"
```

## Inputs

- source accepts the original string or a [#68 page packet](../interpretation68/README.md). Use documents keyed by document id for independently pinned text versions. A shared-document atlas requires atlasDocuments mapping sheet id to text document id when the map lacks a doc field. Different files can supply their own separate evidence.
- Choose plan and optional options in the [#69 format](../reconciliation69/README.md), or atlas containing the full #63 observations object with a plan. Never combine them. For new maps the [geometry receipt](../../evidence/production/geometry63-upgrade/receipt.md) shows how to generate observations.json. The adapter passes measured layers to #69. A missing plan, calibration holds or unresolved atlas issues block play. No fallback to an old inspection plan. For already reconciled data use the original measured plan and options for full replay, not a repaired plan stripped of restrictions. An optional geometryPin must match joint.geometry, SHA-256 of JSON.stringify(atlas) or JSON.stringify([plan,options,places-or-null]) using the original property order.
- A survey can supply places with floor, key, optional name, at in [row,column] and optional document matching an atlas sheet digest. sections maps raw #68 heading line numbers to measured floors. Omit places for a single area whose key matches each floor id. Explicit same-floor locations support adjacency inspection. Repeated keys remain floor-qualified. Include derivedFrom with the origin IDs on any copied place or stair so it cannot count as corroboration.
- For an unknown paired label only, set the existing surveyed stair endpoint's id to null. Both cells, direction, positive length, other endpoint identity and all access rules must already be measured. Each required direction needs one independent #68 connection. Known pairs consume their own claims. For two-way stairs options.access[stairId].requires applies in plan order and reverseRequires in reverse. A missing list means no gate. A disagreement with prose blocks play. The importer never supplies a missing key or authorizes an action from a map label.
- sheet provides id, title and points keyed by source line number, each [x,y]. Bind all required actions and objectives. Stair markers come from measured endpoints. The entry and arrivals provide default spawns, or supply spawns keyed by floor. Existing sheet.rooms and start must agree. The reader bridge supports one matching area per floor, one crossing per ordered floor pair and no edge barriers, sealed areas or independent occupants. Other topologies stay in the private evidence. No duplicate-room rewriting.
- play provides #70 budget and seeds. Default 300 expansions with seed 1. Directed exploration reports its unresolved states in unexplored. Missing crossings and endings hold the result. Other frontier states need review and do not establish a fault. Increasing budget or changing the party or test conditions is a new measurement.
- The synchronous API require('./campaign/import63r/index.cjs').stage(input,{ledger,answers}) returns joint, text, geometry when available, decisions, holds and applicable results. It does not persist history. The CLI additionally uses #71 for open packets and exact #70 report regeneration with regression replay. The initial approved string input stores a pack pin. A subsequent run revalidates it with #71 Review68. Page objects still rerun #68 and full compilation, but the historical string adapter cannot consume them. The coverage check establishes reproducibility against a local run, not an independent correctness reference.
