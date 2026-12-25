'use strict';
// PHB 2014 p. 219. The first melee weapon hit consumes the trigger.
const {smite}=require('../shared/bonus.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const id='blinding-smite';
const rule=smite({id,level:3,type:'radiant',save:'constitution',count:3,sides:8,melee:true,
  prepare(s,target){check(Number.isSafeInteger(s.units[target].saves?.con))},
  resolve(s,e,target,before,draw){
    if(s.units[target].dead)return {dead:true};
    const roll=save(s,target,'con',e.dc,0,draw);
    if(!roll.passes)Object.assign(e,{target,condition:'blinded',conditionId:id+'-'+e.instance,magical:true});
    return {save:roll};
  }});
// Called once in the trusted transaction ending the affected creature's turn.
function repeat(s,caster,turn,draw){
  const link=rule.active(s,caster);
  check(link?.condition==='blinded'&&link.target===s.turn.active&&Number.isSafeInteger(turn)&&
    turn===s.turnNo&&(link.lastTurn??-1)<turn);
  const roll=save(s,link.target,'con',link.dc,0,draw);
  link.lastTurn=turn;
  if(roll.passes){delete link.condition;delete link.conditionId}
  return roll;
}
module.exports=Object.freeze({...rule,repeat});
