'use strict';
// SCC p. 37. The spell grants temporary proficiency in one untrained
// skill. It does not rewrite the profile or double an existing proficiency.
const {skills}=require('../../../game/dm-rules.js');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {timed}=require('./darkvision.cjs');
const id='borrowed-knowledge';
function profile(s,k){
  const p=subject(s,k).profile;
  check(Array.isArray(p?.trained)&&Number.isSafeInteger(p.proficiency)&&p.proficiency>0&&
    [p.expertise,p.doubledSkills].every(list=>list===undefined||Array.isArray(list))&&
    (p.jack===undefined||typeof p.jack==='boolean'));
  return p;
}
const trained=(p,skill)=>p.trained.includes(skill)||p.expertise?.includes(skill)===true||
  p.doubledSkills?.includes(skill)===true;
const borrowed=(s,k,skill)=>s.effects.some(r=>r.spell===id&&r.target===k&&r.caster===k&&
  r.skill===skill&&!r.suppressed&&inTime(s,r));
function proficient(s,k,skill){
  return Object.hasOwn(skills,skill)&&(trained(profile(s,k),skill)||borrowed(s,k,skill));
}
function choices(s,k){
  return Object.keys(skills).filter(skill=>!proficient(s,k,skill)).sort();
}
function select(s,k,skill){
  check(choices(s,k).includes(skill));
  return {skill};
}
// As with Skill Empowerment, add this once to the current profile's
// skill modifier. Replace any Jack of All Trades half bonus already in it.
function bonus(s,k,skill){
  if(!Object.hasOwn(skills,skill)||!borrowed(s,k,skill))return 0;
  const p=profile(s,k);
  if(trained(p,skill))return 0;
  return p.proficiency-(p.jack?Math.floor(p.proficiency/2):0);
}
// The paid cast ends the previous grant even if the new spell is countered.
function recast(s,k){
  s.effects=s.effects.filter(r=>r.spell!==id||r.caster!==k);
}
module.exports=Object.freeze({...timed({id,material:{id:'book',minCopper:2500},select}),
  choices,proficient,bonus,recast});
