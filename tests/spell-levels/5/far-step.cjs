'use strict';
const {assert,setup,run,point,view,cold}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/far-step.cjs');
const Timing=require('../../../game/spell-timing.js');
function aim(f){
  f.q.targets=[];f.q.decision='opaque';
  Object.assign(f.s.localChoice,{kind:'destination',place:'room',position:point(12),landAllowed:true,arrivalReviewed:true});
  return f;
}
run(h,aim,({actor,other,q},out)=>{
  assert.deepEqual(out.units[actor].position,point(12));assert(!out.turn.bonus&&out.turn.bonusCast);
  out.turn=Timing.next(Timing.next(out.turn,other),actor);out.turnSerial+=2;
  Object.assign(out.localChoice,{revision:out.revision,position:point(0)});
  const e={...q,revision:out.revision,instance:out.revision};
  const next=h.repeat(out,e,view(out));
  assert.deepEqual(next,h.repeat(cold(out),cold(e),view(out)));
  assert.deepEqual(next.units[actor].position,point(0));assert(!next.turn.bonus&&!next.turn.bonusCast);
  assert.deepEqual(out.casters,next.casters);
  assert.throws(()=>h.repeat(next,e,view(next)));
  out.clock=60;assert.throws(()=>h.repeat(out,e,view(out)));
},()=>{
  for(const m of [{position:point(13)},{position:point(10)},{place:'elsewhere'},{landAllowed:false},
    {arrivalReviewed:false},{stamp:'stale'}]){
    const f=aim(setup(h));Object.assign(f.s.localChoice,m);
    assert.throws(()=>f.engine.quote(f.s,f.q));
  }
  const f=aim(setup(h)),a=f.engine.quote(f.s,f.q);
  f.s.units.guardian.position=point(12);
  assert.throws(()=>f.engine.commit(f.s,f.q,a,null,()=>1));
});
