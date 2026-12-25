'use strict';
const h=require('../../../campaign/spell-levels/4/fabricate.cjs');
const {test,assert,commit}=require('../../dm-spell-workshop.cjs');
test(h,f=>{
  f.s.units[f.actor].artisanTools=['weavers-tools'];
  Object.assign(f.input,{material:'wool',raw:true,family:'fiber',quantity:8,quality:'fine'});
  Object.assign(f.plan,{material:'wool',inches:[120,60,2],form:'rug',size:'large',tool:'weavers-tools',
    nonliving:true,magic:false,quantity:8,yieldApproved:true});
},(f,s,v)=>{
  assert.equal(v.form,'rug');assert.equal(v.raw,false);assert.equal(v.quality,'fine');
  assert.equal(v.material,'wool');assert.equal(s.clock,f.s.clock+600);
},[f=>f.plan.tool='potters-tools',f=>f.input.magic=true,f=>f.plan.inches[2]=121,
   f=>f.plan.quantity=9,f=>f.plan.material='silk',f=>f.input.family='mineral',
   f=>f.input.creature=true,f=>f.plan.magic=true,f=>f.plan.yieldApproved=false],
build=>{
  const f=build();Object.assign(f.input,{family:'mineral',material:'clay'});
  Object.assign(f.plan,{material:'clay',inches:[60,60,60],size:'medium',tool:null,form:'brick'});
  assert.equal(commit(f).workshops.room.objects.lot.form,'brick');
  f.plan.inches[0]++;assert.throws(()=>f.engine.quote(f.s,f.q));
});
