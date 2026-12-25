'use strict';
const h=require('../../../campaign/spell-levels/4/hallucinatory-terrain.cjs');
const {assert,site,point,run,cold}=require('../../dm-spell-ceremony.cjs');
function build(f){
  f.q.point=point(0);f.s.units[f.actor].investigation=10;
  Object.assign(f.a,{region:'grove',origin:f.q.point,natural:true,apparentNatural:true,
    surveyed:true,clearVolume:true,feet:150,image:'plateau'});
  return f;
}
run(h,build,(f,s)=>{
  const e={actor:f.actor,stamp:s.sceneStamp,revision:s.revision,reviewed:true,caster:f.actor,
    instance:s.revision,region:'grove',place:'room',perceived:true,at:point(0),kind:'natural',sense:'sight'};
  assert.equal(h.project(s,e).faint,false);
  for(const kind of ['object','equipment','structure','creature'])assert.equal(h.project(s,{...e,kind}),null);
  assert.equal(h.project(s,{...e,sense:'touch'}),null);
  assert.equal(h.project(s,{...e,truesight:true}).faint,true);
  const seen=h.inspect(s,{...e,kind:'touch',obvious:true}).world;
  assert(h.project(seen,{...e,revision:seen.revision}).faint);
  assert(!h.project(seen,{...e,revision:seen.revision,actor:f.other}).faint);
  const restored=cold(s);restored.turn.actions=1;
  const tested=h.inspect(restored,{...e,kind:'investigate',fearInSight:false},()=>20);
  assert(tested.test.passes);assert.equal(tested.world.turn.actions,0);
  assert.deepEqual(s.places,f.s.places);
  const later=cold(s);later.clock+=86400;
  assert.throws(()=>h.project(later,e));
},()=>{
  for(const bad of [{feet:149},{apparentNatural:false},{natural:false},{origin:point(1)},{clearVolume:false}]){
    const f=build(site(h));Object.assign(f.a,bad);assert.throws(()=>f.engine.quote(f.s,f.q));
  }
});
