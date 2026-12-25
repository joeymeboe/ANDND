// PHB p. 277. One action or one bonus action on the affected creature's
// turn. A delayed cast owns its own continuation after Slow itself ends.
'use strict';
const {subject,check,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='slow',level=3;
function inspect(s,k){check(Number.isSafeInteger(s.turnNo));return {}}
function apply(s,r,facts,draw){
  const result=save(s,r.target,'wis',r.dc,0,draw);
  if(!result.passes)s.effects.push(r);
  return {id:r.target,save:result};
}
function constraints(s,k){
  const r=H.live(s,id,k);
  if(!r)return null;
  const used=r.spent===s.turnNo;
  return {ac:-2,dex:-2,speedFactor:0.5,reactions:false,actionOrBonus:!used,maxAttacks:used?0:1};
}
function verify(s,e,r){
  check(e.actor===s.turn.active&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo&&
    (r.closed??-1)<e.turn&&(r.spent??-1)<e.turn);
}
// The host supplies a pinned action reference before committing the effect.
// Slot and material payment stay with the action's existing resolver.
function spend(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  verify(s,e,row);
  check(e.kind==='use'&&valid(e.option)&&['action','bonus'].includes(e.use)&&[0,1].includes(e.attacks)&&
    Conditions.traits(s,e.actor).canAct&&!s.slowCasting?.[e.actor]);
  const cast=e.cast;
  if(cast)check(valid(cast.id)&&cast.kind===e.use&&cast.actor===e.actor&&Number.isSafeInteger(cast.rank)&&
    cast.rank>=0&&cast.rank<=7&&cast.authorized===true);
  if(e.use==='bonus'&&!cast){check(s.turn.bonus);out.turn.bonus=false}
  else out.turn=Timing.use(s.turn,e.actor,e.use,cast?.rank??0);
  row.spent=e.turn;
  const rolls=[];
  const delayed=!!(cast&&e.use==='action'&&H.die(draw,rolls)(20)>=11);
  if(delayed){
    check(Number.isSafeInteger(e.nextTurn)&&e.nextTurn>e.turn);
    (out.slowCasting??={})[e.actor]={option:e.option,instance:e.instance,nextTurn:e.nextTurn,
      spell:cast.id,rank:cast.rank};
  }
  out.lastSlow={option:e.option,actor:e.actor,delayed,rolls};
  return out;
}
function resume(s,e){
  H.reviewed(s,e);
  const held=s.slowCasting?.[e.actor];
  check(held&&e.kind==='complete'&&held.instance===e.instance&&held.option===e.option&&
    s.turn.active===e.actor&&s.turnNo===held.nextTurn&&typeof e.permitted==='boolean');
  const out=structuredClone(s),r=H.live(out,id,e.actor);
  const ok=e.permitted&&Conditions.traits(s,e.actor).canAct&&s.turn.actions>0&&
    (!r||r.spent!==s.turnNo)&&(!s.turn.bonusCast||!held.rank);
  if(ok){
    out.turn=Timing.use(out.turn,e.actor,'action',held.rank);
    if(r)r.spent=s.turnNo;
  }
  delete out.slowCasting[e.actor];out.revision++;
  out.lastSlow={actor:e.actor,option:e.option,released:ok,wasted:!ok};
  return out;
}
function endTurn(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='end-turn'&&s.turn.active===e.actor&&e.turn===s.turnNo&&
    e.turn>(row.closed??-1)&&!subject(s,e.actor).dead);
  row.closed=e.turn;H.repeat(out,row,'wis',draw);
  return out;
}
module.exports=Object.freeze({id,level,range:['point','feet',120],components:'VSM',material:'molasses',
  wis:true,duration:()=>({focus:true,seconds:60}),inspect,apply,constraints,spend,resume,endTurn});
