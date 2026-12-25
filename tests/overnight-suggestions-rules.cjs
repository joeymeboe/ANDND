'use strict';
// Isolate physical eligibility boundaries without opening or editing a save.
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const dm=require('../campaign/dm-house43.cjs').open(),x=require('../campaign/dm-house-sources43.cjs').sources();
const {pairs,score,rank}=require('../campaign/skill-suggestions10.cjs');
const rooms=require('../campaign/dm-house-rooms43.cjs');
const rogue=name=>K.adjust({...K.defaults('rogue'),origin:'Elf',name});
const state=dm.start({play:'a'.repeat(32),seed:23,partyBuild:K.party(rogue('Finn'),rogue('Tess'))});
const start=structuredClone(state.play),key='cabinet-check',a=x.rules.actions[key];
for(const m of Object.values(start.members)){
 m.place=a.at;m.facts.push(a.needs);
}
function options(s){
 const list=[{op:'switch',key:s.actor==='hero'?'ally':'hero'}];
 rooms.localOptions(s,x,(op,key,label,verb=op,mode=null)=>list.push({op,key,label,verb,mode}));
 return list;
}
function query(s,source=x){
 const before=structuredClone(s),result=pairs(s,source,options(s),options);
 assert.deepEqual(s,before);
 return result.map(p=>p.display);
}
const base=query(start);
assert.equal(base.length,1);assert.equal(base[0].rank,0);
const hidden=structuredClone(x);hidden.rules.actions[key].dc=29;hidden.rules.actions[key].line='Hidden';
assert.deepEqual(query(start,hidden),base);
for(const alter of [
 s=>s.members.ally.attempts.push(key),s=>s.members.hero.attempts.push(key),
 s=>s.members.ally.facts=[],s=>s.members.ally.equipment.thieves=0,
 s=>s.members.ally.fallen=true,s=>s.members.ally.place=x.inventory.entry,
 s=>s.members.ally.tidesReady=true,s=>s.checkAids=[{target:'ally'}],
 s=>s.world.returning=true,s=>s.world[a.grant]=true
]){
 const s=structuredClone(start);alter(s);assert.equal(query(s).length,0);
}
const hero=start.members.hero;
hero.equipment.crowbar=0;
const normal=score(start,'hero','slab');
hero.equipment.crowbar=1;
assert.equal(rank(normal,score(start,'hero','slab')),1);
hero.strain=2;hero.exhaustion=1;
const strained=score(start,'hero','slab');
assert.equal(strained.mode,'normal');assert.equal(strained.bonus,normal.bonus-1);
console.log({holds:10,tie:true,hiddenStable:true,crowbar:true,strain:true});
