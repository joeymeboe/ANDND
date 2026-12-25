'use strict';
const assert=require('node:assert/strict');
const {room,cast,cold}=require('../../spell-engine/cantrips.cjs');
const h=require('../../../campaign/spell-levels/0/mind-sliver.cjs');
const Saves=require('../../../campaign/spell-engine/saves.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const f=room(h),{a,s,other:k}=f;
a.nextCasterTurn=4;
assert.deepEqual([1,5,11,17].map(h.count),[1,2,3,4]);
s.casters.hero.components.freeHands=0;
const out=cast(f,[[20,14],[6,2],[6,3],[6,4]]);
assert.equal(out.units[k].hp,36);
const turn=cold(out);
turn.turnNo=4;
const save=Saves.save(turn,k,'dex',17,0,d=>d===20?15:3);
assert.equal(save.total,14);
assert.equal(Saves.save(turn,k,'dex',17,0,d=>{assert.equal(d,20);return 15}).total,17);
const later=Links.reconcile(out,{...out,turnNo:5,revision:out.revision+1});
assert.equal(later.effects.length,0);
const t=cold(out);
t.units[k].conSave=2;
t.effects.push({spell:'resistance',caster:'hero',target:k,instance:3,rank:0,start:t.clock,
  until:t.clock+60,concentration:true},{spell:'detect-magic',caster:k,target:k,instance:4,
  rank:1,start:t.clock,until:t.clock+60,concentration:true});
t.revivalPenalty={[k]:{instance:1,amount:4,lastRest:0,at:t.clock}};
const after=Focus.resolve(t,{actor:k,revision:t.revision,instance:4,reason:'damage',damage:1,
  spendResistance:true},(d,i)=>[13,2,3][i]);
assert.equal(after.lastFocus.total,10);
assert.deepEqual(after.effects.map(e=>e.spell),['detect-magic']);
assert.equal(t.effects.length,3);
console.log('Mind Sliver · 9 psychic, single d4, caster deadline, concentration with Resistance and revival');
