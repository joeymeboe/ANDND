'use strict';
const assert=require('node:assert/strict');
const {authored}=require('../../campaign/character-build/index.cjs');
const {create}=require('../../campaign/character-build/engine.cjs');
const {keyOf}=require('../../campaign/character-build/validate.cjs');
const {templateCases,checkDenials}=require('../../campaign/engine-batch/template-cases.cjs');
const {row:training}=require('../../campaign/character-build/classes/example.cjs');
const {row:trail}=require('../../campaign/character-build/races/example.cjs');
const {row:study}=require('../../campaign/character-build/feats/example.cjs');
const parent={...study,id:'parent',source:{...study.source,digest:'a'.repeat(64)},data:{levels:[3,4,5]}};
const multi={...study,id:'multi',parent:parent.id,data:{minLevel:3,heldLevels:[3]},
  requires:[{award:'feat'},{switch:'optional'},{score:'int',min:20}],
  choices:[{id:'stats',count:2,options:['int','wis','cha','str']},{id:'other',count:1,options:['wis']}],
  grants:[{type:'ability',pick:'stats',amount:1},{type:'ability',pick:'other',amount:1}]};
const impossible={...multi,id:'impossible',data:{minLevel:6}};
const capped={...study,id:'capped',requires:[...study.requires,{score:'str',min:20}],
  choices:[],grants:[{type:'ability',amount:1,id:'str'}]};
const rules=[training,trail,study,parent,multi,impossible,capped];
const {rows,evaluate}=create([authored(rules.map(r=>({...keyOf(r),source:r.source})),rules)]);
const lookup=id=>rows.find(r=>r.id===id);
let count=0;
function probe(r){
  const fixture=templateCases(r,lookup);
  const {context,picks,denied}=fixture;
  const out=evaluate(keyOf(r),context,picks);
  assert(out.eligible&&out.grants.length,r.id+' '+out.reasons);
  const refusals=checkDenials(r,denied,evaluate);
  assert(refusals.length);
  count+=refusals.length;
  return {context,picks,checks:refusals.map(d=>d.boundary),effects:out.grants.map(g=>g.effect)};
}
assert.deepEqual(probe(training).checks,['level','class']);
assert.deepEqual(probe(trail).checks,['lineage']);
const single=probe(study);
assert.deepEqual(single.effects,[{type:'ability',id:'int',amount:1,before:19,after:20}]);
assert.deepEqual(single.checks,['award','owned','switch/feats','score/wis','cap/int','count/increase']);
const joined=probe(multi);
assert.equal(joined.context.level,4);
assert.equal(joined.context.approved.length,2);
assert.deepEqual(joined.picks,{stats:['cha','str'],other:['wis']});
assert(joined.checks.includes('distinct/stats')&&joined.checks.includes('switch/optional'));
for(const r of [impossible,capped])assert.equal(templateCases(r,lookup),null);
console.log('PASS generated character templates, 4 qualifying cases and',count,'refusals');
