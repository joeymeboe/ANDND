'use strict';
const assert=require('node:assert/strict');
const {fixture,pay,none}=require('./authority.cjs');
const {hash}=require('./knowledge.cjs');
const harm=require('../../campaign/spell-levels/6/harm.cjs');
const life=require('../../campaign/spell-levels/3/life-transference.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
function test(actor,mode){
  const h=['harm','immune','limit','save'].includes(mode)?harm:life;
  const f=fixture(actor,h.id,h.level,{build:h.handler}),{s,other}=f;
  const u=s.units[actor],t=s.units[other];
  Object.assign(t,{hp:9,maxHp:100,temp:3});t.saves.con=0;
  if(mode==='immune')t.conditionImmunities=['disease'];
  if(mode==='limit'){
    t.hp=20;t.maxHp=20;
    assert.throws(()=>f.engine.quote(s,f.q));return {actor,mode,held:true};
  }
  if(h===life){
    Object.assign(u,{hp:2,maxHp:mode==='death'?7:30,temp:3,resist:['necrotic']});
    if(mode==='ward')s.effects.push({spell:'death-ward',target:actor,caster:other,rank:4,instance:1,start:100,until:200});
  }
  const r=pay(f,mode==='immune'?none:d=>d===20?(mode==='save'?20:1):3);
  const b=r.next,v=b.units[other],a=b.units[actor];
  if(mode==='immune'){
    assert.equal(b.last.rolls.length,0);assert.deepEqual(v,t);
  }else if(h===harm){
    assert.deepEqual([v.hp,v.temp,v.maxHp],[1,0,mode==='save'?100:89]);
    advance(b,3600);assert.deepEqual([v.hp,v.maxHp],[1,100]);
  }else{
    assert.deepEqual([a.hp,a.temp,!!a.dead],[mode==='ward'?1:0,0,mode==='death']);
    assert.deepEqual([v.hp,v.temp],[33,3]);
    if(mode==='ward')assert.equal(b.effects.length,0);
  }
  return {actor,mode,digest:hash(r.rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['harm','save','limit','immune','low','death','ward'].map(t=>test(k,t)))));
