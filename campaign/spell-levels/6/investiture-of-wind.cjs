'use strict';
// XGE p. 160. An explicit square-grid movement ruling is required before
// rolling, including direction at the exact center and order of resolution.
const {investiture,check}=require('../shared/investiture.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {step}=require('../../spell-world/movement.cjs');
const fly=require('../3/fly.cjs');
const sizes=['tiny','small','medium','large','huge','gargantuan'];
function prepare(s,scene,{actor,point},ids){
  const keys=ids.filter(k=>{
    const size=sizes.indexOf(s.units[k].size);
    check(size>=0);
    return size<=3;
  });
  if(!keys.length)return [];
  const offer=s.windOffers?.[actor]?.[key(point)];
  check(offer?.verified===true&&offer.contactFree===true&&offer.actor===actor&&
    offer.revision===s.revision&&offer.stamp===s.sceneStamp&&Array.isArray(offer.order)&&
    offer.order.length===keys.length&&new Set(offer.order).size===keys.length&&
    offer.order.every(k=>keys.includes(k)));
  const map=graph(scene);
  return offer.order.map(k=>{
    const u=s.units[k],path=offer.paths[k];
    check(u.grounded===true&&(u.width??1)===1&&Array.isArray(path)&&path.length<=2);
    let prev=u.position;
    for(const p of path){
      check((prev.z??0)===(p.z??0)&&distance(prev,p)===5&&
        distance(point,p)>distance(point,prev)&&map.edge(prev,p));
      prev=p;
    }
    return {id:k,path:structuredClone(path)};
  });
}
function apply(s,e,hits,details,scene){
  for(const {id,path} of details){
    const hit=hits.find(h=>h.id===id);
    if(hit.save.passes||!path.length)continue;
    const from=s.units[id].position;
    const {world,events}=step({...s,areas:s.areas??{}},scene,
      {kind:'forced',subject:id,revision:s.revision,feet:10,path});
    check(events.every(e=>e.reason==='stopped'));
    // Fold the move into the action's revision. Blocked edges and occupied
    // landings stop the push without inventing an alternate path.
    world.revision=s.revision;
    Object.assign(s,world);
    hit.moved={from,to:{...s.units[id].position}};
  }
}
const rule=investiture({id:'investiture-of-wind',title:'Swirling wind',shape:'cube',ability:'con',
  damage:{type:'bludgeoning',count:2,sides:10},prepare,apply});
function disadvantage(s,target,{weaponAttack,ranged}){
  return weaponAttack===true&&ranged===true&&!!rule.active(s,target);
}
function flight(s,target){return rule.active(s,target)?require('../../spell-world/altitude.cjs').speed(s,target,60):0}
// Use the existing measured support and alternate flight checks. This
// temporary view cannot register Fly or change any permanent spell record.
function falls(before,after,floor){
  const project=e=>e.spell===rule.id?{...e,spell:'fly'}:e;
  return fly.falls({...before,effects:before.effects.filter(e=>e.spell===rule.id).map(project)},
    {...after,effects:after.effects.map(project)},floor);
}
module.exports=Object.freeze({...rule,disadvantage,flight,falls});
