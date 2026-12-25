// PHB p. 239. Dropping an item and acquiring frightened are distinct
// consequences of a failed save. Releasing focus never returns an item.
'use strict';
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const id='fear',level=3,feet=30;
function selection(s,q,a){
  return {point:subject(s,q.actor).position,
    spec:{kind:'point',range:0,sight:false,area:{shape:'cone',size:feet,direction:a.direction}}};
}
function eligible(s,k){
  const t=subject(s,k);
  check(Array.isArray(t.held)&&Array.isArray(t.items)&&new Set(t.held).size===t.held.length&&
    t.held.every(i=>valid(i)&&t.items.filter(x=>x===i).length===1));
  return true;
}
function failed(s,k){
  const t=subject(s,k);
  for(const item of t.held){
    t.items.splice(t.items.indexOf(item),1);
    (s.droppedItems??=[]).push({owner:k,item,place:t.place,position:{...t.position}});
  }
  t.held=[];
}
function obligation(s,k){
  const r=H.live(s,id,k);
  return r&&r.movedTurn!==s.turnNo?{caster:r.caster,instance:r.instance,action:'dash',route:'safest-away'}:null;
}
module.exports=Object.freeze({id,level,feet,seconds:60,ability:'wis',condition:'frightened',components:'VSM',
  material:{id:'fear-material'},selection,eligible,failed,obligation,walk:(s,e)=>H.travel(s,e,id),
  endTurn:(s,e,draw)=>H.turnEnd(s,e,id,draw)});
