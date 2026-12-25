'use strict';
// XGE p. 158. The flames belong to the ongoing spell, separate from
// ordinary fires on objects. Neither packet scales with the slot.
const {inTime}=require('../../spell-engine/conditions.cjs');
const id='immolation',level=5;
function spec({rank}){
  if(!Number.isSafeInteger(rank)||rank<level||rank>7)throw Error('Invalid Immolation rank.');
  return {target:{kind:'creature',range:90,sight:true},save:{ability:'dex',half:true},
    damage:{type:'fire',count:8,sides:6},repeat:{seconds:60,damage:{type:'fire',count:4,sides:6}}};
}
// Host observation only. Never expose an unseen subject in the public preview.
function light(s,target){
  return s.effects.some(e=>e.spell===id&&e.target===target&&!e.suppressed&&inTime(s,e))?
    {magical:true,brightFeet:30,dimAdditionalFeet:30}:null;
}
module.exports=Object.freeze({id,level,spec,light});
