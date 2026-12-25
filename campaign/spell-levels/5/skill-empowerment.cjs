'use strict';
// XGE p. 165. The host's current trained list and all existing doubling
// sources decide eligibility. The choice contains no modifier or grant.
const {touch}=require('../shared/touch.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const id='skill-empowerment';
const skills=['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History','Insight',
  'Intimidation','Investigation','Medicine','Nature','Perception','Performance','Persuasion',
  'Religion','Sleight of Hand','Stealth','Survival'];
function activeSkill(s,target){
  return s.effects.findLast(e=>e.spell===id&&e.target===target&&!e.suppressed&&inTime(s,e))?.skill;
}
function eligible(s,target,skill){
  const profile=s.units[target]?.profile;
  return skills.includes(skill)&&Array.isArray(profile?.trained)&&profile.trained.includes(skill)&&
    Array.isArray(profile.expertise)&&!profile.expertise.includes(skill)&&
    !profile.doubledSkills?.includes(skill)&&Number.isSafeInteger(profile.proficiency)&&profile.proficiency>0;
}
function choices(s,target){
  const current=activeSkill(s,target);
  return skills.filter(skill=>current!==skill&&eligible(s,target,skill));
}
function select(s,target,skill){
  if(!choices(s,target).includes(skill))throw Error('Unavailable skill.');
  return {skill};
}
// Add once to the host's already proficient modifier, never a save or tool.
// Re-read the live profile for a changed proficiency or later Expertise.
function bonus(s,target,skill){
  return activeSkill(s,target)===skill&&eligible(s,target,skill)?s.units[target].profile.proficiency:0;
}
module.exports=Object.freeze({...touch({id,level:5,select}),choices,bonus});
