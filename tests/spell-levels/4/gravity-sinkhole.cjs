'use strict';
const {assert,setup,run,paid,point}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/4/gravity-sinkhole.cjs');
function aim(f){
  f.q.targets=[];f.q.point=point(8);
  f.s.gravity={verified:true,actor:f.actor,revision:1,stamp:f.s.sceneStamp,
    grounded:true,contactFree:true,order:['guardian',f.other]};
  f.s.units.guardian.hidden=true;
  return f;
}
run(h,aim,({actor,other,q,s,engine},out)=>{
  assert.equal(out.units[actor].hp,120);
  for(const id of [other,'guardian'])assert.equal(out.units[id].hp,120-3*(q.rank+1));
  assert.deepEqual(out.units.guardian.position,point(8));
  assert.deepEqual(out.units[other].position,point(7));
  assert.equal(out.last.rolls.length,q.rank+3);
  assert(!JSON.stringify(engine.quote(s,q)).includes('guardian'));
},()=>{
  const f=aim(setup(h)),a=f.engine.quote(f.s,f.q);
  f.s.gravity.order.reverse();
  assert.throws(()=>f.engine.commit(f.s,f.q,a,null,()=>1));
  const next=paid(f);assert.deepEqual(next.units.guardian.position,point(9));
  const save=paid(f,n=>n===20?20:3);
  assert.deepEqual(save.units.guardian.position,point(10));
  assert.equal(save.units.guardian.hp,113);
  const invalid=aim(setup(h));invalid.s.gravity.grounded=false;
  assert.throws(()=>invalid.engine.quote(invalid.s,invalid.q));
  invalid.s.gravity.grounded=true;invalid.s.gravity.order.pop();
  assert.throws(()=>invalid.engine.quote(invalid.s,invalid.q));
  const wall=aim(setup(h));wall.s.walls={barrier:{place:'room',edges:['10,0,0>9,0,0'],walk:true}};
  assert.deepEqual(paid(wall).units.guardian.position,point(10));
});
