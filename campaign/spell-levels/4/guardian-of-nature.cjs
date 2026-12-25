'use strict';
// XGE p. 157. Read benefits from the current form. Never add them to a
// permanent profile, and never restore spent temporary HP on a refresh.
const {bonus}=require('../shared/bonus.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const id='guardian-of-nature',forms=Object.freeze(['primal-beast','great-tree']);
const check=ok=>{if(!ok)throw Error('Unavailable guardian form.')};
function select(s,q){
  const form=q.decision;
  check(forms.includes(form));
  const u=s.units[q.actor],temp=u.temp??0;
  check(Number.isSafeInteger(temp)&&temp>=0);
  if(form==='primal-beast')return {form};
  // A replacement of this very form also ends its own remaining pool.
  const previous=u.tempSource?.spell===id&&u.tempSource.caster===q.actor;
  const choice=previous||!temp?'take':s.guardianTempChoice?.[q.actor];
  check(['take','keep'].includes(choice));
  return {form,temp,choice};
}
function attach(s,link,{form,choice}){
  link.form=form;
  if(choice==='take'){
    const u=s.units[link.caster];
    u.temp=10;u.tempSource={spell:id,caster:link.caster,instance:link.instance};
  }
}
const rule=bonus({id,level:4,type:'force',select,attach});
function traits(s,actor,ability){
  const form=rule.active(s,actor)?.form;
  const beast=form==='primal-beast',tree=form==='great-tree';
  return {walkBonus:beast?10:0,darkvision:beast?120:0,conSaveAdvantage:Number(tree),
    attackAdvantage:Number(beast&&ability==='str'||tree&&['dex','wis'].includes(ability))};
}
function extra(s,{actor,weaponAttack,melee,hit,critical},draw){
  if(rule.active(s,actor)?.form!=='primal-beast'||weaponAttack!==true||melee!==true||hit!==true)return null;
  check(typeof critical==='boolean');
  return {type:'force',...dice(draw,6,1,0,critical)};
}
// Host supplies hostility and whether this is a ground cell on this floor.
// Re-evaluate on entry, caster movement, takeoff, landing and suppression.
function difficult(s,actor,point,{enemy,ground}){
  const u=s.units[actor];
  return enemy===true&&ground===true&&u.grounded===true&&rule.active(s,actor)?.form==='great-tree'&&
    distance(u.position,point)<=15;
}
// Call on a staged copy after focus and time changes. New temporary HP from
// another source always replaces the provenance along with the pool.
function reconcile(s){
  for(const u of Object.values(s.units)){
    const source=u.tempSource;
    if(source?.spell===id&&!s.effects.some(e=>e.spell===id&&e.instance===source.instance&&
      e.caster===source.caster&&e.form==='great-tree'&&inTime(s,e))){
      u.temp=0;delete u.tempSource;
    }
  }
}
module.exports=Object.freeze({...rule,forms,traits,extra,difficult,reconcile});
