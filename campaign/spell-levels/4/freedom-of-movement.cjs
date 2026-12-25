'use strict';
// PHB 2014 p. 244. Terrain, magic and underwater penalties are distinct
// from physical obstacles, existing movement expenditure and breath.
const {touch}=require('../shared/touch.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const rule=touch({id:'freedom-of-movement',level:4,focus:false,material:{id:'leather-strap'}});
function prevents(s,target,kind,magical){
  return magical===true&&['paralyzed','restrained'].includes(kind)&&rule.active(s,target);
}
function movement(s,target,{difficult,underwater,attackPenalty,base,slowed}){
  const free=rule.active(s,target);
  return {difficult:!free&&difficult,underwater:!free&&underwater,
    attackPenalty:!(free&&underwater)&&attackPenalty,speed:free?base:slowed};
}
// Called for a trusted single-speed stride. A grapple already makes the
// displayed remainder zero. Pay the special 5 feet against base minus spent,
// then recompute the remainder with all other conditions still in place.
function escape(s,{revision,actor,turn,condition}){
  const b=s.stride,u=s.units[actor];
  if(!b||!u||s.revision!==revision||s.turn.active!==actor||b.subject!==actor||
    !Number.isSafeInteger(turn)||s.turnNo!==turn||b.turn!==turn||!s.sceneStamp||s.sceneStamp!==b.stamp||
    s.pending||s.interrupt||s.review||s.turn.prompt||s.pendingContacts||s.pendingFall||s.travelPending||s.spellPath||
    !rule.active(s,actor)||!Conditions.traits(s,actor).canAct||!Conditions.unique(s,actor,condition)||
    !Conditions.list(s,actor).some(c=>c.id===condition&&c.magical===false&&
      ['restrained','grappled'].includes(c.kind))||b.base-b.spent<5)throw Error('Unavailable escape.');
  const {refresh}=require('../../spell-world/stride.cjs');
  const next=refresh(s);
  Conditions.remove(next,actor,condition);
  next.stride.spent+=5;
  next.revision++;
  return refresh(next);
}
module.exports=Object.freeze({...rule,prevents,movement,escape});
