'use strict';
// XGE p. 159. A quake affects only other creatures on the measured ground.
const {investiture,check}=require('../shared/investiture.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {nearest}=require('../../spell-world/relocation.cjs');
const {release}=require('../../spell-focus.cjs');
const rule=investiture({id:'investiture-of-stone',title:'Earthquake',shape:'sphere',ability:'dex',
  include(s,actor,key){
    if(key===actor)return false;
    const u=s.units[key];
    check(typeof u.grounded==='boolean');
    return u.grounded;
  },
  apply(s,e,hits){
    for(const hit of hits){
      const key=hit.id;
      if(hit.save.passes||Conditions.immunities(s,key).has('prone')||
         Conditions.list(s,key).some(c=>c.kind==='prone'))continue;
      // Prone persists independently of the caster's later concentration.
      (s.units[key].conditions??=[]).push({kind:'prone',id:'quake-'+(s.revision+1)+'-'+key});
      hit.prone=true;
    }
  }});
function resist(s,k,{attack,magical}){
  return attack===true&&magical===false&&rule.active(s,k)?['bludgeoning','piercing','slashing']:[];
}
function traverses(s,k,material){
  return ['earth','stone'].includes(material)&&!!rule.active(s,k);
}
// Only on ending movement inside verified solid material. A complete host
// landing order resolves ties, never a guessed map position or a UI cell.
function eject(s,{actor,instance,revision,stamp,turn,verified,ended,material}){
  const u=s.units[actor];
  check(verified===true&&ended===true&&s.revision===revision&&stamp&&s.sceneStamp===stamp&&
    Number.isSafeInteger(turn)&&s.turnNo===turn&&traverses(s,actor,material)&&
    rule.active(s,actor).instance===instance);
  const next=nearest(s,u.place,u.position,[actor]);
  release(next,actor);
  if(!Conditions.immunities(next,actor).has('stunned')){
    (next.units[actor].conditions??=[]).push({id:'stone-ejection-'+instance,kind:'stunned',
      spell:rule.id,stunnedOn:turn});
  }
  next.revision++;
  return next;
}
function endTurn(s,actor,turn){
  check(Number.isSafeInteger(turn)&&s.turnNo===turn&&s.turn.active===actor);
  const u=s.units[actor];
  if(u.conditions)u.conditions=u.conditions.filter(c=>!(c.kind==='stunned'&&c.spell===rule.id&&c.stunnedOn<turn));
}
module.exports=Object.freeze({...rule,resist,ignores:traverses,traverses,eject,endTurn});
