'use strict';
// XGE p. 159. Ground cost and a failed save's speed reduction are distinct.
const {investiture,check}=require('../shared/investiture.cjs');
const {inside,measured}=require('../4/aura-of-life.cjs');
const freedom=require('../4/freedom-of-movement.cjs');
const rule=investiture({id:'investiture-of-ice',title:'Freezing cone',shape:'cone',ability:'con',
  damage:{type:'cold',count:4,sides:6},
  apply(s,e,hits){
    const failed=hits.filter(h=>!h.save.passes).map(h=>h.id);
    if(!failed.length)return;
    e.slowed=[...new Set([...(e.slowed??[]),...failed])];
    e.slowTurn=s.turnNo;
  }});
function resist(s,k){return rule.active(s,k)?['fire']:[]}
function immune(s,k){return rule.active(s,k)?['cold']:[]}
function ignores(s,k,terrain){return ['ice','snow'].includes(terrain)&&!!rule.active(s,k)}
function difficult(s,scene,actor,subject,point,ground){
  if(!ground||actor===subject||!rule.active(s,actor)||ignores(s,subject,'ice')||freedom.active(s,subject))return false;
  return inside(scene,measured(s,scene,actor).position,point,10);
}
function speed(s,k,base){
  check(Number.isSafeInteger(base)&&base>=0);
  const slow=s.effects.some(e=>e.spell===rule.id&&e.slowed?.includes(k)&&rule.active(s,e.caster)===e);
  return slow&&!freedom.active(s,k)?Math.floor(base/2):base;
}
// Run on the host's staged turn-start snapshot, including during suppression.
function turnStart(s,actor,turn){
  check(Number.isSafeInteger(turn)&&s.turnNo===turn&&s.turn.active===actor);
  for(const e of s.effects)if(e.spell===rule.id&&e.caster===actor&&e.slowTurn<turn){
    delete e.slowed;delete e.slowTurn;
  }
}
module.exports=Object.freeze({...rule,resist,immune,ignores,difficult,speed,turnStart});
