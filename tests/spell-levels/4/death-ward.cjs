'use strict';
// PHB 2014 p. 230. Shared support already owns this spell.
const assert=require('node:assert/strict');
const {cold,seats,start,confirm}=require('../../dm-spell-upper.cjs');
const {preventDeath,advance}=require('../../../campaign/spell-support.cjs');
let n=0;
for(const actor of seats)for(const rank of [4,5,6,7])for(const context of ['field','board']){
  const f=start(actor,'death-ward',rank,context),{other}=f;
  const after=confirm(f);
  const ward=after.effects.find(e=>e.spell==='death-ward');
  assert.equal(ward.target,other);assert.equal(ward.caster,actor);
  assert.equal(ward.until-ward.start,28800);
  for(const cause of ['zero-from-damage','instant-without-damage']){
    const s=cold(after);
    assert(!preventDeath(s,actor,cause));
    assert(preventDeath(s,other,cause));assert(!preventDeath(s,other,cause));
    assert.equal(s.units[other].hp,cause==='zero-from-damage'?1:60);
  }
  const gone=cold(after);advance(gone,28800,()=>assert.fail());
  assert(!preventDeath(gone,other,'zero-from-damage'));
  f.state.units[other].position.q=2;
  assert.throws(()=>f.engine.quote(f.state,f.q));
  n++;
}
console.log('Death Ward',n,'two triggers, range, expiry, cold confirmation and duplicate denial');
