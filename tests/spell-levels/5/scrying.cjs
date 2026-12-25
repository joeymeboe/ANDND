'use strict';
const h=require('../../../campaign/spell-levels/5/scrying.cjs');
const {assert,site,point,run,cold,add,commit}=require('../../dm-spell-ceremony.cjs');
const {view}=require('../../../campaign/spell-rulings/knowledge.cjs');
function build(f){
  f.s.places.room.plane='test';
  f.s.units.guardian.saves.wis=0;f.s.units.guardian.hidden=true;
  Object.assign(f.a,{at:point(8),atPlace:'room',region:'grove',approvedSite:true,accessReviewed:true,
    kind:'creature',subject:'guardian',familiarity:'familiar',connection:'body',custody:f.actor,
    item:'sample',consent:false});
  add(f,'scrying-focus',100000);
  return f;
}
function ward(s,actor){s.effects.push({spell:'nondetection',rank:3,wardKind:'creature',caster:actor,
  target:'guardian',instance:0,start:0,until:28800,concentration:false})}
function event(f,s){
  const fact={channel:'sight',kind:'creature',subject:'guardian',words:'Quiet steps',permitted:true,supported:true,
    observed:true,stamp:s.sceneStamp,actor:f.actor,region:'grove',revision:s.revision,instance:s.revision};
  return {stamp:s.sceneStamp,revision:s.revision,instance:s.revision,actor:f.actor,atPlace:'room',at:point(8),
    region:'grove',reviewed:true,approvedSite:true,facts:[fact,...['permitted','observed','supported'].map(k=>
      ({...fact,[k]:false,words:'private'})),{...fact,actor:f.other,words:'other'},{...fact,words:'speech',
        medium:'speech',channel:'sound',speaker:'guardian',language:'unknown'}]};
}
run(h,build,(f,s)=>{
  const e=event(f,s);assert(!s.last.scryingSave.passes);
  const after=h.observe(cold(s),e);
  assert.deepEqual(view(after,f.actor).memories,['Quiet steps']);
  assert.deepEqual(view(after,f.other).memories,[]);
  assert.throws(()=>h.observe(after,e));
  const off=cold(s);ward(off,f.other);
  assert.deepEqual(view(h.observe(off,e),f.actor).memories,[]);
  const end=cold(s);end.clock+=600;assert.throws(()=>h.observe(end,e));
  const moved=cold(s);moved.units.guardian.position=point(13);
  assert.throws(()=>h.observe(moved,e));
  assert.deepEqual(view(h.observe(moved,{...e,pathReviewed:true,at:point(12)}),f.actor).memories,['Quiet steps']);
  const quote=JSON.stringify(f.engine.quote(f.s,f.q));
  assert(!quote.includes('guardian')&&!quote.includes('sample'));
},()=>{
  for(const bad of [{at:point(7)},{approvedSite:false},{familiarity:'unknown'},{connection:'unknown'},
    {custody:'another'},{consent:true},{atPlace:'unapproved'}]){
    const f=build(site(h));Object.assign(f.a,bad);assert.throws(()=>f.engine.quote(f.s,f.q));
  }
  const f=build(site(h));f.a.familiarity='secondhand';f.a.connection='none';
  const saved=commit(f,n=>n);assert(saved.last.scryingSave.passes);
  assert.equal(saved.scryingLocks[0].until,saved.clock+86400);assert(!saved.effects.some(t=>t.spell===h.id));
  f.s.scryingLocks=saved.scryingLocks;assert.throws(()=>f.engine.quote(f.s,f.q));
  f.s.clock=saved.scryingLocks[0].until;
  Object.assign(f.a,{consent:true,informed:true,willing:true});
  const yes=commit(f,()=>assert.fail());assert(yes.effects.some(t=>t.spell===h.id));
  const w=build(site(h));ward(w.s,w.other);
  const no=commit(w,()=>assert.fail());assert(!no.effects.some(t=>t.spell===h.id));
  const siteCast=build(site(h));
  for(const k of ['subject','connection','consent','item','familiarity','custody'])delete siteCast.a[k];
  siteCast.a.kind='location';assert.throws(()=>siteCast.engine.quote(siteCast.s,siteCast.q));
  siteCast.a.seenBy=siteCast.actor;
  const at=commit(siteCast,()=>assert.fail());
  assert(!at.effects.at(-1).watched);assert.throws(()=>h.observe(at,{...event(siteCast,at),at:point(9)}));
  siteCast.s.casters[siteCast.actor].components.items.at(-1).copper--;
  assert.throws(()=>siteCast.engine.quote(siteCast.s,siteCast.q));
});
