'use strict';
const assert=require('node:assert/strict');
const {build,batch}=require('../../campaign/engine-batch/magic.cjs');
const {rows,summary}=build();
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert.equal(new Set(rows.flatMap(r=>r.data.spells)).size,479);
assert.equal(summary.live+summary.demo+summary.unsupported,summary.origins);
assert.equal(summary.review,0);
assert.equal(summary.probes,summary.recipes*2);
assert(summary.recipes>0&&summary.recipeUses>summary.recipes);
for(const {state,issues,data} of rows){
  assert.equal(state==='ready',issues.length===0);
  assert.equal(state==='held',data.policy==='unsupported');
  if(data.recipe)assert(data.refs.every(r=>r.channel!=='held'));
  if(data.recipe?.kind==='burst'&&data.recipe.phase==='miss')
    assert(data.samples.every(s=>s.paints===0));
}
// One broken renderer must leave unrelated recipes usable.
const baseline=['ray','beam'].map(kind=>({id:kind,variants:{},shape:{kind,material:'ice'}}));
const sample=batch({baseline,origins:[]},{valid:()=>true,draw(ctx,{cue}){
  if(cue.kind==='ray')ctx.moveTo(NaN,0);
  ctx.fill();return true;
}});
assert.deepEqual(sample.rows.map(r=>r.state),['review','ready']);
console.log('PASS offline magic command probes',summary);
