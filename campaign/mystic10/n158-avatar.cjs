'use strict';
const {integer}=require('../rules-expansion/record.cjs');
// A start-of-encounter snapshot. Only the ally needs sight. Geometry
// stays with the caller, so House and tactical coordinates never mix.
function bonus(s,f,ally,C,E,measure){
  if(f.party.length!==2||!f.party.includes(ally)||!['hero','ally'].includes(ally))return 0;
  const source=ally==='hero'?'ally':'hero',a=s.sheets[source];
  if(!f.party.includes(source)||a?.cls!=='mystic'||a.subclass!=='avatar'||!integer(a.level,3,5)||
    !C.profile(a).mystic?.features.includes('avatar-of-battle'))return 0;
  for(const k of [source,ally]){
    const m=s.members[k],u=s.sheets[k];
    if(m.place!==f.place||m.status!=='alive'||m.emerged||m.fallen||!u.hp||u.dead)return 0;
  }
  const from=s.members[source],to=s.members[ally];
  if(from.incapacitated||a.incapacitated||f.effects?.[source]?.frozen)return 0;
  const sight=require('../creature-sight.cjs');
  if(sight.enabled()){
    if(!sight.partyVisible({...s,fight:f},ally,source))return 0;
  }else if(from.hidden||from.invisible||
     to.blinded||to.canSee===false||!E.canSee(s,ally)||
     [s.concentrations,s.buffs].some(list=>list?.some(r=>r.spell==='invisibility'&&r.left>0&&
       (r.target===source||r.targets?.includes(source)))))return 0;
  const feet=measure(ally,source);
  return Number.isFinite(feet)&&feet>0&&feet<=30?2:0;
}
module.exports={bonus};
