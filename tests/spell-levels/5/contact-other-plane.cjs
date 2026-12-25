'use strict';
const {run,assert,cast,ask,O,K,cold}=require('../../dm-spell-oracle.cjs');
run(require('../../../campaign/spell-levels/5/contact-other-plane.cjs'),fixture=>{
  const f=fixture(),{actor,s}=f,success=cast(f),expired=cold(success);
  expired.clock+=60;assert.throws(()=>O.ask(expired,ask(expired,f)));
  let next=success;
  for(let i=1;i<=5;i++)next=O.ask(next,ask(next,f,i));
  assert.throws(()=>O.ask(next,ask(next,f,6)));
  const failure=cast(f,n=>n===20?14:3);
  assert.equal(failure.units[actor].hp,102);assert(O.status(failure,actor));
  const traits=require('../../../campaign/spell-engine/conditions.cjs').traits;
  const block=traits(failure,actor);
  assert(block.canMove&&!block.incapacitated);
  for(const k of ['canAct','canRead','canUnderstandSpeech','canReply','canSpeak'])assert.equal(block[k],false);
  assert.throws(()=>O.ask(failure,ask(failure,f)));
  const e={stamp:s.sceneStamp,actor,target:actor,revision:failure.revision,serial:1,
    kind:'greater-restoration',authorized:true,completed:true,paid:true,consequence:'other-plane-insanity'};
  assert.throws(()=>O.recover(failure,{...e,paid:false}));
  assert(traits(O.recover(failure,e),actor).canAct);
  assert(!O.status(O.recover(failure,{...e,kind:'long-rest'}),actor));
  assert.equal(cast(f,()=>15).last.rolls.length,1);
});
