'use strict';
// PHB 2014 p. 216. Block a new disease, never cure an existing one.
// The cause of the save matters, independently of its ability or damage.
const {aura}=require('./aura-of-life.cjs');
const rule=aura('aura-of-purity',4);
const conditions=new Set(['blinded','charmed','deafened','frightened','paralyzed','poisoned','stunned']);
function resist(s,scene,target){return rule.covers(s,scene,target)?['poison']:[]}
function prevents(s,scene,target,kind){
  return kind==='disease'&&rule.covers(s,scene,target);
}
function advantage(s,scene,target,causes){
  if(!Array.isArray(causes))throw Error('Missing save origin.');
  return causes.some(c=>conditions.has(c))&&rule.covers(s,scene,target);
}
module.exports=Object.freeze({...rule,resist,prevents,advantage});
