'use strict';
// Route only host-observed intervals through the registered level-six handler.
const assert=require('node:assert/strict');
const {setup,cold}=require('../spell-world/knowledge.cjs');
const {library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {longEffect}=require('../../campaign/spell-engine/long-effects.cjs');
const feast=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const never=()=>assert.fail('unearned roll');
const engine=create(library,never,[longEffect(feast)]);
for(const actor of ['hero','ally']){
  const {s,other,event}=setup(actor);s.clock=700;
  for(const u of Object.values(s.units))u.place='room';
  const e=event(feast.id,6,[]),both=[actor,other];
  const ready=feast.apply(s,e,{stamp:e.stamp,revision:s.revision,place:'room',startedAt:100,
    clear:true,position:{q:6,r:0},bowlConsumed:true});
  const step=(state,from,through,continuous,extra={})=>{
    const x=cold(state);x.clock=through;
    const request={...e,revision:x.revision,kind:'attendance'};
    return engine.attend(x,request,{confirmed:true,stamp:e.stamp,place:'room',instance:e.instance,
      from,through,continuous,revision:x.revision,...extra});
  };
  const eat=(x,proof,draw=never)=>engine.eat(x,{...e,revision:x.revision,kind:'eat'},proof,draw);
  const begun=step(ready,700,700,both);
  assert.throws(()=>step(begun,700,1200,both,{revision:2}));
  assert.throws(()=>step(begun,701,1000,both));
  assert.throws(()=>step(begun,700,4301,both));
  const half=step(begun,700,2500,[other]);
  assert.throws(()=>step(half,2500,4300,both));
  assert.throws(()=>eat({...half,clock:4300}));
  const done=step(half,2500,4300,[other]);
  assert.throws(()=>eat(done,{stamp:e.stamp,place:'room',instance:e.instance,start:700,
    confirmed:true,fullHour:both}));
  const result=eat(done,null,()=>5);
  assert.deepEqual(result,eat(cold(done),null,()=>5));
  assert.deepEqual(result.units[actor],s.units[actor]);
  assert.equal(feast.traits(result,actor),null);
  assert.equal(feast.traits(result,other).gain,10);
  assert.throws(()=>eat(result));
  const empty=step(begun,700,701,[]);
  assert.deepEqual(empty.feasts,{});assert.deepEqual(empty.casters,ready.casters);
  assert.throws(()=>step(empty,701,701,both));
}
console.log('PASS both seats, interrupted diner, exact hour, lost and replayed intervals, no rejoin or double award.');
