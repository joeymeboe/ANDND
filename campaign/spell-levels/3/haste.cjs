// PHB p. 250. A separate limited action never refreshes an ordinary action.
'use strict';
const {subject,check,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const id='haste',level=3;
function inspect(s,k){
  check(subject(s,k).willing===true&&Number.isSafeInteger(s.turnNo));
  return {};
}
function apply(s,r){
  s.effects.push(r);
  return {id:r.target};
}
// Integrate at the outcome boundary for elapsed time, lost concentration,
// dispel and replacement. Suppression alone does not end Haste.
function reconcile(before,after){
  const out=structuredClone(after);
  for(const r of before.effects){
    if(r.spell!==id||!Conditions.inTime(before,r))continue;
    if(after.effects.some(t=>t.spell===id&&t.target===r.target&&t.caster===r.caster&&
      t.instance===r.instance&&Conditions.inTime(after,t)))continue;
    check(Number.isSafeInteger(after.turnNo));
    (out.hasteRecovery??={})[r.target]={instance:r.instance,since:after.turnNo};
  }
  return out;
}
function endTurn(s,e){
  H.reviewed(s,e);
  const r=s.hasteRecovery?.[e.actor];
  check(e.kind==='end-turn'&&r?.instance===e.instance&&e.turn===s.turnNo&&
    s.turn.active===e.actor&&e.turn>r.since);
  const next=structuredClone(s);next.revision++;delete next.hasteRecovery[e.actor];
  return next;
}
function constraints(s,k){
  const r=H.live(s,id,k),rest=!!s.hasteRecovery?.[k];
  if(!r&&!rest)return null;
  return {speedFactor:rest?0:2,ac:r?2:0,dexAdvantage:!!r,recovery:rest,
    extra:!!r&&!rest&&s.turn.active===k&&r.spent!==s.turnNo&&Conditions.traits(s,k).canAct};
}
// The host binds one legal attack, object, hide or disengage operation to
// option in the same transaction. Only Dash directly changes movement here.
function spend(s,e){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='extra'&&valid(e.option)&&e.turn===s.turnNo&&constraints(s,e.actor).extra&&
    ['attack','dash','disengage','hide','object'].includes(e.use)&&
    (e.use!=='attack'||e.weapon===true&&e.count===1));
  if(e.use==='dash'){
    const t=subject(out,e.actor);
    check(Conditions.traits(s,e.actor).canMove&&Number.isSafeInteger(t.remaining)&&t.remaining>=0&&
      Number.isSafeInteger(t.speedFeet)&&t.speedFeet>0&&e.effectiveSpeed===2*t.speedFeet);
    t.remaining+=e.effectiveSpeed;
  }
  row.spent=e.turn;
  out.lastHaste={turn:e.turn,actor:e.actor,option:e.option,use:e.use};
  return out;
}
module.exports=Object.freeze({id,level,range:['point','feet',30],components:'VSM',material:'licorice',
  duration:()=>({focus:true,seconds:60}),inspect,apply,reconcile,endTurn,constraints,spend});
