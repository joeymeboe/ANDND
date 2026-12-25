// Acquisitions Incorporated p. 75. The ordinary action controller remains
// authoritative for carrying out a service, even after a failed save.
'use strict';
const H=require('../../spell-rulings/influence.cjs');
const {choice,subject,check,valid}=require('../../spell-rulings/host.cjs');
const {understands}=require('../../spell-rulings/knowledge.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const id='fast-friends',level=3,feet=30;
const selection=(s,q)=>({spec:{kind:'creature',range:feet,max:q.rank-2,sight:false}});
function heard(s,target,caster,language){
  check(subject(s,caster).languages.includes(language)&&understands(s,target,language,caster));
}
function eligible(s,k,a){
  const o=choice(a.observers,k);
  check(subject(s,k).type==='humanoid'&&o.seesCaster===true&&o.hears===true);
  heard(s,k,a.actor,a.language);return true;
}
function enter(s,r){
  (s.friendWitnesses??=[]).push({observer:r.target,caster:r.caster,instance:r.instance});
}
// Do not infer knowledge for a target that resisted. Temporary suppression
// is not the end of the spell and cannot create a false recollection.
function remembered(s,observer){
  subject(s,observer);
  return (s.friendWitnesses??[]).filter(o=>o.observer===observer&&
    !s.effects.some(r=>r.spell===id&&r.target===observer&&r.instance===o.instance&&
      r.caster===o.caster&&inTime(s,r))).map(o=>({caster:o.caster,instance:o.instance}));
}
function service(s,target){return H.live(s,id,target)?.service??null}
// e.task is the host's reviewed instruction key. Never evaluate text from
// a player as a ruling on harm, conflict, understanding or combat status.
function instruct(s,e,draw){
  const {out,row}=H.stage(s,id,e,e.target);
  check(valid(e.task));
  if(e.kind==='complete'||e.kind==='cancel'){
    check(row.service===e.task&&e.actor===(e.kind==='complete'?row.target:row.caster));
    delete row.service;return out;
  }
  check(e.kind==='ask'&&e.actor===row.caster&&e.hears===true&&!row.service&&
    Number.isSafeInteger(e.serial)&&e.serial>(row.request??0)&&
    [e.harm,e.conflict,e.certainDeath,e.fighting,e.attempt].every(x=>typeof x==='boolean'));
  heard(s,e.target,e.actor,e.language);
  row.request=e.serial;
  if(e.certainDeath){
    check(!e.attempt);Focus.release(out,row.caster);return out;
  }
  if(e.attempt){
    check(e.harm||e.conflict);
    if(H.repeat(out,row,'wis',draw,e.fighting))return out;
  }
  row.service=e.task;
  return out;
}
module.exports=Object.freeze({id,level,feet,seconds:3600,ability:'wis',condition:'charmed',
  components:'V',selection,eligible,enter,remembered,service,instruct});
