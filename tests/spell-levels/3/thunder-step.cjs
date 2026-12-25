'use strict';
const assert=require('node:assert/strict');
const {fixture,pay}=require('../../spell-world/authority.cjs');
const {hash,cold}=require('../../spell-world/knowledge.cjs');
const {p}=require('../../spell-world/travel.cjs');
const h=require('../../../campaign/spell-levels/3/thunder-step.cjs');
function cast(actor,rank,mode){
  const f=fixture(actor,h.id,rank,{build:h.handler}),{s,q,a,other,engine}=f;
  const passenger=mode!=='solo',follows=mode==='pair';
  q.targets=passenger?[other]:[];
  for(const u of Object.values(s.units)){u.saves.con=0;u.hp=u.maxHp=50}
  Object.assign(s.units.watcher,{hidden:true,position:p(2,0)});
  Object.assign(a,{complete:true,supported:true,load:{[actor]:true,[other]:true},noLarger:true,
    destination:p(18,0),spaces:[p(17,0)],spacesReviewed:true});
  s.units.pack={kind:'object',place:'room',position:p(1,0),carriedBy:other,occupies:false};
  if(mode==='occupied')s.units.stone={kind:'object',place:'room',position:p(17,0)};
  assert.throws(()=>engine.quote({...s,blocked:18},q));
  a.destination=p(19,0);assert.throws(()=>engine.quote(s,q));a.destination=p(18,0);
  if(passenger){
    const bad=cold(s);bad.units[other].willing=false;assert.throws(()=>engine.quote(bad,q));
    a.load[other]=false;assert.throws(()=>engine.quote(s,q));a.load[other]=true;
  }
  assert(!JSON.stringify(engine.quote(s,q)).includes('watcher'));
  let calls=0;
  const r=pay(f,d=>{calls++;return d===10?3:(calls===rank+1&&!follows?20:1)}),n=r.next;
  assert.equal(calls,rank+(follows?1:2));
  assert.equal(n.units[actor].position.q,18);
  assert.equal(n.units[other].position.q,follows?17:1);
  assert.equal(n.units.pack.position.q,follows?17:1);
  assert.equal(n.units.watcher.hp,50-3*rank);assert.equal(n.units[other].hp,follows?50:50-Math.floor(3*rank/2));
  assert.deepEqual(n.last.local.report.sound,{place:'room',point:p(0,0),feet:300});
  return {actor,rank,mode,digest:hash(r.rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[
  ...[3,4,5,6,7].map(rank=>cast(k,rank,'pair')),cast(k,3,'solo'),cast(k,3,'occupied')])));
