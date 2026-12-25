'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('../../spell-world/knowledge.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,component,prepare,settle,transfer}=require('../../../campaign/spell-levels/6/create-homunculus.cjs');
const C=require('../../../game/spell-components.js');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,event}=setup(actor);s.clock=3700;
  const e=event(id,rank,[]),u=s.units[actor];
  Object.assign(u,{resist:['piercing'],plane:'a',conMod:1,hitDice:{sides:6,total:13,remaining:7}});
  const profile=s.casters[actor],receipt={actor,started:100,completed:3700,components:true,form:'mm-homunculus',reviewed:true};
  const inventory=component.material.alternatives[0].map(x=>({id:x.id,type:x.id,quantity:1,copper:x.minCopper,owner:actor}));
  profile.components.items=inventory.slice(0,-1);
  assert.throws(()=>C.plan(profile,component));profile.components.items=inventory;
  const plan=C.plan(profile,component),paid=C.pay(profile,plan);
  assert.equal(plan.reservedCopper,100000);assert.equal(plan.spentCopper,0);
  assert.deepEqual(paid.components.items.filter(i=>i.quantity),inventory.slice(0,1));
  assert.throws(()=>prepare(s,e,{...receipt,reviewed:false},()=>2));
  for(const [hp,maxHp,dead] of [[15,18,false],[8,18,false],[4,4,true]]){
    const weak=cold(s);Object.assign(weak.units[actor],{hp,maxHp,vulnerable:['piercing']});
    const r=prepare(weak,e,receipt,()=>2),u=r.state.units[actor];
    assert.equal(r.event.delta.damage,8);
    assert.equal(u.hp,Math.max(0,hp-8));assert.equal(!!u.dead,dead);
    assert.equal(!!r.request,hp>8);assert.deepEqual(u.vulnerable,['piercing']);
  }
  const born=prepare(s,e,receipt,n=>{assert.equal(n,4);return 2});
  assert.equal(born.state.units[actor].hp,11);assert.equal(born.request.form,'mm-homunculus');
  // Only the loan is tested against an existing generic, disposable HP pool.
  const b=born.state;b.homunculi={[actor]:{unit:'pool'}};
  b.units.pool={hp:5,maxHp:8,plane:'a'};
  const repeat=prepare(b,{...e,revision:2,instance:'second'},receipt,()=>2);
  assert.equal(repeat.request,null);assert.deepEqual(repeat.state.units,b.units);
  const rest={actor,revision:2,stamp:'room',completed:true,kind:'long-rest',rest:'rest-a'};
  const held=settle(b,rest),elect={...rest,revision:3,count:2};
  assert.throws(()=>transfer(held,{...elect,count:7},()=>1));
  const far=cold(held);far.units.pool.plane='b';assert.throws(()=>transfer(far,elect,()=>1));
  const n=transfer(cold(held),elect,()=>2);
  assert.equal(n.units.pool.hp,11);assert.equal(n.units.pool.maxHp,14);
  assert.equal(n.units[actor].maxHp,12);assert.equal(n.units[actor].hitDice.remaining,5);
  assert.throws(()=>transfer(n,{...elect,revision:4},()=>1));
  const returned=settle(cold(n),{...rest,rest:'rest-b',revision:4});
  assert.equal(returned.units[actor].maxHp,18);assert.equal(returned.units.pool.maxHp,8);
  const down=cold(n);down.units[actor].hp=0;
  const living=settle(down,{...rest,rest:'rest-b',revision:4});assert(!living.units.pool.dead);
  const lost=cold(n);lost.units[actor].dead=true;
  const ended=settle(lost,{actor,stamp:'room',revision:4});
  assert(ended.units.pool.dead);assert.equal(ended.units[actor].maxHp,18);
  results.push({actor,rank,retained:100000,consumed:3,rolledDamage:4,loan:6,restored:true,formSpawned:false});
}
console.log(JSON.stringify(results));
