'use strict';
const {assert,setup,run,paid}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/4/locate-creature.cjs');
function aim(f){
  f.q.targets=[];f.q.decision='opaque';
  Object.assign(f.s.localChoice,{kind:'kind',familiar:true,seenFeet:30,ref:'known-kind'});
  return f;
}
run(h,aim,({actor,other},out)=>{
  const t={feet:1000,changedForm:false,blocked:false,runningWaterFeet:9,bearing:'west',
    moving:true,heading:'north',matches:true};
  const e={instance:2,actor,revision:2,stamp:out.sceneStamp,ref:'known-kind',complete:true,
    reviewed:true,observer:actor,candidates:[t]};
  const observe=(...candidates)=>h.direction(out,{...e,candidates});
  assert.deepEqual(h.direction(out,e),{direction:'west',movement:'north'});
  assert.deepEqual(observe(t,{...t,feet:10,moving:false,bearing:'south'}),{direction:'south'});
  for(const change of [{changedForm:true},{runningWaterFeet:10},{feet:1001},{blocked:true}])
    assert.equal(observe({...t,...change}),null);
  assert.equal(observe(),null);
  assert.throws(()=>observe(t,t));
  assert.throws(()=>h.direction(out,{...e,observer:other}));
  assert.throws(()=>h.direction(out,{...e,complete:false}));
  out.clock=3600;assert.throws(()=>h.direction(out,e));
},()=>{
  const f=aim(setup(h));f.s.localChoice.kind='specific';f.s.localChoice.seenFeet=31;
  assert.throws(()=>f.engine.quote(f.s,f.q));
  f.s.localChoice.seenFeet=15;const quote=f.engine.quote(f.s,f.q);
  assert(!JSON.stringify(quote).includes('known-kind'));
  assert.equal(paid(f).effects[0].seek.query,'specific');
  f.s.localChoice.ref='another';
  assert.throws(()=>f.engine.commit(f.s,f.q,quote,null,()=>1));
});
