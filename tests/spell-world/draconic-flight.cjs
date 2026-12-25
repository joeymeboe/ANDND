'use strict';
const assert=require('node:assert/strict');
const {fixture,none}=require('./authority.cjs');
const {p,cold}=require('./travel.cjs');
const {hash}=require('./knowledge.cjs');
const {stage,settle}=require('../../campaign/spell-world/falling.cjs');
const {clear}=require('../../campaign/spell-world/transition.cjs');
const h=require('../../campaign/spell-levels/7/draconic-transformation.cjs');
function test(actor){
  const {s,other}=fixture(actor,'tongues',3),floor=()=>p(3,0);
  s.units[actor].position=p(3,0,3);
  const link={spell:h.id,target:actor,caster:actor,instance:2,rank:7,concentration:true,start:100,until:160};
  const fly={...link,spell:'fly',instance:3,caster:other,rank:3};
  const before={...s,effects:[link,fly]};
  assert.equal(h.flight(before,actor),60);assert.equal(h.flight(before,other),0);
  const next=effects=>({...s,revision:s.revision+1,effects});
  for(const remaining of [fly,link])assert(!stage(before,next([remaining]),none).pendingFall);
  clear(before,59);assert.throws(()=>clear(before,60));
  const expired=stage(before,{...next(before.effects),clock:160},floor);
  const masked=stage(before,next([{...link,suppressed:true}]),floor);
  assert.deepEqual(masked.pendingFall,expired.pendingFall);
  assert.equal(expired.pendingFall.length,1);
  assert.throws(()=>settle({...expired,clock:159},expired.revision,floor,()=>true,none));
  const n=settle(cold(expired),expired.revision,floor,()=>true,()=>2);
  assert(!n.pendingFall);assert.equal(n.units[actor].hp,13);
  assert.deepEqual(n.units[actor].position,floor());
  return {actor,flight:60,fall:15,digest:hash(n)};
}
console.log(JSON.stringify(['hero','ally'].map(test)));

