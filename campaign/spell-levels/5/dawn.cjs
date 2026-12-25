'use strict';
// XGE p. 153. Creation and a creature's turn end are separate exposures.
// Changing the cylinder's location does not create a new cylinder.
const {action}=require('./destructive-wave.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {check,choice,stamp,subject}=require('../../spell-rulings/host.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='dawn',level=5,material={id:'sunburst-pendant',minCopper:10000};
const effect=dc=>({dc,save:{ability:'con',half:true},damage:{type:'radiant',count:4,sides:10}});
function cylinder(s,scene,place,center,caster){
  check(scene.id===place&&scene.revision===s.revision);
  const cells=s.places[place].cells.filter(p=>{
    const z=(p.z??0)-center.z;
    if(z<0||z>=8||distance(center,{...p,z:center.z})>30)return false;
    const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');
    return ray.clear;
  }).map(S.point);
  check(S.has(cells,center)&&!s.effects.some(r=>r.spell===id&&r.caster!==caster&&
    Conditions.inTime(s,r)&&r.surface.place===place&&r.surface.cells.some(p=>S.has(cells,p))));
  return {place,center,cells,bright:true,sunlight:true};
}
function handler(lookup){
  function measure(s,q,scene,target,dc){
    const a=choice(lookup(s,q.actor),q.decision);
    check(stamp(s.sceneStamp)&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&dc>0&&
      !q.targets.length&&Array.isArray(a.subjects)&&!a.subjects.length);
    const f=S.frame(s,q,scene,a,60),center=f.aim(a.center);
    const surface=cylinder(s,scene,f.place,center,q.actor);
    const ids=f.creatures(surface.cells),selection={ids,cover:ids.map(()=>0)};
    const spell=effect(dc);
    Saves.validate(s,q,spell,selection);
    return {surface,selection,auras:Saves.hasAuras(s)?Saves.measure(s,spell,selection,scene):null};
  }
  function apply(s,c,result,draw,link,scene){
    const {surface,selection}=result.detail;
    link.surface={...surface,end:{}};link.dc=result.dc;
    if(!selection.ids.length)return [];
    const stage={...s,revision:scene.revision};
    const events=Saves.apply(stage,s.last.choice,effect(link.dc),selection,draw,scene);
    Object.assign(s,stage,{revision:c.instance});
    return events;
  }
  return action({id,level,components:'VSM',range:['point','feet',60],duration:['timed','minute',1],
    target:{kind:'local'},material,seconds:60,focus:true,measure,apply});
}
function source(s,e,kind){
  const src=S.source(s,e,id);
  check(e.kind===kind&&s.turn.active===e.actor&&!s.focusSave&&
    (e.caster===undefined||src.caster===e.caster));
  return src;
}
function move(s,e,sceneFor){
  const src=source(s,e,'move'),u=subject(s,e.actor),a=src.surface;
  check(src.caster===e.actor&&s.turn.bonus&&Conditions.traits(s,e.actor).canAct&&
    (a.moved??-1)<e.turn&&a.cells.some(p=>distance(p,u.position)<=60));
  const center=S.point(e.center);
  graph(s.places[a.place]).position(center);
  check(distance(a.center,center)<=60);
  const area=cylinder(s,sceneFor(s,e.actor),a.place,center,e.actor);
  const world=structuredClone(s);
  Object.assign(S.source(world,e,id).surface,area,{moved:e.turn});
  world.turn.bonus=false;world.revision++;
  return {world,events:[]};
}
function end(s,e,draw,sceneFor){
  const src=source(s,e,'end'),u=subject(s,e.actor),a=src.surface;
  check(!u.dead&&u.kind!=='object'&&(u.width??1)===1&&S.has(a.cells,u.position)&&
    (a.end[e.actor]??-1)<e.turn);
  const world=structuredClone(s),{rolls,die}=ledger(draw);
  S.source(world,e,id).surface.end[e.actor]=e.turn;
  const q={id,actor:src.caster,rank:src.rank},selection={ids:[e.actor],cover:[0]},spell=effect(src.dc);
  Saves.validate(s,q,spell,selection);
  const events=Saves.apply(world,q,spell,selection,die,sceneFor?.(s,e.actor));
  events[0].rolls=rolls;world.revision++;
  return {world:Links.reconcile(s,world),events};
}
function sunlight(s,place,p){
  return S.active(s,place).some(r=>r.spell===id&&S.has(r.surface.cells,p));
}
const direct=handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler,move,end,sunlight});
