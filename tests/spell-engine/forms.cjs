// Integration edge between the level owner's form reducer and host authority.
// A profile can still exist under a form. Its old repertoire stays unavailable.
'use strict';
const assert=require('node:assert/strict');
const H=require('../../campaign/spell-levels/4/polymorph.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const {pilot,scene}=require('./pilot.cjs');
const shapes={small:{type:'beast',cr:1,maxHp:9,ac:12}};
for(const actor of ['hero','ally']){
  const {state,engine,choice,other}=pilot(actor);
  const u=state.units[actor];
  Object.assign(u,{level:3,shapechanger:false,alignment:'neutral'});
  const target={actor:other,target:actor,id:'polymorph',rank:4,revision:1,form:'small'};
  const formed=H.begin(state,target,scene(state),shapes,null).state;
  assert.equal(formed.units[actor].mayCast,false);
  assert.equal(C.traits(formed,actor).canSpeak,false);
  const frozen=structuredClone(formed);
  assert.throws(()=>engine.quote(formed,{...choice,revision:formed.revision}),/caster/);
  assert.deepEqual(formed,frozen);
  const lifted=H.transition(formed,{target:actor,revision:2,instance:2,cause:'damage',damage:11});
  assert.equal(lifted.excess,2);
  const next=lifted.state;
  assert.equal(next.units[actor].hp,u.hp-2);
  assert.equal(engine.quote(next,{...choice,revision:next.revision}).pool,'slot-1');
  assert.equal(next.casters[actor].pools['slot-1'].remaining,2);
  next.units[actor].conditions=[{id:'block',kind:'incapacitated'}];
  assert(!C.traits(next,actor).canAct);
  assert(C.traits(next,actor).canMove);
  assert.throws(()=>engine.quote(next,{...choice,revision:next.revision}),/caster/);
}
console.log('PASS both original sheets unavailable while transformed, excess applied once, access restored, incapacitation blocks cast');
