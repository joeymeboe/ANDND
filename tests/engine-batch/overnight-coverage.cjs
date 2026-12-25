'use strict';
const assert=require('node:assert/strict');
const {report}=require('../../campaign/engine-batch/overnight-coverage.cjs');
const {rows,totals,levels,groups,shortlist}=report();
assert.equal(totals.registered,479);
assert(totals.ordinary>=66);
assert.deepEqual(Object.keys(levels),Array.from({length:8},(_,i)=>String(i)));
for(const by of [levels,groups])for(const k of Object.keys(totals))
  assert.equal(Object.values(by).reduce((n,g)=>n+g[k],0),totals[k]);
for(const {id,state,reader,gaps,level} of rows){
  const modes=reader.map(r=>r[0]);
  assert.equal(state,modes.includes('playable')?'ordinary':modes.includes('held')?'held':'unreviewed',id);
  assert.equal(!gaps.length,state==='ordinary',id);
  if(shortlist.includes(id))assert(level<=2&&state==='held',id);
}
assert.equal(rows.find(r=>r.id==='fire-bolt').state,'ordinary');
assert.equal(rows.find(r=>r.id==='regenerate').state,'held');
console.log({totals,groups:Object.keys(groups).length,shortlist});
