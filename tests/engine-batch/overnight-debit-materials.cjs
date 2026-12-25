'use strict';
// Reuse the paid cases. Exercise only the two additional preview boundaries.
const assert=require('node:assert/strict');
const {library}=require('../spell-engine/pilot.cjs');
const {review}=require('../../campaign/engine-batch/overnight-debit-materials.cjs');
const {fixture}=require('../../campaign/engine-batch/overnight-quotes.cjs');
const {create}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const report=require('../../evidence/production/spells/overnight/debit/report.json');
const result=review(library,report);
assert.equal(result.rows.length,4);
for(const row of result.rows.filter(r=>!r.consumed)){
  const {state,opts}=fixture(row.id);
  const api=create({...opts,items:result.items});
  const previews=api.preview(state,'hero');
  assert.deepEqual(previews.map(r=>r.rank),row.quotedRanks);
  assert(previews.every(r=>!r.label.includes(row.label)&&!r.cost.includes('Consumes')));
  const owned=state.casters.hero.components.items.find(i=>i.type===row.type);
  assert.equal(owned.copper,row.minimumGp*100);
  owned.copper--;
  assert.deepEqual(api.preview(state,'hero'),[]);
  row.belowMinimumRefused=true;
}
console.log(JSON.stringify(result,null,2));
