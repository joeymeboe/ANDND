// PHB 2014 p. 258. Only a reviewed, reasonable course can be followed.
// The host owns all eligibility, save DCs, triggers and damage provenance.
'use strict';
const {check,choice,subject,sync,begin}=require('../../spell-rulings/host.cjs');
const {text,understands}=require('../../spell-rulings/knowledge.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const id='mass-suggestion',level=6;
function inspect(s,e,room){
  const out=begin(s,e,id,level,12);
  check(room.actor===e.actor&&room.stamp===e.stamp&&Number.isSafeInteger(room.dc));
  const course=choice(room.courses,e.option);
  check(course.reviewed===true&&[1,2].includes(course.sentences.length)&&
    typeof course.harmful==='boolean'&&typeof course.reasonable==='boolean');
  course.sentences.forEach(text);
  check(subject(s,e.actor).languages.includes(course.language));
  for(const target of e.targets){
    const t=subject(s,target),p=choice(room.observers,target);
    check(p.seen===true&&p.hears===true&&p.clear===true&&p.feet>=0&&p.feet<=60&&
      !t.dead&&understands(s,target,course.language,e.actor)&&Array.isArray(t.conditionImmunities));
    if(!t.conditionImmunities.includes('charmed'))check(Number.isSafeInteger(t.saves?.wis));
  }
  return {out,course};
}
function apply(s,e,room,draw){
  const {out,course}=inspect(s,e,room);
  if(course.harmful||!course.reasonable)return out;
  for(const target of e.targets){
    if(s.units[target].conditionImmunities.includes('charmed')||save(s,target,'wis',room.dc,0,draw).passes)continue;
    out.effects.push({spell:id,instance:e.instance,rank:e.rank,caster:e.actor,target,course:e.option,
      trigger:course.trigger??null,started:s.clock,until:s.clock+(e.rank===6?86400:864000)});
  }
  return out;
}
function active(s,target){
  subject(s,target);
  return s.effects.filter(x=>x.spell===id&&x.target===target&&!x.trigger&&!x.suppressed&&inTime(s,x)&&(x.started===undefined||x.started<=s.clock))
    .map(x=>x.course);
}
function update(s,e,party){
  sync(s,e);
  check(['damage','trigger','done','expire'].includes(e.kind));
  const next=structuredClone(s);next.revision++;
  next.effects=next.effects.filter(x=>{
    if(x.spell!==id)return true;
    if(s.clock>=x.until)return false;
    if(!inTime(s,x)||x.started>s.clock||x.target!==e.actor)return true;
    if(e.kind==='damage'&&e.amount>0&&(x.caster===e.source||party(x.caster,e.source)))return false;
    if(x.instance!==e.instance||x.suppressed)return true;
    if(e.kind==='trigger'&&x.trigger&&e.trigger===x.trigger)x.trigger=null;
    return e.kind!=='done'||!!x.trigger;
  });
  return next;
}
module.exports={id,level,inspect,apply,active,update};
