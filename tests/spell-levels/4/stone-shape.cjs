'use strict';
const h=require('../../../campaign/spell-levels/4/stone-shape.cjs');
const {test,assert}=require('../../dm-spell-workshop.cjs');
test(h,f=>{
  Object.assign(f.input,{material:'stone',detached:true,inches:[60,12,20]});
  Object.assign(f.plan,{sameStone:true,detail:'simple',hinges:2,latches:1,
    form:'box',inches:[24,30,20],structural:false});
  f.a.shapeReviewed=true;
},(f,s,v)=>{
  assert.equal(v.form,'box');assert.equal(v.hinges,2);assert.equal(v.latches,1);
  assert.equal(v.material,'stone');assert.equal(s.clock,f.s.clock);
},[f=>f.input.material='glass',f=>f.a.touch=false,f=>f.input.detached=false,
   f=>f.input.size='large',f=>f.plan.hinges=3,f=>f.plan.latches=2,f=>f.plan.detail='clockwork',
   f=>f.plan.structural=true,f=>f.input.inches[0]=61]);
