'use strict';
const assert=require('node:assert/strict');
const {fixture,pay}=require('../../spell-world/authority.cjs');
const {cold,hash}=require('../../spell-world/knowledge.cjs');
const h=require('../../../campaign/spell-levels/3/life-transference.cjs');
function cast(actor,rank,mode='ordinary'){
  const f=fixture(actor,h.id,rank,{build:h.handler}),{s,q,other,engine}=f;
  const u=s.units[actor],t=s.units[other],low=mode==='low';
  Object.assign(u,{hp:low?2:100,maxHp:100,resist:['necrotic']});
  u.conSave=u.saves.con=0;t.hp=mode==='cap'?99:1;t.maxHp=100;t.noHealing=mode==='denied';
  if(low||mode==='focus')s.effects.push({spell:'bless',caster:actor,target:other,rank:1,
    instance:1,start:100,until:160,concentration:true});
  if(mode==='ordinary'){
    const bad=cold(s);bad.units[actor].temp=-1;assert.throws(()=>engine.quote(bad,q));
    bad.units[actor].temp=0;bad.units[actor].immune=['necrotic'];assert.throws(()=>engine.quote(bad,q));
    assert.throws(()=>engine.quote(s,{...q,targets:[actor]}));
  }
  const r=pay(f,sides=>sides===20?1:3),n=r.next;
  const amount=3*(rank+1),restored=mode==='denied'?0:mode==='cap'?1:2*amount;
  assert.equal(n.units[actor].hp,Math.max(0,u.hp-amount));
  assert(!n.units[actor].dead);assert.equal(n.units[other].hp,t.hp+restored);
  assert.equal(n.last.local.report.restored,restored);
  assert.equal(n.last.rolls.length,rank+1+Number(mode==='focus'));assert.equal(n.effects.length,0);
  return {actor,rank,mode,amount,restored,digest:hash(r.rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[
  ...[3,4,5,6,7].map(l=>cast(k,l)),...['low','cap','denied','focus'].map(m=>cast(k,3,m))])));
