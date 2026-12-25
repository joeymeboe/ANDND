'use strict';
// PHB 279, single subject. Private course IDs, not speech, survive in
// the effect. The ordinary host determines actions and any damage source.
const {privateAction}=require('./enthrall.cjs');
const {World,unit,valid,check,integer,Conditions,save}=require('../../dm-spell-agents.cjs');
const {subject}=require('../../spell-rulings/host.cjs');
const {understands,localSenses,text}=require('../../spell-rulings/knowledge.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='suggestion';
function measure(s,q,scene,a){
  const o=a.course,k=a.target;
  check(q.targets.length===1&&q.targets[0]===k&&a.hears===true&&!localSenses(s,q.actor).blinded&&
    o?.reviewed===true&&valid(o.id)&&Array.isArray(o.sentences)&&[1,2].includes(o.sentences.length)&&
    typeof o.harmful==='boolean'&&typeof o.reasonable==='boolean'&&(o.trigger===null||valid(o.trigger)));
  o.sentences.forEach(text);
  World.bind(scene,q.actor,{kind:'creature',range:30,sight:true},q.targets);
  const u=unit(s,scene,a.place,k),immune=Conditions.immunities(s,k).has('charmed');
  check((immune||integer(u.saves?.wis))&&Conditions.traits(s,q.actor).canSpeak&&
    !localSenses(s,k).deafened&&s.units[q.actor].languages?.includes(o.language)&&understands(s,k,o.language,q.actor)&&
    !s.effects.some(r=>r.spell===id&&r.target===k&&r.caster!==q.actor&&Conditions.inTime(s,r)));
  return {target:k,course:o.id,trigger:o.trigger,eligible:o.reasonable&&!o.harmful,immune};
}
function apply(s,scene,r,d,die){
  if(!d.eligible||d.immune)return [{id:d.target,immune:d.immune,eligible:d.eligible}];
  const test=save(s,scene,d.target,'wis',r.dc,0,die);
  if(!test.passes)s.effects.push({...r,target:d.target,course:d.course,trigger:d.trigger});
  return [{id:d.target,save:test}];
}
function active(s,k){
  const r=s.effects.find(t=>t.spell===id&&t.target===k&&!t.trigger&&!t.suppressed&&Conditions.inTime(s,t));
  return r&&!s.units[k].dead&&!Conditions.immunities(s,k).has('charmed')?r.course:null;
}
function update(s,e){
  reviewed(s,e);
  const out=structuredClone(s),r=out.effects.find(t=>t.spell===id&&t.target===e.actor&&
    t.caster===e.caster&&t.instance===e.instance&&Conditions.inTime(s,t));
  check(!s.focusSave&&r&&r.course===e.course);
  if(e.kind==='trigger'){
    check(!r.suppressed&&!s.units[e.actor].dead&&r.trigger&&r.trigger===e.trigger);
    r.trigger=null;
  }else{
    if(e.kind==='damage'){
      subject(s,e.source);
      check(integer(e.amount)&&e.amount>0&&(e.source===r.caster||e.companion===true));
    }else check(e.kind==='done'&&active(s,e.actor)===e.course||e.kind==='death'&&s.units[e.actor].dead);
    out.effects.splice(out.effects.indexOf(r),1);
  }
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...privateAction({id,range:['point','feet',30],components:'VM',
  material:'suggestion-material',focus:true,duration:['timed','hour',8],measure,apply}),active,update});
