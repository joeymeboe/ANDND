// Opt-in host catalogue. The viewer supplies only names and proficiencies
// the caster has learned. The world and payment readers still decide which
// recipients and grant routes are legal at quote and confirmation.
'use strict';
const {funding}=require('./spell-access.cjs');
const handlers=Object.freeze([
  require('./spell-levels/3/protection-from-energy.cjs'),
  require('./spell-levels/3/intellect-fortress.cjs'),
  require('./spell-levels/3/beacon-of-hope.cjs'),
  require('./spell-levels/3/water-breathing.cjs'),
  require('./spell-levels/4/stoneskin.cjs'),
  require('./spell-levels/4/freedom-of-movement.cjs'),
  require('./spell-levels/4/greater-invisibility.cjs'),
  require('./spell-levels/5/skill-empowerment.cjs')
]);
const group=new Set(['intellect-fortress','beacon-of-hope','water-breathing']);
function partyPlans(s,{names,skills={}}){
  const actor=s.turn.active,p=s.casters[actor],rows=[];
  const seats=['hero','ally'].filter(k=>Object.hasOwn(names,k)&&typeof names[k]==='string'&&names[k].trim());
  for(const h of handlers){
    const id=h.id;
    if(!funding(p,id).length)continue;
    const sets=seats.map(k=>[k]);
    if(group.has(id)&&seats.length===2)sets.push(seats);
    for(const targets of sets){
      const target=targets.map(k=>names[k]).join(' and ');
      if(id==='protection-from-energy'){
        for(const decision of h.choices)rows.push({id,targets,target,decision,
          variant:decision[0].toUpperCase()+decision.slice(1)});
      }else if(id==='skill-empowerment'){
        const [k]=targets;
        if(!Object.hasOwn(skills,k)||!Array.isArray(skills[k]))continue;
        for(const decision of h.choices(s,k))if(skills[k].includes(decision))
          rows.push({id,targets,target,decision,variant:decision});
      }else rows.push({id,targets,target});
    }
  }
  return rows;
}
module.exports={handlers,partyPlans};
