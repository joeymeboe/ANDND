'use strict';
// Single paid initiative host. Approvals are private, refreshed by the
// encounter owner, and never derived from the occupant list alone.
const {isDeepStrictEqual:equal}=require('node:util');
const {bind}=require('../bind.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {scene}=require('./world-scene.cjs');
const {minuteAllowed}=require('../../spell-world/pending.cjs');
const check=x=>{if(!x)throw Error('Unverified timed subject.')};
function slotRounds(library,geometryFor,id,rank,approvedFor,roundFor){
  return factory(library,geometryFor,id,rank,approvedFor,roundFor,'slot');
}
function ritualRounds(library,geometryFor,id,rank,approvedFor,roundFor){
  if(['gentle-repose','wristpocket'].includes(id)){
    const opt=require('./overnight-high-more.cjs').ritualRounds(library,geometryFor,id,rank,approvedFor,roundFor);
    return Object.freeze({...opt,ritualCustody:true});
  }
  check(['detect-magic','water-walk','water-breathing','feign-death'].includes(id));
  return factory(library,geometryFor,id,rank,approvedFor,roundFor,'ritual');
}
function factory(library,geometryFor,id,rank,approvedFor,roundFor,mode){
  const ritual=mode==='ritual';
  check(typeof approvedFor==='function'&&typeof roundFor==='function'&&typeof geometryFor==='function'&&
    ['board','room'].some(context=>minuteAllowed(id,mode,rank,context)));
  if(id==='symbol')return require('./overnight-high-more.cjs').slotRounds(library,geometryFor,id,rank,approvedFor,roundFor);
  if(id==='heroes-feast'||id==='contingency')
    return require('./overnight-remaining-field.cjs').create(library,geometryFor,[id],approvedFor,null,{roundRank:rank,roundFor});
  check(ritual||id==='motivational-speech'||id==='regenerate');
  const eligibleIds=Object.freeze([id]),access=ledger(library,geometryFor,eligibleIds);
  function subjectFor(s){
    const k=s.turn.active,g=geometryFor(s,k),f=s.encounter;
    if(!minuteAllowed(id,mode,rank,s.context)||f?.castingRounds!==id||f.mode!==s.context||f.actor!==k||
      f.revision!==s.revision||f.stamp!==s.sceneStamp||f.source!==g?.id||s.fieldHost||
      s.localChoice||s.pendingFall||s.pendingContacts||s.spellPath||s.travelPending||s.counterReview||s.turn.prompt||
      s.legacyPending||s.triggerPending||s.casters[k]?.actor!==k||s.units[k].mayCast===false||s.units[k].dead||
      Object.values(s.counterOffers??{}).some(v=>v.includes(k))||
      g.stamp!==s.sceneStamp||g.mode!==s.context||g.actor!==k||!g.permitted?.[k]?.includes(id)||
      g.revision!==undefined&&g.revision!==s.revision)return;
    const a=approvedFor(s,k,id,rank,g);
    if(!a||a.actor!==k||a.id!==id||a.rank!==rank||a.revision!==s.revision||a.place!==g.id||
      a.reviewed!==true||a.stamp!==g.stamp||!Array.isArray(a.subjects)||
      (ritual&&a.mode!=='ritual'))return;
    if(id==='detect-magic')return a.subjects.length?undefined:{id,rank,targets:[],target:'Self'};
    if(!a.subjects.length||a.subjects.length>(id==='motivational-speech'?5:1))return;
    const v=scene(s,k,g),targets=[],labels=[];
    for(const item of a.subjects){
      const t=item?.id,u=s.units[t];
      if(typeof t!=='string'||targets.includes(t)||!Object.hasOwn(f.units,t)||!u||u.place!==g.id||
        u.dead||u.hp<=0||ritual&&(u.willing!==true||u.submerged||t===k)||u.kind==='object'||u.hidden||u.destroyed||!v.known(k,t)||
        typeof item.label!=='string'||!item.label.trim()||/[\x00-\x1f\x7f]/.test(item.label)||
        !equal(item,{id:t,label:item.label}))return;
      targets.push(t);labels.push(item.label);
    }
    return {id,rank,targets,target:labels.join(', ')};
  }
  const native=id==='regenerate'||id==='detect-magic';
  const handlers=Object.freeze([Object.freeze({...native?{kind:'direct-round',level:library.lookup(id).level,id}:bind(library,[id])[0],
    initiative:true,subjectFor})]);
  function plans(s){
    if(!s.spellLedger||s.pending||s.review||s.interrupt||s.focusSave||
      !access.routes(s,id).some(r=>r.mode===mode&&r.provider==='class'&&r.rank===rank))return [];
    const offer=subjectFor(s);
    return offer?[offer]:[];
  }
  return Object.freeze({library,geometryFor,handlers,eligibleIds,plans,roundFor,subjectFor,...ritual?{encounterRitual:true}:{}});
}
module.exports={slotRounds,ritualRounds};
