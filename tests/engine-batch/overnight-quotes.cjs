'use strict';
const assert=require('node:assert/strict');
const {fixture,report}=require('../../campaign/engine-batch/overnight-quotes.cjs');
const {create}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const result=report();
assert.equal(result.ids,63);
assert.equal(new Set(result.rows.map(r=>r.id)).size,result.ids);
for(const r of result.rows){
  assert(r.characterLevel>=1&&r.quoted.includes(r.level),r.id);
  assert.deepEqual(r.quoted,r.funded,r.id);
  assert.deepEqual(r.funded,r.earned,r.id);
}
for(const id of ['stoneskin','greater-restoration']){
  const {state,api,opts}=fixture(id);
  const [quote]=api.preview(state,'hero');
  assert.match(quote.cost,/Consumes 1 × Diamond dust \(100 gp\)/);
  assert.equal(api.resolve(JSON.parse(JSON.stringify(state)),'hero',quote.key).choice.id,id);
  assert.deepEqual(create({...opts,items:{}}).preview(state,'hero'),[]);
  state.casters.hero.components.items.find(i=>i.type==='diamond-dust').quantity=0;
  assert.deepEqual(api.preview(state,'hero'),[]);
  assert.throws(()=>api.resolve(state,'hero',quote.key));
}
const {state,api}=fixture('hold-person');
const [quote]=api.preview(state,'hero');
state.units.ally.hidden=true;
assert.throws(()=>api.resolve(state,'hero',quote.key));
assert.deepEqual(api.preview(state,'hero'),[]);
console.log(JSON.stringify(result,null,2));
