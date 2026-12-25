'use strict';
// Consecutive synthetic host snapshots for the continuation boundary.
// This is not a funding test and does not register a grant.
const assert=require('node:assert/strict');
const {setup,cold,view}=require('./knowledge.cjs');
const {adapter}=require('../../campaign/spell-rulings/completion.cjs');
const rule=require('../../campaign/spell-levels/3/sending.cjs');
for(const actor of ['hero','ally']){
  const {s,other}=setup(actor);
  s.units[actor].familiar=[other];
  const authority={contacts:{[actor]:{[other]:{authorized:true,crossPlane:false,messages:{one:'Stay here.'}}}}};
  const decision='offer-a';
  const q={revision:1,actor,targets:[other],decision,id:rule.id,rank:3};
  const table=(state,k)=>({[decision]:{revision:state.revision,actor:k,subjects:[other],spell:rule.id,
    stamp:'room',rank:3,option:'one',authority}});
  const reader=adapter(rule,table);
  const ticket=reader.validate(s,q);
  const after={...cold(s),revision:2,last:{choice:q}};
  const {state,continuation}=reader.finish(s,after,ticket);
  assert.equal(state.revision,2);assert.deepEqual(view(state,other).memories,['Stay here.']);
  assert.deepEqual(continuation,{kind:'reply',actor:other,instance:'cast-2',subject:other,decision});
  assert(!JSON.stringify([ticket,continuation]).includes('Stay here.'));
  assert.deepEqual(reader.finish(s,cold(after),ticket),{state,continuation});
  for(const bad of [{interrupt:{}},{pending:{}},{revision:3},{last:{...after.last,countered:true}}])
    assert.equal(reader.finish(s,{...after,...bad},ticket),null);
  for(const patch of [{actor:other},{targets:['guardian']},{decision:'forged'},{rank:5}])
    assert.throws(()=>reader.validate(s,{...q,...patch}));
  assert.throws(()=>reader.finish(s,{...after,sceneStamp:'yard'},ticket));
  assert.throws(()=>reader.finish(s,after,{...ticket,decision:'unreviewed'}));
}
console.log('PASS two trusted continuations with no unreviewed, unpaid, countered or stale reply.');
