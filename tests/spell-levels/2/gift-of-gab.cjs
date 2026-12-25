'use strict';
const {assert,point,cold}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const h=require('../../../campaign/spell-levels/2/gift-of-gab.cjs');
const f=fixture(h,'ally',2,'board'),{s,q,a,actor,other,engine}=f;
s.clock=20;s.units[other].position=point(1);
s.witnesses={hero:['Old news.','First.','Second.'],guardian:['Second.']};
delete s.localChoice;
const e={...a,speaker:actor,event:1,turn:s.turnSerial,spokenAt:20,justSpoke:true,completeWindow:true,
  royalty:{reviewed:true,settled:true,receipt:'sample-paid',copper:200},replacement:'Welcome!',
  listeners:[{id:other,perceived:true,memoryApproved:true,permitted:true,first:1,lines:[
    {speaker:actor,words:'First.',at:14},{speaker:actor,words:'Second.',at:20,event:1}]}]};
const stale=cold(e);stale.listeners[0].lines[0].at=13;
assert.throws(()=>h.trigger(s,stale));
const waiting=f.s=h.trigger(s,e);
q.revision=waiting.revision;q.trigger=e.event;
const decline=h.decline(waiting,{...e,revision:q.revision});
assert.deepEqual(decline.witnesses,s.witnesses);assert(decline.turn.reactions[actor]);
const quiet=cold(waiting);
quiet.effects.push({spell:'silence',caster:other,target:other,rank:2,concentration:true,
  start:0,until:600,instance:1,surface:{place:a.place,cells:[point(0)]}});
assert(Conditions.damageImmunities(quiet,actor).includes('thunder'));
assert(Conditions.traits(quiet,actor).deafened);
assert.throws(()=>engine.quote(quiet,q),/verbal component/);
const n=paid(f,undefined,e.replacement);
assert.deepEqual(n.witnesses,{hero:['Old news.','Welcome!'],guardian:['Second.']});
assert(!n.turn.reactions[actor]&&!n.turn.prompt&&!n.offeredReactions);
assert.deepEqual(n.gabReceipts,['sample-paid']);
console.log('Gift of Gab · six seconds for one witness, decline and Silence, settled fee.');
