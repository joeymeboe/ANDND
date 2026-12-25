'use strict';
// Reconcile saved outputs only. No menu, roll, session or network.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const {report}=require('./overnight-debit.cjs');
const {review}=require('../../campaign/engine-batch/overnight-debit-materials.cjs');
const library=require('../spell-source-join.cjs');
const pins={};
function read(rel){
  const file='evidence/production/spells/overnight/'+rel+'.json';
  const bytes=readFileSync(resolve(__dirname,'../..',file));
  pins[file]=createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const paid=read('debit/report'),initial=read('debit/checkpoint'),materials=read('debit/materials');
const prior=read('quotes/report'),native=read('routes/report');
assert.deepEqual(paid,report(paid.rows));
assert.deepEqual(paid.holds,[]);assert.deepEqual(paid.missing,[]);
assert.equal(paid.summary.ids,prior.ids);
assert.equal(paid.summary.castPairs,prior.quotedRanks);
assert.equal(paid.rows.length,new Set(paid.rows.map(r=>r.seal)).size);
for(const r of initial)assert(paid.rows.some(x=>x.seal===r.seal));
const byId=new Map(paid.rows.map(r=>[r.id,[]])),all=new Set();
const overlap={};
for(const [mode,r] of Object.entries(native.routes)){
  const catalog=new Set([...r.enriched,...r.nativeLabel,...r.otherOnly]);
  assert.equal(catalog.size,r.all);
  overlap[mode]=[...catalog].filter(id=>byId.has(id));
  for(const id of catalog){
    all.add(id);
    if(byId.has(id))byId.get(id).push(mode);
  }
}
assert.equal(all.size,native.unique);
const unlisted=[...byId.keys()].filter(id=>!all.has(id)).sort();
const regenerated=review(library,paid);
const requirements=materials.rows.map(({belowMinimumRefused,...row})=>{
  if(!row.consumed)assert.equal(belowMinimumRefused,true);
  return row;
});
assert.deepEqual(regenerated,{...materials,rows:requirements});
console.log(JSON.stringify({task:'N3.5',pins,scope:'Prior N14 workspace route names only. No proof of live access, mode parity or delivery.',
  nativeCatalog:all.size,common:byId.size-unlisted.length,unlisted,overlap},null,2));
