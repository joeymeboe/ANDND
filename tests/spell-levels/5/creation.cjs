'use strict';
const h=require('../../../campaign/spell-levels/5/creation.cjs');
const {test,assert,cold,commit}=require('../../dm-spell-workshop.cjs');
test(h,f=>{
  Object.assign(f.plan,{form:'model',seenBy:f.actor,inches:[60*(f.q.rank-4),12,8],
    nonliving:true,magic:false,result:'figure',materials:['plant','stone','gem']});
  f.a.matched=true;
},(f,s,v)=>{
  assert.equal(s.clock,f.s.clock+60);assert.equal(v.until,s.clock+600);
  assert.equal(v.eligibleComponent,false);assert.equal(v.shadow,true);
  const e={reviewed:true,clear:true,place:'room',object:v.id,actor:f.actor,workRevision:2,
    stamp:s.sceneStamp,revision:s.revision,instance:v.origin.instance};
  const early=cold(s);early.clock=v.until-1;assert.throws(()=>h.expire(early,e));
  const at=cold(s);at.clock=v.until;
  assert.throws(()=>h.expire(at,{...e,clear:false}));
  const end=h.expire(at,e);
  assert(!end.workshops.room.objects.figure);assert.throws(()=>h.expire(end,e));
},[f=>f.plan.seenBy=f.other,f=>f.plan.materials=[],f=>f.plan.materials=['unlisted'],
   f=>f.plan.inches[0]++,f=>f.plan.nonliving=false,f=>f.plan.magic=true,
   f=>f.a.matched=false,f=>f.plan.result='constructor'],
build=>{
  for(const [kind,n] of Object.entries({plant:86400,stone:43200,crystal:43200,precious:3600,
    gem:600,adamantine:60,mithral:60})){
    const f=build();f.plan.materials=[kind];const s=commit(f);
    assert.equal(s.workshops.room.objects.figure.until-s.clock,n);
  }
});
