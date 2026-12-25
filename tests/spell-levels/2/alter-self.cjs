'use strict';
const assert=require('node:assert/strict');
const {ready,cast,scene,suppress,Links}=require('./protection-from-poison.cjs');
const h=require('../../../campaign/spell-levels/2/alter-self.cjs');
const Timing=require('../../../game/spell-timing.js');
const f=ready(h,2,null,'hero',[]),{s,a,other}=f;
Object.assign(s.units.hero,{size:'medium',bodyPlan:'biped',mods:{str:2}});
s.units[other].ac=14;
a.mode='aquatic-adaptation';
const n=cast(f);
assert.deepEqual(h.traits(n,'hero',30),{underwaterBreathing:true,swim:30});
assert.equal(h.traits(suppress(n),'hero',30),null);
const next=t=>({...t,turn:Timing.next(t.turn,'hero'),turnNo:t.turnNo+1,revision:t.revision+1});
const event=(t,kind)=>({actor:'hero',kind,reviewed:true,instance:n.revision,revision:t.revision,
  stamp:t.sceneStamp,turn:t.turnNo});
const start=next(n);
const face={...event(start,'change'),mode:'change-appearance',appearance:'mask.1',
  appearanceReviewed:true,size:'medium',bodyPlan:'biped'};
assert.throws(()=>h.change(start,{...face,bodyPlan:'quadruped'}));
assert.throws(()=>h.change(start,{...face,size:'large'}));
const changed=h.change(start,face);
assert.deepEqual(h.traits(changed,'hero'),{appearance:'mask.1'});
assert.equal(changed.turn.actions,0);
assert.throws(()=>h.change(changed,{...face,revision:changed.revision}));
const second=next(changed),form=h.change(second,{...event(second,'change'),
  mode:'natural-weapons',damageType:'slashing'});
assert.equal(h.traits(form,'hero').attack,s.casters.hero.proficiency+3);
const t=next(form);
const hit=h.strike(t,{...event(t,'strike'),ordinary:true,target:other},scene(t,'hero'),d=>d===20?16:4);
assert.deepEqual(hit.lastAlterSelf.rolls,[{sides:20,value:16},{sides:6,value:4}]);
assert.equal(hit.units[other].hp,8);
assert.equal(hit.turn.actions,0);
assert.deepEqual(hit.casters,n.casters);
assert.equal(h.traits(Links.advance(hit,3600),'hero'),null);
console.log('Alter Self · paid replay, swimming and breathing, reviewed appearance, action changes and one magical 7-point strike');
