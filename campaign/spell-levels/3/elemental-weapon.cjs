'use strict';
// PHB 2014 p. 237. Enchantment follows a specific nonmagical weapon.
const {linked,objectOffer}=require('../shared/linked.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const id='elemental-weapon';
const choices=['acid','cold','fire','lightning','thunder'];
function live(s,target){
  const u=s.units[target];
  return s.effects.findLast(e=>e.spell===id&&e.target===target&&e.weapon===u?.instance&&
    !u.destroyed&&!e.suppressed&&inTime(s,e));
}
const rule=linked({id,touch:true,minutes:60,
  select(s,q,target){
    const {u,pick}=objectOffer(s,q,target,'weapon');
    check(u.magical===false&&choices.includes(pick.energy)&&!live(s,target)&&
      !s.effects.some(e=>e.target===target&&e.spell==='holy-weapon'&&!e.suppressed&&inTime(s,e)));
    return {weapon:u.instance,energy:pick.energy,holder:u.carriedBy??null};
  },
  attach(s,e,{weapon,energy}){Object.assign(e,{weapon,energy,bonus:Math.floor((e.rank-1)/2)})}});
function traits(s,target){
  const e=live(s,target);
  return {magical:!!e||s.units[target]?.magical===true,attack:e?.bonus??0};
}
function extra(s,{weapon,hit,weaponAttack,critical},draw){
  const e=live(s,weapon);
  return e&&hit&&weaponAttack?{type:e.energy,...dice(draw,4,e.bonus,0,critical===true)}:null;
}
module.exports=Object.freeze({...rule,traits,extra});
