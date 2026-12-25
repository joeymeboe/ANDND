'use strict';
// AAG 22. Transform an ordinary unoccupied chair. Neither attunement nor
// control over a vessel follows from the transformation.
const {workshop,check,product,sizes}=require('../../dm-spell-workshop.cjs');
const Components=require('../../../game/spell-components.js');
module.exports=Object.freeze(workshop({id:'create-spelljamming-helm',level:5,
  casting:[1,'action'],feet:5,touch:true,material:'crystal-rod',copper:500000,consume:true
},({before:v},s,q)=>{
  check(v.form==='chair'&&sizes.includes(v.size)&&v.occupied===false);
  const caster=s.casters[q.actor];
  const chosen=Components.plan(caster,{verbal:true,somatic:true,
    material:{id:'crystal-rod',minCopper:500000,consume:true}});
  check(caster.components.items.some(t=>t.id===chosen.itemId&&t.held===true));
},(s,c,d)=>product(s,c,d,{magic:true,form:'spelljamming-helm',size:d.before.size,
  occupied:false,attunedTo:null})));
