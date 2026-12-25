// XGE p. 164. Select from measured, visible and stable floor anchors.
// Validate the entire set before the first save. No retries on occupancy.
'use strict';
const {check,begin,subject}=require('../../spell-rulings/host.cjs');
const {empty,placeAll,measured}=require('../../spell-world/relocation.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const W=require('../../spell-world/targets.cjs');
const id='scatter',level=6;
function destinations(scene,actor,targets,points){
  const pick=W.bind(scene,actor,{kind:'creature',range:30,sight:true,max:5},targets);
  check(points.length===targets.length&&new Set(points.map(key)).size===points.length);
  for(const p of points){
    check(scene.isGround(p)===true);
    W.bind(scene,actor,{kind:'point',range:120,sight:true},[],p);
  }
  return pick;
}
function inspect(s,e,room){
  const next=begin(s,e,id,level,5),caster=subject(s,e.actor),{scene,points,dc}=room;
  check(room.actor===e.actor&&room.stamp===e.stamp&&scene.revision===s.revision&&Number.isSafeInteger(dc));
  const pick=destinations(scene,e.actor,e.targets,points);
  check(key(pick.positions[0])===key(caster.position));
  for(const [i,k] of e.targets.entries()){
    const u=subject(s,k);
    check(u.place===caster.place&&!u.dead&&(u.width??1)===1&&key(pick.positions[i+1])===key(u.position)&&
      typeof u.willing==='boolean'&&(u.willing||Number.isSafeInteger(u.saves?.wis)));
    measured(s,caster.place,points[i]);
    check(empty(s,caster.place,points[i]));
  }
  return {next,caster};
}
function apply(s,e,room,draw){
  const {next,caster}=inspect(s,e,room),{points,dc}=room;
  const arrivals=[];
  for(const [i,k] of e.targets.entries()){
    if(!s.units[k].willing&&save(s,k,'wis',dc,0,draw).passes)continue;
    arrivals.push({id:k,position:points[i]});
  }
  return arrivals.length?placeAll(next,caster.place,arrivals):next;
}
module.exports={id,level,destinations,inspect,apply};
