'use strict';
// First reversible group of field effects. The same policy supports
// both seats, alternate slot ranks, one recipient or an upcast pair.
const {admit}=require('./spell-build/admission.cjs');
const D=require('./spell-build/integration/durations-events.cjs');
const Power=require('./session-powers43.cjs');
const seconds=Object.freeze({'mage-armor':28800,longstrider:3600});
// Literal list also consumed by the offline reader inventory.
const ids=['mage-armor','longstrider'];
Object.freeze(ids);
// Prior native effects remain on their own clock. Importing them as new
// isolated casts would give them a new duration and a fictitious payment.
function canCarry(h){
  if(h.buffs===undefined)return true;
  const seen=new Set(),seats=['hero','ally'];
  return Array.isArray(h.buffs)&&h.buffs.every(row=>{
    if(!row||!ids.includes(row.spell)||!seats.includes(row.caster)||!seats.includes(row.target)||
      Object.keys(row).some(key=>!['spell','caster','target','left','seconds'].includes(key))||
      !Number.isSafeInteger(row.left)||row.left<1||row.left>seconds[row.spell]/6||
      ('seconds' in row&&(!Number.isSafeInteger(row.seconds)||row.seconds<1||row.seconds>5)))return false;
    const key=row.spell+':'+row.target;
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
// Isolated self cast only. A Nature cleric already has this domain spell.
// A host must pin this exact choice separately from its room permission.
// This grants no conversation, target, return to play or native buff.
const speech='speak-with-animals';
function selfSpeech(approved){
  const {isDeepStrictEqual:equal}=require('node:util');
  const actors=['hero','ally'].filter(actor=>approved?.some(r=>equal(r,
    {id:speech,actor,rank:1,targets:[],scope:'self-only'})));
  if(!actors.length)return [];
  return [{id:speech,offers(s,actor,rank){
    const h=s.fieldHost,a=h?.sheets[actor],u=s.units[actor];
    if(!actors.includes(actor)||rank!==1||s.context!=='field'||h?.actor!==actor||
      a?.id!==actor||a.cls!=='cleric'||a.subclass!=='nature'||![1,2].includes(a.level)||
      !a.alwaysPrepared.includes(speech)||u.hidden||u.dead||!(u.hp>0)||
      D.active(s,speech,actor))return [];
    return [{target:'Self · 10 min · No dialogue',targets:[]}];
  }}];
}
function policies(library,geometryFor,approved){
  return admit(library,geometryFor,ids.map(id=>({id,offers(s,actor,rank,g){
    const seen=g.observers[actor],h=s.fieldHost;
    const targets=[actor,actor==='hero'?'ally':'hero'].filter(k=>{
      const u=s.units[k];
      return seen.ids.includes(k)&&!u.hidden&&u.place===g.id&&u.hp>0&&
        (k===actor||seen.willing?.includes(k))&&!Power.buff(h,k,id)&&!D.active(s,id,k)&&
        (id!=='mage-armor'||!u.armored);
    });
    const proof={touch:true,willing:true};
    const measurement={needs:['field','clock','touch','willing'],
      spec:{kind:'creature',range:5,sight:false,max:id==='longstrider'?rank:1}};
    const plans=targets.map(k=>({targets:[k],target:k===actor?'Self':h.sheets[k].name,proof,measurement}));
    if(id==='longstrider'&&rank>1&&targets.length===2)plans.push({targets,target:'Both adventurers',proof,measurement});
    return approved===null?plans:plans.filter(p=>approved.some(a=>a.actor===actor&&a.id===id&&
      a.rank===rank&&a.targets.length===p.targets.length&&a.targets.every((k,i)=>k===p.targets[i])));
  }})).concat(selfSpeech(approved)));
}
function setup(s,house,profiles){
  const place=house.members[house.actor].place;
  s.places={[place]:{authorized:true}};
  for(const [k,p] of Object.entries(profiles))
    Object.assign(s.units[k],{armored:p.kit!=='unarmored',shield:!!p.shield});
}
function project(s,k,profile){
  const h=s.fieldHost,feet=profile.speed*5;
  return {ac:D.armor(s,k,h?Power.armor(h,k,profile):profile.ac),
    speed:h&&Power.buff(h,k,'longstrider')?feet+10:D.speed(s,k,feet)};
}
module.exports={policies,setup,project,ids,seconds,canCarry,speech};
