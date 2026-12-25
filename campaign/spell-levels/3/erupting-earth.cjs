// XGE p. 155. Use only approved ground cells. Resolve terrain in the
// same host transaction as damage. A saved cast cannot seed a second field.
'use strict';
const {completed}=require('../../spell-engine/completion.cjs');
const {area}=require('../../spell-world/movement.cjs');
const W=require('../../spell-world/targets.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const id='erupting-earth',level=3;
const check=v=>{if(!v)throw Error('Unavailable terrain.')};
function spec({rank}){
  check(Number.isInteger(rank)&&rank>=level&&rank<=7);
  return {target:{kind:'point',range:120,sight:true,area:{shape:'cube',size:20}},
    material:{id:'obsidian'},save:{ability:'dex',half:true},damage:{type:'bludgeoning',count:rank,sides:12}};
}
function bind(scene,actor,target,targets,point){
  const b=W.bind(scene,actor,target,targets,point);
  check(scene.isGround?.(point)===true);
  b.result.terrain=b.result.cells.filter(p=>{
    const flag=scene.isGround(p);check(typeof flag==='boolean');return flag;
  });
  return b;
}
function debris(before,after,scene){
  const cast=completed(before,after);
  if(!cast||cast.id!==id)return after;
  const next=structuredClone(after),name='debris-'+cast.instance;
  check(!Object.hasOwn(next.areas??={},name)&&scene.revision===before.revision);
  const {point}=after.last.choice;
  const cells=bind(scene,cast.actor,spec({rank:cast.rank}).target,[],point).result.terrain;
  next.areas[name]={...area(cells,{difficult:true}),spell:id,scene:scene.id,created:after.clock};
  if(next.units[cast.actor].place)next.areas[name].place=next.units[cast.actor].place;
  return next;
}
function clear(s,work){
  const {actor,revision,field,point,started,finished}=work,u=s.units[actor],a=s.areas[field];
  check(revision===s.revision&&a?.spell===id&&work.scene===a.scene&&u&&!u.dead&&u.hp>0&&
    work.manual===true&&(!a.place||u.place===a.place)&&work.uninterrupted===true&&Number.isSafeInteger(started)&&started>=a.created&&
    finished===s.clock&&finished-started>=60&&distance(u.position,point)<=5&&
    a.cells.some(x=>key(x)===key(point))&&started>=(s.lastClear?.[actor]??0));
  const next=structuredClone(s);
  next.areas[field].cells=a.cells.filter(x=>key(x)!==key(point));
  if(!next.areas[field].cells.length)delete next.areas[field];
  (next.lastClear??={})[actor]=finished;next.revision++;return next;
}
module.exports=Object.freeze({id,level,spec,bind,debris,clear});
