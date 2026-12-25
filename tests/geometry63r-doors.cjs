'use strict';
const assert = require('node:assert/strict');
const {adapt} = require('../campaign/reconciliation69/benchmark/atlas.cjs');
const {reconcile,reachable} = require('../campaign/reconciliation69/index.cjs');
const cases = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
for (const [index,report] of cases.entries()) {
  const {plan,options} = adapt(report);
  const id = plan.floors[0].id;
  const left=[id,5,9], middle=[id,5,11], right=[id,14,20], annex=[id,14,28];
  const result = reconcile(plan,options);
  const reaches = (graph,a,b,keys=[]) => reachable(graph,keys,a).some(p=>String(p)===String(b));
  assert.equal(result.links.length,index ? 2 : 4);
  assert.equal(result.walkable.length,502);
  assert.equal(reaches(result,left,right),!index);
  assert.equal(reaches(result,right,left),!index);
  assert(reaches(result,right,middle));
  assert(!reaches(result,right,annex));
  assert(!reaches(result,annex,right));
  if (index) {
    assert(result.holds.some(h=>h.reason==='unconfirmed door'));
    continue;
  }
  // Explicit authority is supplied only for this control, never by the raster.
  const directed=structuredClone(plan);
  for (const d of directed.doors) d.oneWay=true;
  const oneWay=reconcile(directed,options);
  assert(reaches(oneWay,left,right) && !reaches(oneWay,right,left));
  const access=Object.fromEntries(plan.doors.map(d=>[d.id,{requires:['key'],reverseRequires:['key']}]));
  const locked=reconcile(plan,{...options,access});
  assert(!reaches(locked,left,right) && !reaches(locked,right,left));
  assert(reaches(locked,left,right,['key']) && reaches(locked,right,left,['key']));
}
console.log('3.3 inspection passed, two recovered thresholds, bidirectional, isolated annex, unresolved and explicit gates');
