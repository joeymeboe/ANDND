'use strict';
// Mixed consumed and retained supplies from the reviewed 5.7 referral.
// The grant and resulting actor are deliberately outside this component test.
const assert=require('node:assert/strict');
const {plan,pay}=require('../../game/spell-components.js');
const {pilot,library}=require('./pilot.cjs');
const needs=['clay','ash','mandrake','priced-token'];
const spec={verbal:true,somatic:true,material:{alternatives:[needs.map((id,i)=>({
  id,quantity:1,minCopper:i===3?100000:0,consume:i!==3}))]}};
assert.equal(library.lookup('create-homunculus').costCp,100000);
for(const actor of ['hero','ally']){
  const {state}=pilot(actor);
  const p=state.casters[actor];
  p.components.items=needs.map((type,i)=>({owner:actor,id:'item-'+i,type,copper:i===3?100000:0,quantity:1}));
  const before=structuredClone(p);
  const initial=plan(p,spec);
  const after=pay(p,initial);
  assert.deepEqual(after.components.items.map(i=>i.quantity),[0,0,0,1]);
  assert.deepEqual(after.components.items.at(-1),before.components.items.at(-1));
  assert.deepEqual(p,before);
  for(let i=0;i<4;i++){
    const short=structuredClone(p);short.components.items[i].quantity=0;
    assert.throws(()=>plan(short,spec));
    assert.throws(()=>pay(short,initial));
  }
  const cheap=structuredClone(p);cheap.components.items[3].copper--;
  assert.throws(()=>plan(cheap,spec));
}
console.log('PASS both seats, three consumables and one retained 100,000 copper item, missing and underpriced refusals.');
