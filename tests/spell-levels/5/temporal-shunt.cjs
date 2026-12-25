'use strict';
const {assert,cold,setup,point}=require('../../dm-spell-instant.cjs');
const timing=require('../../../game/spell-timing.js');
const h=require('../../../campaign/spell-levels/5/temporal-shunt.cjs');
const {sha}=require('../../dm-spell-ceremony.cjs');
const outputs=[];
function suspended(actor,rank,kind){
  const f=setup(h,actor,rank),{s,q,other}=f;
  delete s.localChoice;
  s.turn=timing.start(other,[actor,other,'guardian']);
  s.places.room.landingComplete=true;s.places.room.landingOrder=s.places.room.cells;
  for(const k of [other,'guardian'])s.units[k].saves.wis=0;
  s.units.third={...cold(s.units.guardian),position:point(11)};
  const e={actor,source:other,revision:s.revision,rank,kind,token:'decision',event:1,spell:h.id,
    reviewed:true,visible:true,turn:s.turnSerial,stamp:s.sceneStamp,suspended:true,unresolved:true,
    ...(kind==='casting'?{started:true,paymentRecorded:true}:{rolled:true})};
  f.start=s;f.event=e;
  f.s=h.trigger(s,e);
  Object.assign(q,{revision:f.s.revision,decision:e.token,trigger:e.event,
    targets:[other,'guardian','third'].slice(0,rank-4)});
  return f;
}
for(const actor of ['hero','ally'])for(let rank=5;rank<=7;rank++)for(const kind of ['attack','casting']){
  const f=suspended(actor,rank,kind),{s,q,engine,other,event:e}=f;
  const preview=engine.quote(s,q),commit=(z,n)=>engine.commit(z,q,preview,null,()=>n);
  const out=commit(s,1);assert.deepEqual(out,commit(cold(s),1));
  assert.equal(out.shuntVerdict.resolution,kind==='attack'?'miss':'wasted');
  assert.equal(out.turn.reactions[actor],false);assert.deepEqual(out.casters[other],s.casters[other]);
  assert.equal(out.casters[actor].pools[preview.pool].remaining,s.casters[actor].pools[preview.pool].remaining-1);
  assert.equal(Object.keys(out.shunted).length,q.targets.length);
  assert(out.shunted[other].omitFromMemory);assert(!out.units[other].position);
  const begin={actor:other,kind:'turn-start',turn:s.turnSerial+3,firstSince:e.turn,reviewed:true,
    event:e.event,instance:out.revision,stamp:out.sceneStamp,revision:out.revision};
  assert.throws(()=>h.returnAtStart(out,begin));
  const next=cold(out);next.turnSerial=begin.turn;
  const restored=h.returnAtStart(next,begin);
  assert.deepEqual(restored.units[other].position,point(7));assert(!restored.shunted[other]);
  assert.throws(()=>h.returnAtStart(restored,begin));
  next.units[actor].position=point(7);
  const moved=h.returnAtStart(next,begin);
  assert.deepEqual(moved.units[other].position,point(6));
  const good=commit(s,20);
  assert.equal(good.shuntVerdict.resolution,'continue');assert(!good.shunted);
  const passed=h.decline(s,{actor,event:e.event,stamp:e.stamp,revision:s.revision});
  assert(passed.turn.reactions[actor]);assert.deepEqual(passed.casters,s.casters);
  assert.equal(passed.shuntVerdict.resolution,'continue');
  for(const bad of [{visible:false},{suspended:false},{source:actor},{unresolved:false},
      kind==='casting'?{paymentRecorded:false}:{rolled:false}])assert.throws(()=>h.trigger(f.start,{...e,...bad}));
  for(const bad of [{targets:['guardian']},{trigger:2},{decision:'other'},{targets:[other,'guardian','third','hero']}])
    assert.throws(()=>engine.quote(s,{...q,...bad}));
  const hidden=cold(s);hidden.units[other].hidden=true;assert.throws(()=>engine.quote(hidden,q));
  if(rank===7){const wide=cold(s);wide.units.third.position=point(14);assert.throws(()=>engine.quote(wide,q))}
  outputs.push({actor,rank,kind,context:'board',digest:sha(out),save:sha(good)});
}
console.log(JSON.stringify({id:h.id,outputs}));
