'use strict';
// PHB 278. Detached, measured stone only. Structural changes must be
// reviewed with the navigation owner before enabling any changes to a wall.
const {workshop,check,product,valid,sizes,within}=require('../../dm-spell-workshop.cjs');
module.exports=Object.freeze(workshop({id:'stone-shape',level:4,
  casting:[1,'action'],feet:5,touch:true,material:'soft-clay'
},({before:v,plan:p},s,q,o)=>{
  check(sizes.slice(0,3).includes(v.size)&&v.material==='stone'&&v.detached===true&&
    p.sameStone===true&&p.detail==='simple'&&[0,1,2].includes(p.hinges)&&[0,1].includes(p.latches)&&
    o.shapeReviewed===true&&valid(p.form)&&p.structural===false);
  within(v.inches,60);within(p.inches,60);
},(s,c,d)=>{
  const {plan:p,before:v}=d;
  product(s,c,d,{material:'stone',size:v.size,detached:true,form:p.form,
    inches:p.inches,hinges:p.hinges,latches:p.latches,magic:false});
}));
