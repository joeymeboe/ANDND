'use strict';
const assert=require('node:assert/strict');
const {host,each,start,cold,confirm,hurt,noRoll,focus}=require('./protection-from-energy.cjs');
const {save}=host('spell-engine/saves');
const id='intellect-fortress';
const n=each(id,3600,({other},s)=>{
  assert.equal(hurt(s,other,'psychic'),5);
  assert.equal(hurt(s,other,'force'),11);
  for(const key of ['wis','int','cha']){
    const tape=[3,18];
    const result=save(s,other,key,14,0,()=>tape.shift());
    assert(result.passes);assert.deepEqual(result.die,[3,18]);
  }
  assert.deepEqual(save(s,other,'con',14,0,()=>3).die,[3]);
  s.units[other].saveModifiers={wis:{disadvantage:1}};
  assert.deepEqual(save(s,other,'wis',14,0,()=>3).die,[3]);
  s.effects[0].suppressed=true;
  assert.equal(hurt(s,other,'psychic'),11);
  assert.deepEqual(save(s,other,'int',14,0,()=>3).die,[3]);
});
for(const rank of [3,4,5,6,7]){
  const f=start(id,'hero',rank),{q,engine,state:s}=f;
  s.casters.hero.components.freeHands=0;
  s.units.hero.unseen=true;
  const targets=['hero','ally','guardian','third','fourth','fifth'];
  for(const [i,key] of targets.entries())s.units[key]={...s.units[key]??s.units.ally,position:{q:i,r:0,z:0}};
  q.targets=targets.slice(0,rank-2);
  const next=confirm(f,noRoll);
  assert.deepEqual(next.effects.map(e=>e.target),q.targets);
  const lost=focus.resolve(next,{revision:2,actor:'hero',instance:2,reason:'damage',damage:4},()=>1);
  assert.deepEqual(lost.effects,[]);
  assert.throws(()=>engine.quote(s,{...q,targets:targets.slice(0,rank-1)}));
}
const f=start(id,'hero',5),{q,state:s,engine}=f;
q.targets=['hero','guardian','ally'];
s.units.guardian.position.q=-3;s.units.ally.position.q=3;
confirm(f);
s.units.guardian.position.q=-4;
assert.throws(()=>engine.quote(s,q),/too far apart/);
s.units.guardian.position.q=-3;
for(const diff of [{unseen:true},{willing:false},{willing:null}]){
  const denied=cold(s);Object.assign(denied.units.ally,diff);
  assert.throws(()=>engine.quote(denied,q));
}
console.log('PASS',id,n,'slot cases, cluster limits at every rank, saves, psychic resistance and lost focus.');
