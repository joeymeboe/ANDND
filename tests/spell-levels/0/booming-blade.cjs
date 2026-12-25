'use strict';
const assert=require('node:assert/strict');
const {fixture,cast}=require('../../spell-engine/blades.cjs');
const spell=require('../../../campaign/spell-levels/0/booming-blade.cjs');
const Z=require('../../../campaign/spell-levels/1/zephyr-strike.cjs');
const L=require('../../../campaign/spell-engine/links.cjs');
const f=fixture(spell,'hero'),{s,a,other}=f;
const active={rank:1,start:s.clock,until:s.clock+60,concentration:true};
s.effects.push({...active,spell:'zephyr-strike',instance:7,caster:'hero',target:'hero'},
  {...active,spell:'gaseous-form',rank:3,instance:8,caster:other,target:other});
s.units[other].conSave=2;
Object.assign(a,{zephyr:7,nextCasterTurn:4});
const out=cast(f,[[20,1],[20,10],[8,5],[6,5],[8,2],[8,3],[20,15],[20,7]]);
assert.deepEqual(out.last.events[0].delta.entries.map(x=>x.value),[4,5,5]);
assert.equal(out.units[other].hp,31);
assert.equal(Z.mobility(out,'hero').extra,30);
const expired=L.reconcile(out,{...out,revision:out.revision+1,turnNo:4});
assert(!expired.effects.some(x=>x.spell===spell.id));
function leg(t,kind,q,draw){
  return spell.step(t,{actor:other,reviewed:true,kind,revision:t.revision,turn:t.turnNo,
    stamp:t.sceneStamp,from:t.units[other].position,to:{q,r:0},place:'room',voluntary:kind==='walk'},draw);
}
const no=()=>assert.fail('unexpected roll');
const forced=leg(out,'forced',2,no);
assert.equal(forced.events.length,0);
const moved=leg(forced.world,'walk',3,(d,i)=>[2,3,4,20,5][i]);
assert.equal(moved.world.units[other].hp,22);
assert.equal(moved.events[0].delta.damage,9);
assert.equal(leg(moved.world,'walk',4,no).events.length,0);
console.log('Booming Blade · Zephyr advantage, one hit and focus roll, one voluntary trigger, expiry');
