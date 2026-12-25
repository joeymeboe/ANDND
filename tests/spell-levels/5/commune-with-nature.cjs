'use strict';
const {run,assert,cast,ask,O,K,cold}=require('../../dm-spell-oracle.cjs');
run(require('../../../campaign/spell-levels/5/commune-with-nature.cjs'),fixture=>{
  const f=fixture(),{actor,s,engine,q}=f,a=s.localChoice;
  a.environment='built';assert.deepEqual(K.view(cast(f),actor).memories,[]);
  a.environment='natural-underground';assert.throws(()=>engine.quote(s,q));
  a.facts[0].feet=300;
  assert.equal(K.view(cast(f),actor).memories.length,1);
  a.facts[0].feet++;assert.throws(()=>engine.quote(s,q));a.facts[0].feet--;
  a.facts[0].permitted=false;assert.throws(()=>engine.quote(s,q));a.facts[0].permitted=true;
  a.facts=[1,2,3,4].map(n=>({...a.facts[0],key:'point-'+n,words:'Grove '+n}));
  assert.throws(()=>engine.quote(s,q));a.facts.pop();
  assert.equal(K.view(cast(f),actor).memories.length,3);
});
