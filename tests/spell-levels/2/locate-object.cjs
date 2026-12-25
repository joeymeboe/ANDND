'use strict';
const {assert,site,cold,view}=require('../../dm-spell-ceremony.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
function paid(f,draw=()=>assert.fail('unexpected roll'),secret){
  const {s,q,engine}=f,reader=segment(library,view,s,[f.h]),quote=engine.quote(s,q);
  if(secret)assert(!JSON.stringify(quote).includes(secret));
  let log=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},draw);
  if(log.state.pending){
    assert.deepEqual(log.state.casters,s.casters);
    log=reader.append(log,{kind:'elapsed',revision:log.state.revision,
      seconds:log.state.pending.remaining,interrupt:false},draw);
  }
  const out=reader.restore(cold(log));
  assert.equal(out.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining-1);
  assert.equal(out.last.local.id,q.id);
  return out;
}
const fixture=(h,...args)=>({...site(h,...args),h});
module.exports={paid,fixture};
if(require.main===module){
  const h=require('../../../campaign/spell-levels/2/locate-object.cjs');
  const f=fixture(h),{s,q,a,engine,actor}=f;
  Object.assign(a,{kind:'specific',ref:'brass-key',familiar:true,seenFeet:31});
  assert.throws(()=>engine.quote(s,q));
  a.seenFeet=30;
  const n=paid(f,undefined,a.ref),pick={matches:true,feet:1000,bearing:'west',blocked:false,permitted:true,
    lead:false,moving:true,heading:'south'};
  const e={actor,observer:actor,stamp:s.sceneStamp,place:a.place,revision:n.revision,ref:a.ref,
    instance:n.revision,reviewed:true,complete:true,candidates:[pick]};
  assert.deepEqual(h.direction(n,e),{direction:'west',movement:'south'});
  pick.lead=true;assert.equal(h.direction(n,e),null);
  n.clock+=600;assert.throws(()=>h.direction(n,e));
  console.log('Locate Object · recognition, heading, lead and expiry.');
}
