'use strict';
const h=require('../../../campaign/spell-levels/4/mordenkainens-private-sanctum.cjs');
const {assert,site,point,run,cold}=require('../../dm-spell-ceremony.cjs');
function build(f){
  f.q.point=point(1);
  Object.assign(f.a,{region:'grove',origin:f.q.point,surveyed:true,clearVolume:true,
    feet:(f.q.rank-3)*100,seals:['divination','teleport','planes','sensors','sight','sound']});
  return f;
}
run(h,build,(f,s)=>{
  const times=s.clock-f.s.clock;assert.equal(times,600);assert.deepEqual(f.s.places,s.places);
  const last=point(f.a.feet/5),outside=point(f.a.feet/5+1);
  for(const channel of f.a.seals){
    assert(h.blocks(s,'room',channel,last,outside));
    assert(!h.blocks(s,'room',channel,outside,point(0)));
    assert(!h.blocks(s,'unknown',channel,last,outside));
    const later=cold(s);later.clock+=86400;
    assert(!h.blocks(later,'room',channel,last,outside));
  }
  for(const channel of ['sight','sound','teleport'])assert(!h.blocks(s,'room',channel,point(1),point(2)));
  const off=cold(s);off.effects.at(-1).suppressed=true;
  assert(!h.blocks(off,'room','divination',point(1)));
  const copy=cold(f.s);copy.localChoice.feet+=5;
  assert.throws(()=>f.engine.quote(copy,f.q));
},()=>{
  for(const bad of [{feet:4},{feet:0},{seals:[]},{seals:['sight','sight']},{seals:['attack']},
      {origin:point(0)},{surveyed:false}]){
    const f=build(site(h));Object.assign(f.a,bad);assert.throws(()=>f.engine.quote(f.s,f.q));
  }
});
