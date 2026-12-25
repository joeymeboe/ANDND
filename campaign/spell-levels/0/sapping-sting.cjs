'use strict';
// EGW 189. Dunamancy access stays with the earned grant reader.
const {cantrip}=require('../../spell-engine/cantrips.cjs');
const {visible}=require('../../spell-rulings/instant.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const id='sapping-sting';
function select(s,q,scene){
  const k=visible(s,q,scene,30);
  return {ids:[k],cover:[0],positions:[s.units[q.actor].position,s.units[k].position]};
}
function apply(s,c,selection,effect,draw,scene){
  const events=Saves.apply(s,s.last.choice,effect,selection,draw,scene);
  const [e]=events,k=e.id,u=s.units[k];
  if(!e.save.passes&&!u.dead&&!C.immunities(s,k).has('prone')&&!C.list(s,k).some(x=>x.kind==='prone')){
    (u.conditions??=[]).push({kind:'prone',id:id+'-'+c.instance+'-'+k});
    e.prone=true;
  }
  return events;
}
module.exports=cantrip({id,range:['point','feet',30],components:'VS',
  ability:'con',type:'necrotic',sides:4,select,apply});
