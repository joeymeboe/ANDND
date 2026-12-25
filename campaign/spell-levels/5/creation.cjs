'use strict';
// PHB 229. Materials with no reviewed lifetime stay unavailable. The
// shortest lifetime applies to all parts of a composite object.
const {workshop,check,product,valid,within,expire}=require('../../dm-spell-workshop.cjs');
const duration={plant:86400,stone:43200,crystal:43200,precious:3600,gem:600,adamantine:60,mithral:60};
const h=workshop({id:'creation',level:5,casting:[1,'minute'],feet:30,
  material:'matching-sample',duration:['special',null,null]
},(data,s,q,o)=>{
  const p=data.plan;
  check(p.nonliving===true&&p.magic===false&&valid(p.form)&&o.matched===true&&
    p.seenBy===q.actor&&Array.isArray(p.materials)&&p.materials.length>0&&
    p.materials.length===new Set(p.materials).size&&
    p.materials.every(k=>valid(k)&&Object.hasOwn(duration,k)));
  within(p.inches,60*(q.rank-4));
  data.seconds=Math.min(...p.materials.map(k=>duration[k]));
},(s,c,d)=>{
  const until=s.clock+d.seconds,p=d.plan;
  check(Number.isSafeInteger(until));
  product(s,c,d,{magic:false,form:p.form,inches:p.inches,materials:p.materials,shadow:true,
    until,eligibleComponent:false});
  s.effects.push({spell:c.id,caster:c.actor,instance:c.instance,target:c.actor,rank:c.rank,
    object:p.result,place:d.place,start:s.clock,until,concentration:false});
});
module.exports=Object.freeze({...h,expire});
