'use strict';
// PHB p. 277. A measured wall or ceiling is a surface, never free flight.
// Only the selected edge is walkable during this one movement transaction.
const {ceremony,check,Conditions,subject}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {creature}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const id='spider-climb';
function inspect(s,q,o,scene,frame){
  const u=creature(s,q.targets[0]);
  check(o.touch===true&&equal(o.subjects,q.targets)&&u.willing===true&&scene.id===o.place&&
    scene.revision===s.revision&&u.place===o.place&&key(u.position)===key(frame.positions[1])&&
    key(subject(s,q.actor).position)===key(frame.positions[0]));
  return frame.positions;
}
function apply(s,c){
  s.effects.push({spell:id,caster:c.actor,target:c.targets[0],rank:c.rank,instance:c.instance,
    start:s.clock,until:s.clock+3600,concentration:true});
}
function active(s,k){return Conditions.active(s,k,id)}
function mobility(s,k,walking,climb=0){
  check([walking,climb].every(n=>Number.isSafeInteger(n)&&n>=0));
  const enabled=active(s,k)&&Conditions.traits(s,k).canMove;
  return {speed:enabled?Math.max(walking,climb):climb,handsFree:enabled,ceiling:enabled};
}
function step(s,e,draw,sceneFor){
  sync(s,e);
  const u=subject(s,e.actor),site=location(s,u.place);
  const edge=site.links.find(x=>key(x.from)===key(u.position)&&key(x.to)===key(e.to));
  check(e.kind==='climb'&&e.reviewed===true&&e.place===u.place&&key(e.from)===key(u.position)&&
    ['wall','ceiling'].includes(edge?.climb)&&edge.climb===e.surface&&edge.spread===true&&
    mobility(s,e.actor,e.walking).speed>0&&!u.airborne&&!s.pendingLevitation);
  const links=site.links.map(r=>r===edge?{...r,walk:true}:r);
  const state={...s,places:{...s.places,[u.place]:{...site,links}}};
  const result=require('../../spell-engine/fields.cjs').step(state,{...e,kind:'walk'},draw,sceneFor);
  result.world.places[u.place]=structuredClone(site);
  return result;
}
module.exports=Object.freeze({...ceremony({id,level:2,material:'bitumen-and-spider',casting:[1,'action'],
  range:['point','touch',null],target:{kind:'creature',range:5,sight:false},focus:true,
  duration:['timed','hour',1],seconds:3600,inspect,apply}),active,mobility,step});
