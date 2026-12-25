'use strict';
// XGE p. 162. Location belongs only to this caster and only while the
// target shares a plane. It never changes the global knowledge or hide flags.
const {isDeepStrictEqual:equal}=require('node:util');
const {action}=require('../5/destructive-wave.cjs');
const {check,named,World,Conditions,creature,dice,save,hit}=require('../../dm-spell-instant.cjs');
const {valid,sync}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const id='mind-spike',level=2,seconds=3600;
function plane(s,k){
  const u=s.units[k],site=s.places?.[u?.place];
  return site?.authorized===true&&valid(site.plane)?site.plane:null;
}
function measure(s,q,scene,target,dc){
  const a=named(s,q),caster=creature(s,q.actor);
  check(a.place===caster.place&&scene.id===a.place&&scene.revision===s.revision&&
    plane(s,q.actor)&&equal(a.subjects,q.targets)&&!Conditions.traits(s,q.actor).blinded);
  const frame=World.bind(scene,q.actor,target,q.targets);
  const u=creature(s,q.targets[0],'wis');
  check(u.place===a.place&&key(caster.position)===key(frame.positions[0])&&
    key(u.position)===key(frame.positions[1]));
  const effect={dc,save:{ability:'wis',half:true},damage:{type:'psychic',count:q.rank+1,sides:8}};
  Saves.validate(s,q,effect,frame.result);
  return {reference:a,positions:frame.positions,selection:frame.result,plane:plane(s,q.actor),
    auras:Saves.hasAuras(s)?Saves.measure(s,effect,frame.result,scene):null};
}
function apply(s,c,result,draw,link,scene){
  const k=c.targets[0],stage={...s,revision:s.revision-1};
  const part={type:'psychic',...dice(draw,8,c.rank+1)};
  const event={id:k,...save(stage,k,'wis',result.dc,draw,scene)};
  // Preserve concentration on a failed save before resolving damage, so
  // self damage or a linked recipient can break it during the same cast.
  if(event.save.passes)stage.effects=stage.effects.filter(r=>r!==link);
  else link.target=k;
  hit(stage,event,part,draw,scene);
  Object.assign(s,stage,{revision:c.instance});
  delete s.localChoice;
  return [event];
}
function source(s,observer,target){
  if(!plane(s,observer)||plane(s,observer)!==plane(s,target))return;
  return s.effects.find(r=>r.spell===id&&r.caster===observer&&r.target===target&&
    r.concentration===true&&!r.suppressed&&Conditions.inTime(s,r));
}
function tracks(s,observer,target){return !!source(s,observer,target)}
// Called only by the authorized observer's private host. Do not copy cell
// metadata, other occupants, or any permission to see through obstructions.
function locate(s,e){
  sync(s,e);
  const r=source(s,e.actor,e.target);
  if(!r||e.permitted!==true||e.reviewed!==true||e.instance!==r.instance)return null;
  const u=s.units[e.target],{q,r:row,z=0}=measured(s,u.place,u.position);
  return {place:u.place,position:{q,r:row,z},canHide:false,invisibilityBenefits:false};
}
module.exports=Object.freeze({...action({id,level,components:'S',range:['point','feet',60],
  duration:['timed','hour',1],seconds,focus:true,target:{kind:'creature',range:60,sight:true},
  measure,apply}),tracks,locate});
