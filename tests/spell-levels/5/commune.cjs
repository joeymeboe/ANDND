'use strict';
const {run,assert,cast,ask,O,K,cold}=require('../../dm-spell-oracle.cjs');
run(require('../../../campaign/spell-levels/5/commune.cjs'),fixture=>{
  const f=fixture(),{actor,other,s}=f;
  const first=cast(f),e=ask(first,f);
  assert.throws(()=>O.ask(first,{...e,actor:other}));
  assert.throws(()=>O.ask(first,{...e,binary:false}));
  assert.throws(()=>O.ask(first,{...e,answer:{...e.answer,witness:other}}));
  assert.throws(()=>O.ask(first,{...e,answer:{...e.answer,words:'Several words'}}));
  let t=O.ask(first,{...e,answer:{...e.answer,unknown:true,words:'Unclear'}});
  assert.throws(()=>O.ask(t,ask(t,f)));
  for(const i of [2,3])t=O.ask(t,ask(t,f,i));
  assert.throws(()=>O.ask(t,ask(t,f,4)));
  s.oracles=first.oracles;s.oracles[actor].audiences=[];
  const blind=cast(f,()=>25),silent=O.ask(blind,ask(blind,f));
  assert.deepEqual(K.view(silent,actor).memories,[]);
  assert.equal(silent.last.rolls.length,0);
  const rest={stamp:s.sceneStamp,revision:silent.revision,actor,kind:'long-rest',authorized:true,
    target:actor,serial:1,completed:true};
  assert.throws(()=>O.recover(silent,{...rest,completed:false}));
  const rested=O.recover(silent,rest);
  assert.deepEqual(rested.oracles[actor].count,{});
  assert.throws(()=>O.recover(rested,{...rest,revision:rested.revision}));
});
