'use strict';
const h=require('../../../campaign/spell-levels/4/find-greater-steed.cjs');
const {checked,admit,invalid,event,assert,cold,point,commit}=require('../../dm-spell-called.cjs');
function build(f,species='dire-wolf'){
  const {s,a,q,actor}=f;
  s.steedBonds={[actor]:null};s.units[actor].languages=['common'];
  q.point=point(2);
  Object.assign(a,{position:q.point,language:'common',spirit:'celestial',bondsReviewed:true});
  admit(f,'mount',{species,type:'beast',width:species==='peryton'?1:2,int:4,languages:[]});
  return f;
}
function verify(f,out){
  const g=out.calls[0],mount=out.units.mount;
  assert.equal(out.clock,600);
  assert.equal(g.until,null);assert.equal(out.effects.length,0);
  assert.deepEqual([mount.owner,mount.scores.int,mount.understands,mount.type],
    [f.actor,6,['common'],'celestial']);
  const order=event(out,g,{orderApproved:true,order:'approach',targets:['mount'],telepathic:true});
  assert.equal(h.command(out,order).units.mount.order,'approach');
  const far=cold(out);far.units.mount.position=point(1057);assert.throws(()=>h.command(far,order));
  const e=event(out,g,{cause:'dismiss',gearClear:true,dismounted:true});
  const away=h.finishGroup(out,e);
  assert(!away.units.mount);assert.equal(away.turn.actions,0);
  assert.equal(away.steedBonds[f.actor].absent,true);
  assert.throws(()=>h.finishGroup(out,{...e,gearClear:false}));
}
checked(h,build,verify,one=>{
  const f=one();
  invalid(f,s=>s.steedBonds[f.actor]={spell:'find-steed'},(s,a)=>a.spirit='beast',
    (s,a)=>a.language='elvish',s=>s.summonSheets['test-mount'].hp++,
    s=>s.units.guardian.position=point(3),s=>s.places.room.cells.pop()&&
      s.places.room.cells.splice(s.places.room.cells.findIndex(p=>p.q===3&&p.r===1),1));
  for(const species of ['griffon','pegasus','peryton','rhinoceros','saber-toothed-tiger'])
    assert.equal(commit(one(species)).units.mount.species,species);
  const bad=one('unapproved');assert.throws(()=>bad.engine.quote(bad.s,bad.q));
  const out=commit(f),g=out.calls[0],e=event(out,g,{cause:'zero',dismounted:true,gearClear:true});
  assert.throws(()=>h.finishGroup(out,e));
  out.units.mount.hp=0;out.units.mount.conditions=['prone'];
  const away=h.finishGroup(out,e);
  const re=one();
  Object.assign(re.s,{calls:away.calls,steedBonds:away.steedBonds,revision:away.revision,
    clock:away.clock,casters:away.casters});
  re.a.revision=re.q.revision=away.revision;
  invalid(re,(s,a)=>a.spirit='fey');
  const restored=commit(re);
  assert.equal(restored.units.mount.hp,restored.units.mount.maxHp);
  assert.deepEqual(restored.units.mount.conditions,[]);assert.equal(restored.calls.length,1);
  const release=event(restored,restored.calls[0],{cause:'release',gearClear:true,dismounted:true});
  assert.equal(h.finishGroup(restored,release).steedBonds[f.actor],null);
});
