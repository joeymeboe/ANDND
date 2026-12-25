'use strict';
// Opt-in desktop writer. Only the host owns observed rests and messages.
// Do not add these transitions to an earlier signed reader.
const {check,integer,fields}=require('../rules-expansion/record.cjs');
const {common}=require('../character-build/mystic/ua-class/index.cjs');
const {preview}=require('../character-build/mystic/ua-class/features.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const strength=common.find(f=>f.id==='strength-of-mind');
const mind=common.find(f=>f.id==='telepathy');
const has=(p,f)=>p.level>=f.level&&p.features.includes(f.id);
function refresh(a,u,p,initial=false){
  check(a.level===p.level&&a.dc===p.dc&&p.attack===p.mods.int+p.proficiency&&p.dc===8+p.attack);
  if(initial){
    for(const [id,value] of Object.entries(u.saves??{}))
      check(Object.hasOwn(p.saves,id)&&p.saves[id]===value);
  }
  a.attack=p.attack;
  // Recalculate the proficiency at the new level, without granting a new rest.
  if(a.strengthOfMind){
    check(has(p,strength));
    u.saves=preview(p,strength,a.strengthOfMind).saves;
  }else u.saves={...p.saves};
}
function rest(s,o,p){
  const a=s.seats[o.actor],u=s.units[o.actor],chosen=Object.hasOwn(o,'strengthOfMind');
  check(o.authorized===true&&!s.active&&!s.pending&&['long','short'].includes(o.rest));
  if(!o.complete||!has(p,strength)){
    check(!chosen);
    return null;
  }
  check(o.complete===true&&u.hp&&!u.dead&&!u.incapacitated);
  const save=chosen?o.strengthOfMind:null,trigger={completed:true,rest:o.rest,save};
  const {proficiencies,until}=preview(p,strength,trigger);
  const previous=a.strengthOfMind?.save??strength.replace;
  if(save===null)delete a.strengthOfMind;
  else a.strengthOfMind=trigger;
  refresh(a,u,p);
  return {kind:strength.id,rest:o.rest,save,previous,proficiencies,until};
}
// Match the two established signals. No questions to the DM, arbitrary text,
// NPC audiences, shared sight, assumed reply or new authority over time.
function signal(s,o,learned,placement){
  fields(o,['actor','target','event','kind','verified','revision','authorized','grouped','quiet',
    'clear','visible','place','signal','clock']);
  const {actor:k,target:t,signal,clock}=o,u=s.units[k],v=s.units[t];
  check(['hero','ally'].includes(k)&&t===(k==='hero'?'ally':'hero')&&s.seats[k]&&s.seats[t]&&
    o.authorized===true&&o.grouped===true&&o.quiet===true&&!s.active&&!s.pending&&
    o.place===u.place&&o.clear===true&&o.visible===true&&u.canSee!==false&&!u.blinded&&v.hp&&!v.dead&&!v.incapacitated&&
    !u.hidden&&!v.hidden&&!v.invisible&&placement?.footprint(s,k,mind.rangeFeet)?.creatures.includes(t)&&
    (signal==='together'||signal==='healing'&&u.hp<u.maxHp)&&clock===s.clock+6&&integer(clock,0,1000000000));
  check(!s.effects.length&&!s.spines.length&&!s.provoked.length&&!s.tables.length&&
    Object.values(s.seats).every(a=>!a.concentration)&&Object.values(s.units).every(v=>!v.regrowth));
  const p=learned(s,k).profile,recipient=learned(s,t).profile;
  check(has(p,mind));
  const {direction}=preview(p,mind,{visible:true,distanceFeet:distance(u.position,v.position),
    understandsLanguage:recipient.training.languages.length>0,telepathic:has(recipient,mind)});
  s.clock=clock;
  return {kind:mind.id,actor:k,target:t,signal,direction,seconds:6};
}
function view(s,k,offers,learned,placement){
  const a=s.seats[k],u=s.units[k],p=learned(s,k).profile,choices=[];
  for(const [offer,o] of Object.entries(offers)){
    if(s.revision>=512||o.actor!==k||o.event!==true||o.verified!==true||o.revision!==s.revision||
       o.dice!==undefined||!['rest','telepathy'].includes(o.kind))continue;
    try{
      // Query only this revision's verified alternatives on isolated state.
      const current={...s,seats:{...s.seats,[k]:{...a}},units:{...s.units,[k]:{...u}}};
      const choice=o.kind==='rest'?rest(current,o,p):signal(current,o,learned,placement);
      if(choice)choices.push({offer,actor:k,revision:s.revision,...choice});
    }catch{/* No explanation of rejected host observations in the projection. */}
  }
  return {actor:k,level:a.level,features:common.filter(f=>has(p,f)).map(f=>f.id),
    intelligence:p.scores.int,attack:a.attack,dc:a.dc,saves:{...u.saves},
    proficiencies:['int',a.strengthOfMind?.save??strength.replace],choices};
}
module.exports={refresh,rest,signal,view};
