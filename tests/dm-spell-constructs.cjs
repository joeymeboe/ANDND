'use strict';
const assert=require('node:assert/strict');
const {handlers,fixture,scene}=require('./dm-spell-local.cjs');
const {create}=require('../campaign/spell-decision.cjs'),{library}=require('./spell-engine/pilot.cjs');
const H=require('../campaign/dm-spell-constructs.cjs'),C=require('../campaign/spell-engine/controlled.cjs');
const cold=v=>JSON.parse(JSON.stringify(v)),none=()=>assert.fail('unexpected die');
const h=handlers.find(x=>x.id==='animate-objects');
const {state:s,q}=fixture(h,'hero',5,'room','cast');
Object.assign(s.units.medium,{hp:9,maxHp:9,resist:['cold']});
s.units.rival={place:'room',position:{q:2,r:1,z:0},kind:'creature',hp:20,maxHp:20,ac:12,conditions:[]};
const engine=create(library,scene,[h]),state=engine.commit(s,q,engine.quote(s,q),null,none);
const actor='hero',member='medium',controller=actor,instance=state.revision,stamp=s.sceneStamp;
const reviewed=true,round=1,order={kind:'attack',permitted:true,target:'rival'};
const staged=C.command(state,{revision:state.revision,actor,turn:1,targets:[member],instance,order});
const current=C.event(staged,{reviewed,revision:staged.revision,kind:'round',round,order:[member,'huge']});
const open=cold(C.event(current,{reviewed,revision:current.revision,kind:'offer',target:member,caster:actor,
  controller,instance}));
const world=s=>({...scene(s),id:'room',revision:s.revision});
const event={actor,stamp,member,instance,reviewed,reactionsClear:true,magical:false};
const cmd={...event,kind:'strike',receiver:'rival',targetVerified:true,sensesReviewed:true,
  round,controller,revision:open.revision};
assert.throws(()=>H.strike(open,{...cmd,receiver:'ally'},world(open),none));
const out=H.strike(open,cmd,world(open),(d,i)=>[11,3,5][i]);
assert.equal(out.units.rival.hp,11);
assert.equal(out.units.medium.order.target,'rival');
assert.deepEqual(out.turn,staged.turn);
assert.deepEqual(out.controlled.order,['huge']);
assert.throws(()=>H.strike(out,{...cmd,revision:out.revision},world(out),none));
const part={type:'cold',sum:46};
const hit={...event,kind:'injury',revision:out.revision,durabilityReviewed:true,detachApproved:true,part};
const before=cold(out);
const done=H.injury(cold(out),hit,world(out),none);
assert.deepEqual(out,before);
assert.equal(done.units.medium.kind,'object');
assert.equal(done.units.medium.hp,6);
assert.equal(done.units.huge.hp,80);
assert.equal(done.lastConstruct.event.remainder.raw,6);
assert.deepEqual(done.controlled.order,['huge']);
assert.equal(done.casters.hero.pools['slot-5'].remaining,s.casters.hero.pools['slot-5'].remaining-1);
assert.throws(()=>H.injury(done,{...hit,revision:done.revision},world(done),none));
assert.throws(()=>H.injury(out,{...hit,part:{type:'cold',sum:100}},world(out),none));
assert.deepEqual(out,before);
console.log(JSON.stringify({edition:library.edition,actor,rank:5,member,command:'attack',rolls:out.lastConstruct.rolls,
  lostHP:20-out.units.rival.hp,turns:done.controlled.order,remainder:done.lastConstruct.event.remainder,
  oneCharge:true,repeatedAttackRefused:true,unclearedDestructionRefused:true},null,2));
