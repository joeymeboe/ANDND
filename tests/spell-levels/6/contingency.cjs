'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('../../spell-world/knowledge.cjs');
const library=require('../../spell-source-join.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,arm,processEvent}=require('../../../campaign/spell-levels/6/contingency.cjs');
const never=()=>assert.fail('unexpected activation');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,event,other}=setup(actor);s.clock=700;
  const item='ivory';
  s.casters[actor].components.items=[{id:item,type:'figurine',carried:true,quantity:1,owner:actor,represents:actor,copper:150000}];
  const e=event(id,rank,[actor]);
  // Deliberately synthetic paired receipt and effect sink. This cannot
  // authorize a new cast, a linked effect or a deduction in the reader.
  const outer={actor,spell:id,rank,paid:true,components:true,figurine:item};
  const linked={actor,target:actor,spell:'mirror-image',rank:2,canTargetSelf:true,canCast:true,paid:true,components:true};
  const proof={authorized:true,startedAt:100,completedAt:700,uninterrupted:true,
    instance:e.instance,item,condition:'submerged',outer,linked};
  const stored=arm(s,e,proof,library),start=cold(stored);
  assert.deepEqual(stored.effects,[]);
  for(const patch of [{paid:false},{target:other},{canTargetSelf:false},{components:false},{spell:'shield'},
    {spell:'fly',rank:3},{spell:'disintegrate',rank:6},{rank:1}])
    assert.throws(()=>arm(s,e,{...proof,linked:{...linked,...patch}},library));
  for(const patch of [{uninterrupted:false},{startedAt:101},{item:'missing'},{outer:{...outer,paid:false}}])
    assert.throws(()=>arm(s,e,{...proof,...patch},library));
  const q=(state,condition)=>({actor,instance:e.instance,condition,stamp:s.sceneStamp,revision:state.revision});
  const pause=processEvent({...stored,clock:800},q(stored,'wounded'),never);
  const release=n=>processEvent(n,q(n,'submerged'),(out,k)=>{
    assert(!out.contingencies[actor]);assert.equal(k.target,actor);
    out.effects.push(k);return {...k,resolved:true};
  });
  const end=release(cold(pause));
  assert.deepEqual(end,release(pause));assert.equal(end.effects.length,1);
  assert.equal(end.effects[0].spell,'mirror-image');assert.deepEqual(end.casters,s.casters);
  assert.throws(()=>release(end));assert.deepEqual(stored,start);
  const separated=cold(stored);separated.casters[actor].components.items=[];
  for(const n of [separated,{...stored,clock:864700}]){
    const expired=processEvent(n,q(n,'submerged'),never);
    assert.deepEqual(expired.effects,[]);assert(!expired.contingencies[actor]);
  }
  const newer=arm({...stored,clock:1300},{...e,instance:'again',revision:2},{...proof,instance:'again',
    condition:'wounded',startedAt:700,completedAt:1300},library);
  assert.throws(()=>release(newer));
  assert.equal(newer.contingencies[actor].condition,'wounded');
  results.push({actor,rank,armedAt:700,expiresAt:864700,triggered:1,additionalDebits:0,syntheticReceipt:true});
}
console.log(JSON.stringify(results));
