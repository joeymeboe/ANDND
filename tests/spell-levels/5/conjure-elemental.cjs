'use strict';
const {site,run,summons,commit,assert,point}=require('../../dm-spell-ceremony.cjs');
const h=require('../../../campaign/spell-levels/5/conjure-elemental.cjs');
const F=require('../../../campaign/spell-focus.cjs');
const start=()=>summons(site(h));
run(h,summons,({actor},s)=>{
  assert.equal(s.clock,60);
  const [g]=s.conjurations,k='visitor-0';
  assert.equal(g.initiative,13);assert.equal(s.units[k].order,'defend');
  const e={actor,revision:s.revision,instance:g.instance,authorized:true,stamp:s.sceneStamp,
    spell:h.id,targets:[k],heard:true,verbal:true,order:'guard'};
  const out=h.command(s,e);
  assert.deepEqual(out.turn,s.turn);assert.equal(out.units[k].order,'guard');
  assert.throws(()=>h.command(out,e));
  assert.throws(()=>h.command(s,{...e,heard:false}));
  F.release(out,actor);
  const hostile=h.finishGroup(out,{...e,revision:out.revision,cause:'focus',breakVerified:true});
  assert.equal(hostile.units[k].hostileTo,actor);assert(!hostile.units[k].owner);
  assert.throws(()=>h.command(hostile,{...e,revision:hostile.revision}));
  hostile.clock=g.until;
  assert(!h.finishGroup(hostile,{...e,revision:hostile.revision,cause:'expiry'}).units[k]);
  s.units[k].hp=0;
  assert(!h.finishGroup(s,{...e,cause:'zero',target:k}).effects.length);
},()=>{
  for(const change of [f=>f.a.roster[0].cr++,f=>f.a.roster[0].position=point(7),
    f=>f.a.roster[0].position=point(12),f=>f.a.filled=false,f=>f.s.places.room.cells.pop(),
    f=>f.a.roster[0].element='air',f=>f.s.blocked=true,f=>f.a.templatesApproved=false]){
    const f=start();change(f);assert.throws(()=>commit(f));
  }
});
