'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilot}=require('./pilot.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const F=require('../../campaign/spell-focus.cjs');
for(const actor of ['hero','ally'])test(actor+' · Contact Other Plane restricts communication and actions only',()=>{
  const {engine,state:s,choice}=pilot(actor);
  s.effects.push({spell:'detect-magic',instance:3,rank:1,start:0,until:300,
    target:actor,caster:actor,concentration:true});
  const before=C.traits(s,actor),focus=F.current(s,actor);
  const proof=engine.quote(s,choice);
  const condition={id:'plane-5',instance:5,kind:'other-plane-insanity',magical:true};
  s.units[actor].conditions.push(condition);
  assert.throws(()=>engine.quote(s,choice));
  const t=C.traits(s,actor);
  assert(!t.canAct&&!t.canSpeak&&t.canMove&&!t.incapacitated&&!t.paralyzed);
  assert.equal(t.canRead,false);assert.equal(t.canUnderstandSpeech,false);assert.equal(t.canReply,false);
  assert.deepEqual(F.current(s,actor),focus);
  const held=structuredClone(s);held.units[actor].conditions[0].suppressed=true;
  assert.deepEqual(C.traits(held,actor),before);
  C.remove(s,actor,condition.id);
  assert.deepEqual(C.traits(s,actor),before);assert.deepEqual(engine.quote(s,choice),proof);
});
