'use strict';
const {assert,point,site,commit,run,view,cold}=require('./dm-spell-ceremony.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const Timing=require('../game/spell-timing.js');
const Focus=require('../campaign/spell-focus.cjs');
const low=()=>1,high=n=>n,no=()=>assert.fail('unexpected draw');
function scene(s){
  const f=view(s);f.id='room';
  for(const e of f.entities)e.kind=s.units[e.id].kind??'creature';
  return f;
}
function prepare(f,h){
  const {s,a,q}=f;
  f.engine=create(library,scene,[h]);
  s.turnNo=4;
  s.units.guardian.saves={dex:0,str:0,con:0};
  s.units.guardian.skills={athletics:2};
  a.survey='plot';q.point=point(6);
  f.site={place:'room',reviewed:true,stamp:s.sceneStamp,spell:h.id,
    volumeReviewed:true,center:q.point,side:h.id==='wrath-of-nature'?60:100};
  s.natureSites={plot:f.site};
  return f;
}
function event(s,kind,extra={}){
  const x=s.effects.find(t=>t.nature);
  return {kind,actor:s.turn.active,turn:s.turnNo,spell:x.spell,instance:x.instance,
    revision:s.revision,stamp:s.sceneStamp,reviewed:true,...extra};
}
function turn(s,actor=s.turn.active){
  const n=cold(s);n.turnNo++;n.turn=Timing.start(actor,['hero','ally','guardian']);
  n.revision++;return n;
}
function invalid(f,...changes){
  for(const mutate of changes){
    const s=cold(f.s),q=cold(f.q);
    mutate(s,s.localChoice,q,s.natureSites.plot);
    const snapshot=cold(s);
    assert.throws(()=>f.engine.quote(s,q));assert.deepEqual(s,snapshot);
  }
}
function paid(h,build,check,extra){
  const make=(f,...args)=>build(prepare(f,h),...args);
  const one=(...args)=>make(site(h),...args);
  run(h,make,(f,out)=>{
    assert.deepEqual(out,commit({...f,s:cold(f.s),q:cold(f.q)}));
    assert.equal(out.effects.length,1);assert.equal(out.effects[0].caster,f.actor);
    check(f,out);
  },()=>{
    const f=one();
    invalid(f,(s,a)=>a.survey='new',s=>s.blocked=true,(s,a,q,z)=>z.stamp='stale',
      (s,a,q,z)=>z.volumeReviewed=false,(s,a,q)=>q.point=point(1),s=>s.places.room.authorized=false);
    const quote=f.engine.quote(f.s,f.q);
    const stale=cold(f.s);stale.natureSites.plot.stamp='different';
    assert.throws(()=>f.engine.commit(stale,f.q,quote,null,no));
    extra(one);
  },7,['board','room','field']);
}
module.exports={assert,point,cold,commit,scene,low,high,no,event,turn,invalid,paid,Focus,site,prepare};
