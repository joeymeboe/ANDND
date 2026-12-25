'use strict';
// One private eligibility query. Clients receive opaque host choices only.
// A query can label a separate procedure, never convert it into a slot.
// Never let a request supply a record, acquisition or live window.
const {isDeepStrictEqual:equal}=require('node:util');
const F=require('./dm-spell-funding.cjs'),L=require('./dm-spell-lists.cjs');
const A=require('./spell-access.cjs'),O=require('./dm-spell-objects.cjs');
const T=require('./dm-spell-triggers.cjs'),I=require('./dm-spell-insignia.cjs');
const S=require('./dm-spell-storing.cjs'),D=require('./dm-spell-legacy.cjs');
const seats=['hero','ally'];
const need=ok=>{if(!ok)throw Error('Changed eligibility window.')};
const actor=(s,k)=>s.records?.[k];
function cards(lib,s,k,id,window){
  const sheet=s.cardSheets[k],runtime=require('./game-runtime.cjs');
  need(sheet.id===k&&!actor(s,k)&&!s.balances?.[k]&&sheet.cls==='tarocchi');
  const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=runtime;
  C.validate(sheet);
  const p=X.profile(C.profile(sheet)),hand=D.view(sheet.cards,p);
  const external=[];
  const row=lib.lookup(id);
  if(hand.box==='intact'&&!hand.choice.length&&(row.level?sheet.learned:sheet.cantrips).includes(id)&&
    L.get('andnd-tarocchi').routes.some(t=>t.min<=p.level&&t.spells.includes(id))){
    for(const card of hand.hand){
      const n=D.slot(card,p.level);
      if(n<row.level||row.level&&n>7)continue;
      // Only a host-confirmed selection can expose nonstandard card costs.
      if(p.subclass==='mau'&&window?.card!==card)continue;
      const offer=O.card(lib,runtime,sheet,s.revision,id,card);
      external.push({kind:'card',offer});
    }
  }
  return {routes:[],external,limits:{rank:null,pact:null,prepare:null,channel:'card'}};
}
function query(lib,s,k,id){
  need(seats.includes(k)&&lib.lookup(id)?.id===id&&Number.isSafeInteger(s.revision)&&s.revision>=0&&
    !s.interrupt&&!s.pending&&!s.focusSave&&!s.review&&!s.triggerPending&&!s.legacyPending);
  const w=s.grantWindows?.[k];
  if(w)need(w.actor===k&&w.revision===s.revision&&w.edition===lib.edition);
  if(s.cardSheets?.[k])return cards(lib,s,k,id,w);
  const r=actor(s,k);
  need(r&&r.policy.actor===k&&!s.triggerLedger?.[k]?.rest);
  if(s.casters?.[k]){
    const {components,...profile}=s.casters[k];
    need(equal(profile,F.restore(lib,s,k)));
  }
  const q=F.query(lib,s,k,id),external=q.external;
  const slotOnly=(group,spell)=>r.policy.subclass===group&&id===spell;
  const deep=slotOnly('subclass-tce-warlock-fathomless','evards-black-tentacles')&&r.policy.level>=10;
  const fey=slotOnly('subclass-tce-ranger-fey-wanderer','summon-fey')&&r.policy.level>=11;
  // A character's class slot and their feature view of the same slot
  // represent one payment. Never let the ordinary path omit a mandatory rider.
  if(deep||fey)q.routes=q.routes.filter(g=>!(g.provider==='class'&&g.mode==='slot'));
  if(r.trigger&&s.triggerLedger?.[k]&&L.get(r.trigger.group).routes.some(t=>t.spells.includes(id))){
    for(const offer of T.offers(lib,s,k).filter(x=>x.id===id))external.push({kind:'trigger',offer});
  }
  for(const item of s.spellItems??[]){
    if(![S.art,S.ring].includes(item.group)||item.holder!==k||item.destroyed||item.retired||
      item.propertiesActive!==true||!item.stored?.some(t=>t.id===id))continue;
    if(item.group===S.ring?item.worn!==true||item.attunedTo!==k||item.attunementVerified!==true:item.held!==true)continue;
    for(const offer of S.offers(lib,s,k,item.instance).filter(t=>t.id===id))
      external.push({kind:item.group===S.ring?'ring':'imbued',offer});
  }
  if(w?.rune){
    need(w.rune.actor===k);
    const p=I.inscribed(lib,s,w.rune);
    for(const grant of A.funding(p,id).filter(t=>t.inscribed))
      external.push({kind:'rune',offer:{actor:k,revision:s.revision,serial:s.balances[k].serial,id,grant}});
  }
  if(w?.mascot&&id==='find-familiar'){
    need(w.mascot.actor===k);
    external.push({kind:'ritual-preflight',offer:I.ritual(lib,s,w.mascot)});
  }
  if(w?.legacy?.id===id){
    need(w.legacy.actor===k);
    external.push({kind:'legacy',offer:D.quote(lib,s,w.legacy)});
  }
  return q;
}
function resolve(lib,s,k,id,decision){
  const q=query(lib,s,k,id);
  const matches=[...q.routes,...q.external].filter(t=>equal(t,decision));
  need(matches.length===1);
  const choice=matches[0];
  if(q.external.includes(choice))return {channel:choice.kind,offer:structuredClone(choice.offer)};
  return {channel:'reader',route:choice,caster:F.project(lib,s,choice)};
}
// Host rebuild only. Do not copy this private pair into a displayed sheet.
function pair(lib,s){
  const records={};
  for(const k of seats){
    if(s.cardSheets?.[k]){
      const sheet=s.cardSheets[k];
      need(!actor(s,k)&&!s.balances?.[k]&&sheet.id===k&&sheet.cls==='tarocchi');
      const {Characters:C}=require('./game-runtime.cjs');
      C.validate(sheet);
      records[k]={actor:k,channel:'card',level:C.profile(sheet).level};
      continue;
    }
    const p=F.restore(lib,s,k);
    if(s.casters?.[k]){
      const {components,...bound}=s.casters[k];
      need(equal(bound,p));
    }
    records[k]=p;
  }
  return records;
}
module.exports=Object.freeze({query,resolve,pair});
