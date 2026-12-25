// PHB 2014 p. 256. The selected direction changes both the boundary and
// the side protected against attacks, charm, fear and possession.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const {knownType}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const W=require('../../spell-world/wards.cjs');
const id='magic-circle';
function inspect(s,a,f){
  check(a.ground===true&&typeof a.inverted==='boolean');
  return {center:f.aim(a.center,10,true),inverted:a.inverted,types:W.types(a.types)};
}
function apply(s,row,data){
  row.until=row.start+3600*(row.rank-2);
  W.install(s,row,data);
}
function inside(t,p){
  const z=(p.z??0)-t.center.z;
  return z>=0&&z<4&&distance(t.center,{...p,z:t.center.z})<=10;
}
function guards(s,instance,attacker,target){
  const row=s.wards?.[W.ref(instance)],u=subject(s,attacker),v=subject(s,target);
  check(knownType(u.type));
  const protectedSide=row?.spell===id&&W.live(s,row)&&v.place===row.place&&
    row.types.includes(u.type)&&inside(row,v.position)!==row.inverted;
  return {disadvantage:!!protectedSide,prevent:protectedSide?['charmed','frightened','possessed']:[]};
}
// The transport owner consumes a reviewed attempt and checks its real
// destination. This gate does not grant movement or return spell costs.
function crossing(s,e,draw){
  const row=W.get(s,e,id),u=subject(s,e.actor),v=location(s,e.destination);
  graph(v).position(e.to);
  check(knownType(u.type)&&['walk','forced','teleport','planar'].includes(e.method));
  const prior=u.place===row.place&&inside(row,u.position);
  const after=e.destination===row.place&&inside(row,e.to);
  const gated=prior!==after&&after!==row.inverted&&row.types.includes(u.type);
  const world=structuredClone(s);world.revision++;
  if(!gated||e.method==='forced')return {world,allowed:true};
  if(e.method==='walk')return {world,allowed:false};
  const result=save(world,e.actor,'cha',row.dc,0,draw);
  return {world,allowed:result.passes,save:result};
}
const material={alternatives:[[W.item('circle-water',10000,true)],[W.item('silver-iron-powder',10000,true)]]};
module.exports={...W.rule({id,level:3,range:10,minutes:1,seconds:3600,cost:10000,material,inspect,apply}),
  inside,guards,crossing};
