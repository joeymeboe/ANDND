'use strict';
// PHB 2014 p. 252. Footprint persists through the caster's following turn.
// Only the ground layer of the confirmed cylinder becomes difficult.
const W=require('../../spell-world/targets.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {area}=require('../../spell-world/movement.cjs');
const id='ice-storm',level=4;
function check(v){if(!v)throw Error('Invalid Ice Storm boundary.')}
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=4&&rank<=7);
  return {target:{kind:'point',range:300,sight:false,area:{shape:'cylinder',size:20,height:40}},
    material:{id:'dust-and-water'},save:{ability:'dex',half:true},
    damage:[{type:'bludgeoning',count:rank-2,sides:8},{type:'cold',count:4,sides:6}]};
}
function bind(scene,actor,target,targets,point){
  const b=W.bind(scene,actor,target,targets,point);
  b.result.ground=b.result.cells.filter(p=>{
    const value=scene.isGround?.(p);check(typeof value==='boolean');return value;
  });
  return b;
}
function ground(before,after,scene){
  const cast=completed(before,after);
  if(cast?.id!==id)return after;
  const key='hail-'+cast.instance;
  check(scene.revision===before.revision&&typeof scene.id==='string'&&scene.id&&
    Number.isSafeInteger(before.turnNo)&&before.turnNo===after.turnNo&&!after.areas?.[key]);
  const cells=bind(scene,cast.actor,spec(cast).target,[],after.last.choice.point).result.ground;
  if(!cells.length)return after;
  const out=structuredClone(after);
  (out.areas??={})[key]={...area(cells,{difficult:true}),spell:id,scene:scene.id,
    caster:cast.actor,since:before.turnNo,instance:cast.instance};
  return out;
}
// Supply each real end of turn exactly once. The transaction owner commits.
function expire(s,event){
  check(event.kind==='end-turn'&&event.revision===s.revision&&s.turn.active===event.actor&&
    Number.isSafeInteger(event.turn)&&event.turn===s.turnNo);
  const names=Object.keys(s.areas??{}).filter(k=>{
    const a=s.areas[k];return a.spell===id&&a.caster===event.actor&&a.since<event.turn;
  });
  if(!names.length)return s;
  const out=structuredClone(s);
  for(const k of names)delete out.areas[k];
  return out;
}
module.exports=Object.freeze({id,level,spec,bind,ground,expire});
