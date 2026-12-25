'use strict';
// PHB 271. No damage on contact. Halve the affected weapon damage once
// before applying the recipient's defenses, even if multiple rays overlap.
const {agent,World,unit,check,integer,Attacks,Conditions,follow,save,remove}=require('../../dm-spell-agents.cjs');
const id='ray-of-enfeeblement',level=2;
function measure(s,q,scene,a){
  check(q.targets.length===1&&q.targets[0]===a.target&&integer(unit(s,scene,a.place,a.target).saves?.con));
  const selection=World.bind(scene,q.actor,{kind:'creature',range:60,sight:false},q.targets).result;
  return {selection,observations:Attacks.validate(s,q,selection)??null};
}
function apply(s,scene,r,d,die){
  const hit=Attacks.attackOnly(s,{actor:r.caster},{attack:r.attack,ability:r.stat},d.selection,die);
  if(hit.attack.passes)s.effects.push({...r,target:hit.id});
  return [hit];
}
function damage(s,k,{weaponAttack,ability,amount}){
  check(typeof weaponAttack==='boolean'&&integer(amount)&&amount>=0&&(!weaponAttack||typeof ability==='string'));
  return weaponAttack&&ability==='str'&&Conditions.active(s,k,id)?Math.floor(amount/2):amount;
}
function endTurn(s,e,scene,draw){
  return follow(s,e,scene,id,'end-turn',null,draw,(out,r,map,die)=>{
    check(e.actor===r.target&&e.turn>r.turn);
    r.turn=e.turn;
    const test=save(out,scene,e.actor,'con',r.dc,0,die);
    if(test.passes)remove(out,r);
    return [{id:e.actor,save:test}];
  });
}
module.exports=Object.freeze({...agent({id,level,range:60,measure,apply}),damage,endTurn});
