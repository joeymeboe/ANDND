'use strict';
// Suspend only an observed loss to resistance on a supported direct,
// single-subject discipline. Never use this route to probe a target.
const {check,fields,integer}=require('../rules-expansion/record.cjs');
const ua=require('../character-build/mystic/ua-class/index.cjs');
const {preview}=require('../character-build/mystic/ua-class/features.cjs');
const R=require('../spell-engine/rolls.cjs');
const feature=ua.orders.find(x=>x.id==='wu-jen').features.find(x=>x.id==='elemental-attunement');
function eligible(s,sheet,k,v,cost,type){
  const a=s.seats[k];
  return sheet?.actor===k&&sheet.order==='wu-jen'&&sheet.profile.features.includes(feature.id)&&
    cost>0&&cost+feature.psi<=sheet.limit&&a.psi>=feature.psi&&
    Array.isArray(v.resist)&&v.resist.includes(type)&&!v.immune?.includes(type);
}
function direct(s,o,sheet,plan,offers){
  const k=o.actor,v=s.units[o.target],cost=plan.quote.paid;
  if(o.kind!=='power'||sheet?.order!=='wu-jen'||o.recovery||!cost||!(['psionic-blast','corrosive-touch'].includes(o.mode)||
    s.school?.elemental&&['hungry-lightning','desiccate'].includes(o.mode)&&
      !s.school.rows.some(r=>r.targets.includes(o.target)))||
    s.seats[o.target]||!v||v.side!=='enemy'||v.controller||v.native||v.regrowth||v.concentration||
    Object.values(s.seats).some(b=>b.concentration?.target===k))return plan;
  return {quote:plan.quote,apply(draw){
    const before=structuredClone(v),out=plan.apply(draw),r=out.result,entry=r.damage?.entries?.[0];
    if(!entry||!eligible(s,sheet,k,v,cost,entry.type))return out;
    // No pending window without both verified exits on the next revision.
    if(![false,true].every(accept=>Object.values(offers).some(choice=>{
      if(choice.kind!=='wu-jen-answer'||choice.actor!==k||choice.event===true||choice.verified!==true||
        choice.accept!==accept||choice.revision!==s.revision+1||choice.sourceRevision!==s.revision||
        !Array.isArray(choice.dice)||choice.dice.length)return false;
      try{shape(choice);return true}catch{return false}
    })))return out;
    const full=R.damage({...before,resist:before.resist.filter(x=>x!==entry.type)},
      [{type:entry.type,sum:entry.raw}],{savedHalf:!!r.save?.passes},entry.bonus?{type:entry.type,sum:entry.bonus}:null);
    if(full.damage<=r.damage.damage)return out;
    // These direct effects change only HP and the temporary buffer.
    // No rider, focus check, damage feedback or regeneration to replay.
    v.hp=before.hp;
    if(before.temp===undefined)delete v.temp;
    else v.temp=before.temp;
    s.pending={kind:'wu-jen',actor:k,target:o.target,sourceRevision:s.revision,cost,type:entry.type,
      hp:before.hp,temp:before.temp??0,resisted:r.damage,full};
    delete r.damage;
    r.attunementPending=true;
    return out;
  }};
}
function shape(o){
  fields(o,['actor','revision','verified','kind','accept','sourceRevision','dice'],['event']);
}
function answer(s,o,sheet){
  shape(o);
  const p=s.pending,k=o.actor,a=s.seats[k],v=s.units[p?.target];
  check(p?.kind==='wu-jen'&&o.kind==='wu-jen-answer'&&p.actor===k&&p.sourceRevision===o.sourceRevision&&
    typeof o.accept==='boolean'&&v.hp===p.hp&&(v.temp??0)===p.temp&&eligible(s,sheet,k,v,p.cost,p.type));
  const grant=preview(sheet.profile,feature,{owner:k,target:p.target,source:'discipline',resisted:true,
    immune:false,remaining:a.psi,cost:p.cost},ua.levels[sheet.level-1]);
  const paid=o.accept?grant.cost:0,damage=o.accept?p.full:p.resisted;
  const quote={actor:k,id:feature.id,mode:o.accept?'bypass':'keep',timing:feature.timing,
    before:a.psi,paid,after:a.psi-paid,recovery:false,replacing:null,
    attunement:{sourceRevision:p.sourceRevision,base:p.cost,damage:damage.damage,total:p.cost+paid}};
  return {quote,apply(){
    check(integer(a.psi,paid,a.maxPsi));
    a.psi-=paid;v.hp=damage.afterHP;v.temp=damage.afterTemp;
    delete s.pending;
    return {quote,result:{damage,extra:paid,total:p.cost+paid,sourceRevision:p.sourceRevision}};
  }};
}
module.exports={direct,answer};
