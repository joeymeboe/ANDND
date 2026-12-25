'use strict';
// XGE 163. The private hit-point threshold never appears in a quote.
// The first Constitution save is on a cast attempt or at turn end.
const {action}=require('../5/destructive-wave.cjs');
const {World,check,creature,Conditions}=require('../../dm-spell-instant.cjs');
const id='power-word-pain',level=7,target={kind:'creature',range:60,sight:true};
function measure(s,q,scene){
  const {positions}=World.bind(scene,q.actor,target,q.targets);
  const k=q.targets[0],u=creature(s,k,'con');
  check(!Conditions.active(s,k,id));
  return {positions,hp:u.hp,con:u.saves.con,immune:Conditions.immunities(s,k).has('charmed')};
}
function apply(s,c,result){
  const k=c.targets[0],{hp,immune}=result.detail;
  const affected=hp<=100&&!immune;
  if(affected)s.effects.push({spell:id,caster:c.actor,target:k,instance:c.instance,rank:level,
    concentration:false,start:s.clock,until:null,ability:'con',dc:result.dc});
  return [{id:k,affected}];
}
function speed(s,k,feet){
  check(Number.isSafeInteger(feet)&&feet>=0);
  return Conditions.active(s,k,id)?Math.min(10,feet):feet;
}
function active(s,k){
  const rows=s.effects.filter(r=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r));
  check(rows.length<=1);return rows[0]??null;
}
// A successful casting save lets that one spell through. It does not
// replace the end-of-turn save which can remove the ongoing pain.
function attempt(s,k,scene,draw){
  const r=active(s,k);
  check(r&&Number.isSafeInteger(r.dc));
  return require('../5/circle-of-power.cjs').save(s,scene,k,
    {key:'con',dc:r.dc,magical:true,half:false,cover:0,causes:[]},draw).save;
}
module.exports=Object.freeze({...action({id,level,components:'V',range:['point','feet',60],
  target,measure,apply}),speed,active,attempt});
