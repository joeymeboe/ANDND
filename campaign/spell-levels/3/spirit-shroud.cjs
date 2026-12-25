'use strict';
// TCE p. 108. The host chooses slow recipients at the start of their
// turns. Neither rider can be extended by a second hit during the same turn.
const {linked}=require('../shared/linked.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='spirit-shroud',choices=Object.freeze(['radiant','necrotic','cold']);
const rule=linked({id,bonus:true,
  select(s,q){check(choices.includes(q.decision));return {type:q.decision}},
  attach(s,e,{type}){Object.assign(e,{type,slowed:[],wounded:[]})}});
function near(s,actor,target){
  const u=s.units[target];
  return u&&u.kind!=='object'&&!u.dead&&distance(s.units[actor].position,u.position)<=10;
}
function extra(s,{actor,target,hit,critical},draw){
  const e=rule.active(s,actor);
  if(!e||!hit||!near(s,actor,target))return null;
  return {type:e.type,...dice(draw,8,Math.floor((e.rank-1)/2),0,critical===true)};
}
// Only after actual damage from the attack. Do not infer damage from a hit.
function wound(s,actor,target,damage){
  const e=rule.active(s,actor);
  if(e&&damage>0&&near(s,actor,target)&&!e.wounded.includes(target))e.wounded.push(target);
}
function turnStart(s,scene,actor,select=false){
  const k=s.turn.active;
  // A suppressed source still ages. It must not restore last turn's marks.
  if(k===actor)for(const link of s.effects){
    if(link.spell===id&&link.caster===actor){link.slowed=[];link.wounded=[]}
  }
  const e=rule.active(s,actor);
  if(!e||!select)return;
  check(scene.revision===s.revision&&near(s,actor,k)&&scene.known(actor,k)&&
    scene.ray(s.units[actor].position,s.units[k].position,k).visible);
  if(!e.slowed.includes(k))e.slowed.push(k);
}
function limits(s,target){
  const links=Object.keys(s.casters).map(k=>rule.active(s,k)).filter(Boolean);
  return {cannotHeal:links.some(e=>e.wounded.includes(target)),speedPenalty:links.some(e=>e.slowed.includes(target))?10:0};
}
module.exports=Object.freeze({...rule,choices,extra,wound,turnStart,limits});
