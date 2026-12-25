// XGE p. 168. Retain one settlement obligation even when concentration
// ends outside the attack or turn controller. Never refresh spent temp HP.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const id='tensers-transformation',level=6;
function inspect(s,q,a){
  const t=subject(s,q.actor);
  check(!s.transformationCosts?.[q.actor]&&Number.isSafeInteger(t.temp??0)&&(t.temp??0)>=0&&
    Number.isSafeInteger(t.saves?.con)&&Number.isSafeInteger(t.exhaustion??0)&&
    (t.exhaustion??0)>=0&&(t.exhaustion??0)<6);
  const temp=t.temp?a.temp:'take';
  check(['take','keep'].includes(temp));
  return {temp};
}
function apply(s,row,{temp}){
  const t=subject(s,row.target);
  if(temp==='take'){
    t.temp=50;t.tempSource={spell:id,caster:row.caster,instance:row.instance};
  }
  (s.transformationCosts??={})[row.target]=row.instance;
  s.effects.push(row);
  return {id:row.target,temp};
}
function traits(s,k){
  return H.live(s,id,k)?{canCast:false,armor:true,shields:true,weaponProficiency:['simple','martial'],
    advantage:['simple','martial'],saveProficiency:['str','con'],attacksUnlessExtra:2}:null;
}
function extra(s,e,draw){
  check(traits(s,e.actor)&&e.weaponAttack===true&&e.hit===true&&typeof e.critical==='boolean');
  return {type:'force',...dice(draw,12,2,0,e.critical)};
}
// Host calls this once, immediately after the ending event and before any
// new action. Suppression itself is never an ending event.
function end(s,e,draw){
  H.reviewed(s,e);
  check(e.kind==='end'&&e.actor===e.caster&&Number.isSafeInteger(e.instance)&&
    s.transformationCosts?.[e.actor]===e.instance&&!s.effects.some(r=>r.spell===id&&
      r.instance===e.instance&&r.caster===e.actor&&inTime(s,r)));
  const out=structuredClone(s),u=subject(out,e.actor),source=u.tempSource;
  if(source?.spell===id&&source.caster===e.actor&&source.instance===e.instance){
    u.temp=0;delete u.tempSource;
  }
  const rolls=[],result=save(out,e.actor,'con',15,0,H.die(draw,rolls));
  if(!result.passes){
    u.exhaustion=(u.exhaustion??0)+1;
    if(u.exhaustion>=6){u.dead=true;u.hp=0}
  }
  delete out.transformationCosts[e.actor];
  out.lastTransformation={actor:e.actor,instance:e.instance,save:result,rolls};out.revision++;
  return out;
}
module.exports=Object.freeze({id,level,range:['point','self',null],casting:[1,'action'],seconds:600,focus:true,
  material:{id:'bull-hair'},inspect,apply,traits,extra,end});
