'use strict';
// PHB 239. One exact raw lot. This adapter handles a single bounding box.
// A connected irregular volume needs a separate survey.
const {workshop,check,product,valid,positive,sizes,within}=require('../../dm-spell-workshop.cjs');
module.exports=Object.freeze(workshop({
  id:'fabricate',level:4,casting:[10,'minute'],feet:120,visible:true,components:'VS'
},({before:v,plan:p},s,q)=>{
  check(v.raw===true&&valid(v.material)&&v.material===p.material&&valid(v.quality)&&
    ['mineral','fiber','wood'].includes(v.family)&&positive(v.quantity)&&p.quantity===v.quantity&&
    p.yieldApproved===true&&p.nonliving===true&&p.magic===false&&valid(p.form)&&
    !p.creature&&sizes.includes(p.size));
  if(p.tool!==null)check(valid(p.tool)&&s.units[q.actor].artisanTools?.includes(p.tool));
  const mineral=v.family==='mineral';
  if(mineral)check(p.size!=='large');
  within(p.inches,mineral?60:120);
},(s,c,d)=>{
  const {plan:p,before:v}=d;
  product(s,c,d,{material:v.material,quality:v.quality,family:v.family,form:p.form,
    inches:p.inches,size:p.size,raw:false,magic:false});
}));
