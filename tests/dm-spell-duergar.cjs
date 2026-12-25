'use strict';
// Single scoped MPMM origin with its real sole-target decision guard.
// No new Enlarge/Reduce handler or shared effect is supplied by this case.
const assert=require('node:assert/strict');
const A=require('../campaign/spell-access.cjs'),X=require('../campaign/dm-spell-access.cjs');
const {known}=require('./dm-spell-access.cjs');
const {pilot,library}=require('./spell-engine/pilot.cjs');
const {create,authorize}=require('../campaign/spell-decision.cjs');
const h=require('../campaign/spell-levels/2/invisibility.cjs');
const {view}=require('./dm-spell-instant.cjs');
const actor='hero',group='race-mpmm-duergar',id=h.id;
function learned(level){
  const r=known(actor,'bard',level);r.policy.books.push('mpmm');
  r.origins=[{actor,group,verified:true,since:1,ability:'wis'}];
  return X.rebuild(library,r);
}
const low=learned(4),p=learned(5);
const picks=z=>A.funding(z,id).filter(t=>t.provider===group);
assert.equal(picks(low).length,0);
assert.deepEqual(picks(p).map(t=>t.mode),['use','slot','slot']);
const {state:s,choice,other}=pilot(actor);
p.components={...s.casters[actor].components,items:[],focusTypes:[]};
s.casters[actor]=p;
s.places={room:{authorized:true,cells:Object.values(s.units).map(u=>u.position)}};
s.sceneStamp='verified-test';
for(const u of Object.values(s.units))u.place='room';
const q={...choice,id,targets:[actor],rank:2,provider:group,mode:'use',decision:'touch'};
const scene=state=>({...view(state),id:'room'});
const engine=create(library,scene,[h.handler(state=>({touch:{spell:id,actor,rank:2,place:'room',
  touch:true,reviewed:true,stamp:state.sceneStamp,revision:state.revision,subjects:[actor]}}))]);
const out=engine.commit(s,q,engine.quote(s,q),null,()=>assert.fail());
assert(out.effects.some(t=>t.target===actor&&t.spell===id&&t.concentration));
assert.deepEqual(picks(out.casters[actor]).map(t=>t.pool),['slot-2','slot-3']);
assert.equal(out.casters[actor].pools['slot-2'].remaining,p.pools['slot-2'].remaining);
for(const spell of [id,'enlarge-reduce']){
  assert.throws(()=>authorize(s,{...q,id:spell,targets:[other]},library),/self only/);
  assert.throws(()=>authorize(s,{...q,id:spell,mode:'slot',rank:3,targets:[actor,other]},library),/self only/);
  assert.equal(authorize(s,{...q,id:spell,mode:'slot',rank:3},library).grant.stat,'wis');
}
console.log(JSON.stringify({edition:library.edition,groups:1,rows:[{actor,group,id,rank:2,mode:q.mode,
  seconds:out.effects.at(-1).until-out.clock,remaining:picks(out.casters[actor]).map(t=>t.pool),refusals:4}]},null,2));
