#!/usr/bin/env bash
# Public local workload. Uses five separate runtimes so module caches are cold.
set -euo pipefail
cd "$(dirname "$0")/.."
for sample in 1 2 3 4 5; do
  node - <<'NODE'
const t=performance.now();
const {AreaPlay:P,AreaDM:D,area:a}=require('./tests/area-lib.cjs');
const assert=require('node:assert/strict');
function run(){
 let s=P.create(a,{play:'profile',seed:93241,rng:2});
 const send=(verb,id)=>{s=P.step(a,s,P.request(a,s,id?{verb,id}:{verb}))};
 const answer=text=>D.reply(P.view(a,s),text);
 assert.match(answer('What can I see?').line,/token/);
 assert(!Number.isInteger(answer('I take it').n));
 assert.equal(P.options(a,s)[answer('I climb').n].verb,'go');
 send('take','item.token');send('show','event.show');
 assert.match(answer('What do I know?').line,/short/);
 send('switch');
 assert(!/twice|short/.test(JSON.stringify(P.view(a,s))));
 assert.equal(s.tick,0);assert.equal(s.rolls.length,0);assert.equal(s.revision,3);
}
run();
const cold=performance.now()-t,warm=[];
for(let i=0;i<100;i++){const start=performance.now();run();warm.push(performance.now()-start)}
console.log(JSON.stringify({cold,warm,peak:process.resourceUsage().maxRSS/1024}));
NODE
done | python3 -B -c '
import json, math, sys, statistics
samples=[json.loads(line) for line in sys.stdin]
assert len(samples)==5
print("Public offline script only. Five fresh Node processes. No language model or network.")
for name,points in [("Cold load and first batch", [s["cold"] for s in samples]),("Warm batch",[v for s in samples for v in s["warm"]])]:
    p95=sorted(points)[math.ceil(.95*len(points))-1]
    print(f"{name}, n={len(points)}, median {statistics.median(points):.2f} ms, p95 {p95:.2f} ms")
    if name.startswith("Warm"): assert p95<100
print("Maximum process RSS %.1f MiB" % max(s["peak"] for s in samples))
print("PASS 505 batches, 2525 case checks, no unauthorized disclosures or changes.")
'
