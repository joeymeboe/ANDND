'use strict';
const {fields,integer,check}=require('../rules-expansion/record.cjs');
const R=require('../spell-engine/rolls.cjs'),E=require('./effects.cjs');
const {key}=require('../spell-world/geometry.cjs');
const {same,point}=require('./n147-footprint.cjs');
const skills=['Deception','Intimidation','Performance','Persuasion'];
function verify(sheet,k){
  const p=sheet?.profile;
  check(sheet?.actor===k&&sheet.order==='faceless'&&p.features.includes('exp-psionic-allure')&&
    p.orderBenefits.charismaCheckAbility==='int'&&p.training.skills.includes('Deception')&&
    p.training.skills.includes('Performance')&&sheet.learning.origins.some(x=>x.via==='bonus'));
  return p;
}
function resolve(s,o,sheet,draw){
  fields(o,['actor','revision','event','verified','kind','ability','ordinary','allowed','dc','dice'],['skill']);
  const k=o.actor,p=verify(sheet,k),u=s.units[k];
  check(o.kind==='allure'&&o.ordinary===true&&o.allowed===true&&o.ability==='cha'&&u.hp&&!u.dead&&
    !u.incapacitated&&integer(o.dc,1,100)&&(!s.active||s.active===k)&&!s.pending);
  const trained=p.training.skills.includes(o.skill);
  const mod=p.mods.int+(trained?p.proficiency:0);
  if(o.skill!==undefined)check(skills.includes(o.skill)&&mod===p.skillBonuses[o.skill]);
  const roll=R.resolve({kind:'check',dc:o.dc,mod,...E.modifiers(s,'check',k,o.skill)},draw);
  return {ability:'int',skill:o.skill??null,roll};
}
// Review-only geometry and source crosswalk. An inspected footprint is
// neither a transformation nor an action grant, even if every cell fits.
function inspect(s,k,sheet,placement,proposal){
  const p=verify(sheet,k),forms=p.orderBenefits.forms;
  if(proposal!==undefined){
    fields(proposal,['form','place','revision','cells']);
    const u=s.units[k],a=proposal.cells;
    check(u.place===proposal.place&&proposal.revision===s.revision&&forms.some(f=>f.id===proposal.form)&&
      p.features.includes('exp-psychic-glamour')&&Array.isArray(a)&&a.length&&a.length<=64&&
      a.every(point)&&new Set(a.map(key)).size===a.length&&a.some(c=>same(c,u.position)));
    const seen=placement.footprint(s,k,10000);
    check(seen&&a.every(c=>seen.cells.some(p=>same(c,p))&&
      (same(c,u.position)||seen.empty.some(p=>same(c,p)))));
  }
  return forms.map(f=>({id:f.id,level:f.level,actions:f.actions.map(a=>a.id),executable:false}));
}
module.exports={resolve,inspect};
