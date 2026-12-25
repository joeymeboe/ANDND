'use strict';
// PHB 221. A temporary mask points at an existing source. Removing it
// cannot recreate an expired condition or overwrite a later disposition.
const {agent,Conditions,World,unit,check,integer,save}=require('../../dm-spell-agents.cjs');
const {choice,subject}=require('../../spell-rulings/host.cjs');
const {stage,remove}=require('../../spell-rulings/influence.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='calm-emotions',level=2;
function measure(s,q,scene,a){
  const area={kind:'creature',shape:'sphere',size:20};
  const {result}=World.bind(scene,q.actor,{kind:'point',range:60,sight:false,area},q.targets,a.origin);
  const people=[];
  for(const k of result.ids){
    if(s.units[k].dead)continue;
    const u=unit(s,scene,a.place,k);
    check(Conditions.knownType(u.type));
    if(u.type!=='humanoid')continue;
    const o=choice(a.recipients,k);
    check(o.reviewed===true&&typeof o.voluntaryFailure==='boolean'&&
      (o.voluntaryFailure||integer(u.saves?.cha))&&
      !s.effects.some(r=>r.spell===id&&r.target===k&&r.caster!==q.actor&&Conditions.inTime(s,r)));
    if(o.mode==='suppress'){
      const c=Conditions.list(s,k).find(t=>t.id===o.condition);
      check(c&&typeof c.id==='string'&&Conditions.unique(s,k,c.id)&&['frightened','charmed'].includes(c.kind));
      people.push({k,voluntary:o.voluntaryFailure,mask:{id:c.id,kind:c.kind,
        caster:c.caster??null,instance:c.instance??null}});
    }else{
      check(o.mode==='indifferent'&&Array.isArray(o.toward)&&o.toward.length&&
        new Set(o.toward).size===o.toward.length&&o.toward.every(v=>v!==k&&!subject(s,v).dead&&
          s.units[v].kind!=='object'&&u.hostileTo?.includes(v)));
      people.push({k,voluntary:o.voluntaryFailure,toward:o.toward});
    }
  }
  check(Object.keys(a.recipients).length===people.length);
  return people;
}
function apply(s,scene,r,people,die){
  return people.map(({k,voluntary,...mode})=>{
    const test=voluntary?{passes:false,voluntary:true}:save(s,scene,k,'cha',r.dc,0,die);
    if(!test.passes)s.effects.push({...r,target:k,...mode});
    return {id:k,save:test};
  });
}
function active(s,k,r){
  return r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r)&&!s.units[k].dead;
}
function suppressed(s,k,c){
  return s.effects.some(r=>active(s,k,r)&&r.mask&&r.mask.id===c.id&&r.mask.kind===c.kind&&
    r.mask.instance===(c.instance??null)&&r.mask.caster===(c.caster??null));
}
function indifferent(s,k,toward){
  return s.effects.some(r=>active(s,k,r)&&r.toward?.includes(toward));
}
function harm(s,e){
  const {out,row}=stage(s,id,e);
  check(!s.focusSave&&row.toward&&e.kind==='harm'&&(e.attacked===true||e.harmedBySpell===true||
    e.witnessed===true&&e.harmed===true&&e.friend!==e.actor&&subject(s,e.actor).friends?.includes(e.friend)));
  remove(out,row);
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...agent({id,level,range:60,measure,apply}),suppressed,indifferent,harm});
