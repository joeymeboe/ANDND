'use strict';
// Only the new concealed enclosure path, using the existing sensor fixture
// conventions. Test actor-specific sight without exposing the missed reason.
const {site,cold,point,add,commit,assert,sha}=require('./dm-spell-ceremony.cjs');
const h=require('../campaign/spell-levels/5/scrying.cjs');
const {view}=require('../campaign/spell-rulings/knowledge.cjs');
const f=site(h,'hero',5),{s,q,a,actor}=f;
s.places.room.plane='test';s.units.guardian.saves.wis=0;
Object.assign(a,{at:point(8),atPlace:'room',region:'north',approvedSite:true,accessReviewed:true,
  kind:'creature',subject:'guardian',familiarity:'met',connection:'none',consent:true,willing:true,informed:true});
add(f,'scrying-focus',100000);
const quote=f.engine.quote(s,q);
function sealed(v,at){
  const copy=cold(v);
  copy.wards={area:{instance:90,spell:'temple-of-the-gods',place:'room',origin:point(at),
    feet:5,start:v.clock,until:v.clock+900}};
  return copy;
}
for(const at of [8,10]){
  const blocked=sealed(s,at);
  assert.deepEqual(f.engine.quote(blocked,q),quote);
  const out=commit({...f,s:blocked},()=>assert.fail());
  assert.equal(out.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
  assert(!out.effects.some(r=>r.spell===h.id));
}
const open=commit(f,()=>assert.fail()),instance=open.revision;
const fact={channel:'sight',kind:'place',words:'Daylight',permitted:true,supported:true,observed:true,
  actor,region:a.region,instance,stamp:s.sceneStamp,revision:instance};
const e={actor,instance,stamp:s.sceneStamp,revision:instance,atPlace:'room',at:a.at,
  reviewed:true,approvedSite:true,region:a.region,facts:[fact]};
const hidden=h.observe(cold(sealed(open,8)),e);
assert.deepEqual(view(hidden,actor).memories,[]);
assert.deepEqual(view(h.observe(open,e),actor).memories,['Daylight']);
console.log(JSON.stringify({id:h.id,outputs:[{actor,context:s.context,rank:5,digest:sha(hidden)}],
  equalQuotes:2,paidMisses:2,privateObservation:true}));
