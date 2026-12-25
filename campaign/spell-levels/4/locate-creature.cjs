'use strict';
// PHB p. 256. Only the host owns the subject, candidate set, form and
// measured water crossings. Output never includes a range or identity.
const {personal}=require('../../dm-spell-personal.cjs');
const {check,Conditions}=require('../../dm-spell-instant.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const id='locate-creature',level=4;
const bearing=x=>['north','northeast','east','southeast','south','southwest','west','northwest',
  'above','below','here'].includes(x);
function measure(s,actor,scene,proof){
  check(['specific','kind'].includes(proof.kind)&&stamp(proof.ref)&&proof.familiar===true&&
    Number.isFinite(proof.seenFeet)&&proof.seenFeet>=0&&proof.seenFeet<=30);
  return {query:proof.kind,ref:proof.ref};
}
function apply(s,row,m){
  row.seek=m;
}
function direction(s,e){
  const row=s.effects.find(t=>t.spell===id&&t.instance===e.instance&&t.caster===e.actor&&
    t.concentration&&!t.suppressed&&Conditions.inTime(s,t));
  check(row&&e.revision===s.revision&&e.stamp===s.sceneStamp&&stamp(e.stamp)&&
    e.observer===e.actor&&e.ref===row.seek.ref&&e.reviewed===true&&e.complete===true&&
    Array.isArray(e.candidates));
  const targets=e.candidates;
  if(row.seek.query==='specific')check(targets.length<=1);
  for(const t of targets)check(t.matches===true&&Number.isFinite(t.feet)&&t.feet>=0&&
    typeof t.changedForm==='boolean'&&Number.isFinite(t.runningWaterFeet)&&t.runningWaterFeet>=0&&
    typeof t.blocked==='boolean'&&typeof t.moving==='boolean');
  const min=Math.min(...targets.map(t=>t.feet));
  if(min>1000)return null;
  const nearest=targets.filter(t=>t.feet===min);
  const chosen=nearest.length===1?nearest[0]:nearest.find(t=>t.tieSelected===true);
  check(chosen&&(nearest.length===1||nearest.filter(t=>t.tieSelected===true).length===1));
  if(chosen.blocked||chosen.changedForm||chosen.runningWaterFeet>=10)return null;
  check(bearing(chosen.bearing)&&(!chosen.moving||bearing(chosen.heading)&&chosen.heading!=='here'));
  return {direction:chosen.bearing,...chosen.moving?{movement:chosen.heading}:{}};
}
module.exports=Object.freeze({...personal({id,level,kind:'action',components:'VSM',seconds:3600,time:'hour',
  material:'bloodhound-fur',measure,apply}),direction});
