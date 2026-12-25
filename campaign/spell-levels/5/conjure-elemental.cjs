'use strict';
// PHB 225. The host approves the material, full volume and chosen creature.
const {ceremony,check}=require('../../dm-spell-ceremony.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const C=require('../../dm-spell-conjuration.cjs');
const id='conjure-elemental',level=5;
function inspect(s,q,o,scene){
  check(['air','earth','water','fire'].includes(o.element)&&o.filled===true&&
    o.roster?.[0]?.element===o.element&&o.matchedMaterial===true);
  const area=[];
  for(const i of [0,1])for(const j of [0,1])for(const k of [0,1]){
    const p=measured(s,o.place,{q:q.point.q+i,r:q.point.r+j,z:(q.point.z??0)+k});
    check(distance(s.units[q.actor].position,p)<=90&&scene.ray(s.units[q.actor].position,p).clear);
    area.push(p);
  }
  return C.roster(s,q,o,scene,'elemental',{area,count:1,max:q.rank});
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'minute'],range:['point','feet',90],
  target:{kind:'point',range:90,sight:false},material:'elemental-sample',duration:['timed','hour',1],
  focus:true,seconds:3600,inspect,apply:C.create}),command:C.command,finishGroup:C.finish});
