'use strict';
// PHB 2014 p. 274. Reviewed appearance references include clothes and gear,
// but never modify a subject's actual inventory, anatomy or abilities.
const {timed,action}=require('./mislead.cjs');
const {named,creature,Conditions,check,save,series}=require('../../dm-spell-instant.cjs');
const {sync,stamp}=require('../../spell-rulings/host.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const id='seeming';
function measure(s,q){
  const {looks}=named(s,q);
  check(Array.isArray(looks)&&looks.length===q.targets.length);
  return q.targets.map((target,i)=>{
    const u=creature(s,target),look=looks[i];
    check(typeof u.willing==='boolean'&&look?.target===target&&stamp(look.ref)&&
      stamp(u.limbPlan)&&look.limbPlan===u.limbPlan&&Number.isFinite(look.deltaInches)&&
      Math.abs(look.deltaInches)<=12&&u.place===s.units[q.actor].place);
    const attempt=!u.willing&&look.resist;
    if(!u.willing)check(typeof look.resist==='boolean');
    if(attempt)creature(s,target,'cha');
    return {target,ref:look.ref,limbPlan:u.limbPlan,deltaInches:look.deltaInches,willing:u.willing,
      attempt:!!attempt,mod:attempt?u.saves.cha:null};
  });
}
function apply(s,link,looks,{dc},draw){
  s.last.events=looks.map(({target,ref,deltaInches,attempt})=>{
    const roll=attempt?save(s,target,'cha',dc,draw):null;
    if(!roll?.passes)s.effects.push({...link,target,dc,ref,deltaInches,aware:[]});
    return {target,save:roll,disguised:!roll?.passes};
  });
}
const rule=timed({id,components:'VS',duration:['hour',8],seconds:28800,focus:false,decision:true,
  target:{kind:'creature',range:30,sight:true,max:1000000},range:['feet',30],measure,apply});
function current(s,target){
  return s.effects.findLast(e=>e.spell===id&&e.target===target&&!e.suppressed&&Conditions.inTime(s,e));
}
// A successful check informs only this observer that a disguise exists.
// The host still decides which observations may be published.
function inspect(s,e,scene,draw){
  const out=action(s,e),link=current(out,e.target),a=s.units[e.actor],u=s.units[e.target];
  check(link?.instance===e.instance&&a.place===u.place&&Number.isSafeInteger(a.investigation)&&
    scene.known(e.actor,e.target)&&scene.ray(a.position,u.position,e.target)?.visible===true);
  const rolls=[],checkResult=abilityCheck(out,e.actor,{mod:a.investigation,dc:link.dc},series(rolls,draw));
  if(checkResult.passes&&!link.aware.includes(e.actor))link.aware.push(e.actor);
  out.lastInspection={actor:e.actor,target:e.target,rolls,check:checkResult};return out;
}
// A verified tactile discrepancy is distinct from examining by sight.
function contact(s,e){
  sync(s,e);
  const link=current(s,e.target);
  check(link?.instance===e.instance&&e.witnessed===true&&e.mismatch===true);
  if(!link.aware.includes(e.actor))link.aware.push(e.actor);
}
function dismiss(s,e){
  const out=action(s,e);
  check(rule.active(out,e.actor,e.instance));
  out.effects=out.effects.filter(x=>x.spell!==id||x.caster!==e.actor||x.instance!==e.instance);
  return out;
}
module.exports=Object.freeze({...rule,current,inspect,contact,dismiss});
