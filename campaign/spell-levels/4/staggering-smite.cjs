'use strict';
// PHB 2014 p. 278. The hit consumes the trigger even on a successful save.
// A turn serial prevents the victim's current turn from counting as its next.
const {smite}=require('../shared/bonus.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const id='staggering-smite';
function prepare(s,target){
  if(!Number.isSafeInteger(s.units[target].saves?.wis)||!Number.isSafeInteger(s.turnNo))
    throw Error('Missing Staggering Smite facts.');
}
function resolve(s,link,target,before,draw){
  if(s.units[target].dead)return {dead:true};
  const roll=save(s,target,'wis',link.dc,0,draw);
  if(!roll.passes)Object.assign(link,{target,staggeredOn:s.turnNo});
  return {save:roll};
}
function penalties(s,target){
  const staggered=s.effects.some(e=>e.spell===id&&e.target===target&&
    Number.isSafeInteger(e.staggeredOn)&&inTime(s,e)&&!e.suppressed);
  return {attack:Number(staggered),check:Number(staggered),noReaction:staggered};
}
// Invoke on the staged copy at each trusted turn end, even during suppression.
function endTurn(s,actor,turn){
  if(s.turn.active!==actor||s.turnNo!==turn||!Number.isSafeInteger(turn))throw Error('Wrong turn.');
  s.effects=s.effects.filter(e=>!(e.spell===id&&e.target===actor&&e.staggeredOn<turn));
}
module.exports=Object.freeze({...smite({id,level:4,type:'psychic',save:'wisdom',count:4,sides:6,
  melee:true,prepare,resolve}),penalties,endTurn});
