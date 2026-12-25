'use strict';
const h=require('../../../campaign/spell-levels/5/create-spelljamming-helm.cjs');
const {test,assert,add}=require('../../dm-spell-workshop.cjs');
test(h,f=>{
  Object.assign(f.input,{size:'large',form:'chair',occupied:false});
  add(f,'crystal-rod',500000);
  f.rod=f.s.casters[f.actor].components.items.at(-1);
  f.rod.held=true;
},(f,s,v)=>{
  assert.equal(v.form,'spelljamming-helm');assert.equal(v.attunedTo,null);
  assert.equal(s.casters[f.actor].components.items.find(t=>t.type==='crystal-rod')?.quantity??0,0);
  assert.equal(f.rod.quantity,1);assert.equal(s.clock,f.s.clock);
},[f=>f.a.touch=false,f=>f.input.form='bench',f=>f.input.occupied=true,
   f=>f.input.size='huge',f=>f.rod.copper--,f=>f.rod.held=false,f=>f.rod.quantity=0]);
