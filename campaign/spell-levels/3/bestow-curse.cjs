// PHB p. 218. The four printed choices are host offers. Other curses
// require their own approved ruling and cannot be improvised by clients.
'use strict';
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const id='bestow-curse',level=3;
function duration(rank){
  check(Number.isSafeInteger(rank)&&rank>=3&&rank<=7);
  return {focus:rank<5,seconds:rank===3?60:rank===4?600:rank===7?86400:28800};
}
function inspect(s,k,a){
  if(a.curse==='custom')return require('../../spell-rulings/approved-terms.cjs').curse(s,a,k);
  check(a.ruling===undefined&&['ability','attacks','lost-turn','damage'].includes(a.curse)&&
    (a.curse==='ability'?['str','dex','con','int','wis','cha'].includes(a.ability):a.ability===undefined));
  return a.ability?{curse:a.curse,ability:a.ability}:{curse:a.curse};
}
function apply(s,r,choice,draw){
  const result=save(s,r.target,'wis',r.dc,0,draw),event={id:r.target,save:result};
  if(result.passes||Conditions.immunities(s,r.target).has('curse'))return event;
  const conditionId=id+'-'+r.instance+'-'+r.target;
  s.effects.push({...r,...choice,condition:'curse',conditionId});
  check(Conditions.unique(s,r.target,conditionId));
  return {...event,conditionId};
}
function start(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='start-turn'&&row.curse==='lost-turn'&&s.turn.active===e.actor&&
    e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&e.turn>(row.lastTurn??-1)&&
    !subject(s,e.actor).dead);
  row.lastTurn=e.turn;
  const rolls=[],result=save(out,e.actor,'wis',row.dc,0,H.die(draw,rolls));
  if(!result.passes)out.turn.actions=Math.max(0,out.turn.actions-1);
  out.lastCurse={turn:e.turn,actor:e.actor,rolls,save:result};
  return out;
}
// A reviewed, landed damage event before settlement. Add one part to the
// original packet so temp HP, defeat and concentration apply exactly once.
function hit(s,e,draw){
  const {out,row}=H.stage(s,id,e,e.target);
  check(row.curse==='damage'&&e.kind==='damage'&&e.actor===row.caster&&e.landed===true&&
    Number.isSafeInteger(e.serial)&&e.serial>(row.hitSerial??0)&&
    (e.attack===true||valid(e.spell))&&typeof e.crit==='boolean'&&(!e.crit||e.attack===true)&&
    Array.isArray(e.parts)&&e.parts.length&&e.parts.every(p=>valid(p.type)&&Number.isSafeInteger(p.sum)&&p.sum>=0));
  row.hitSerial=e.serial;
  const rolls=[],roll=H.die(draw,rolls),event={id:e.target};
  const parts=[...structuredClone(e.parts),{type:'necrotic',...dice(roll,8,1,0,e.crit)}];
  damage(out,event,parts,{crit:e.crit},roll);
  out.lastCurse={serial:e.serial,actor:e.actor,rolls,event};
  return out;
}
module.exports=Object.freeze({id,level,range:['point','touch',null],components:'VS',wis:true,
  duration,inspect,apply,start,hit});
