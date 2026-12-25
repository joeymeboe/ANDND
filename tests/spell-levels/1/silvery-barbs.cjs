'use strict';
const {assert,setup,cold,view}=require('../../dm-spell-instant.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {resolve,lowerSuccess}=require('../../../campaign/spell-engine/rolls.cjs');
const {abilityCheck}=require('../../../campaign/spell-support.cjs');
const {save}=require('../../../campaign/spell-engine/saves.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const timing=require('../../../game/spell-timing.js');
const h=require('../../../campaign/spell-levels/1/silvery-barbs.cjs');
const {s:base,q,engine,actor,other}=setup(h);
delete base.localChoice;
base.turn=timing.start(other,[actor,other,'guardian']);
const dice=[4,20,3];
const roll=resolve({kind:'attack',advantage:1,mod:4,dc:18,bonus:[4]},()=>dice.shift());
const e={source:other,active:other,actor,event:1,revision:base.revision,rank:q.rank,
  stamp:base.sceneStamp,turn:base.turnSerial,kind:'attack',roll,token:'barbs-one',
  spell:h.id,visible:true,reviewed:true,suspended:true,unresolved:true,rolled:true};
const open=event=>h.trigger(base,event,view(base));
assert.throws(()=>open({...e,roll:{...roll,passes:false}}));
assert.throws(()=>open({...e,unresolved:false}));
const s=open(e);
const take=(o)=>h.take(o,{...e,revision:o.revision});
const passed=take(h.decline(s,{...e,revision:s.revision}));
assert.deepEqual(passed.verdict.roll,roll);assert(passed.world.turn.reactions[actor]);
Object.assign(q,{revision:s.revision,trigger:e.event,decision:e.token,targets:[other,actor]});
assert.throws(()=>engine.quote(s,{...q,targets:[other,other]}));
const quote=engine.quote(s,q),hidden=cold(s);
hidden.units[other].hidden=true;assert.throws(()=>engine.quote(hidden,q));
assert.throws(()=>engine.commit(s,{...q,targets:[other,'guardian']},quote,null,()=>assert.fail()));
const journal=segment(library,view,s,[h]);
const log=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},n=>{
  assert.equal(n,20);return 6;
});
const out=journal.restore(cold(log));
const paid=cold(s.casters);paid[actor].pools[quote.pool].remaining--;
assert.deepEqual(out.casters,paid);
assert(!out.turn.reactions[actor]);assert.equal(out.turn.actions,1);
assert.deepEqual(out.last.rolls,[{sides:20,value:6}]);
const {world,verdict}=take(out);
assert.throws(()=>take(world));
assert.deepEqual([verdict.roll.kept,verdict.roll.total,verdict.roll.crit,verdict.roll.passes],[6,13,false,false]);
assert.deepEqual(verdict.roll.extra,[3]);
assert.equal(advance(world,60).effects.length,0);
const saved=cold(world),tape=[2,15];
assert.equal(save(saved,actor,'con',14,0,()=>tape.shift()).kept,15);
assert.equal(saved.effects.length,0);
// A cancelled advantage still spends the effect. Removing it before
// Guidance must leave any later source intact.
world.effects.push({spell:'guidance',instance:7,target:actor,caster:other,until:60,concentration:true},
  {spell:'darkvision',instance:8,target:actor,caster:other,until:60,concentration:false});
const checkDice=[14,3];
const check=abilityCheck(world,actor,{dc:14,mod:0,guidance:7,disadvantage:1},()=>checkDice.shift());
assert.deepEqual(check.die,[14]);assert.equal(check.total,17);
assert.deepEqual(world.effects.map(r=>r.instance),[8]);
assert.equal(lowerSuccess('check',check,19).kept,14);
console.log('Silvery Barbs · paid and restored, critical to miss, one verdict, next save or opposed advantage spent once.');
