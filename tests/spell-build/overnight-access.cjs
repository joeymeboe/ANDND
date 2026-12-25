'use strict';
// Disposable encounter mirrors only. No journal, draw, clock or live profile.
const assert=require('node:assert/strict');
const {library}=require('../spell-engine/pilot.cjs');
const {build}=require('../spell-world/encounter.cjs');
const {host,cleric,wizard,record}=require('../dm-spell-access.cjs');
const Lists=require('../../campaign/dm-spell-lists.cjs');
const Prep=require('../../campaign/spell-preparation.cjs');
const Funding=require('../../campaign/dm-spell-funding.cjs');
const Rights=require('../../campaign/dm-spell-rights.cjs');
const Ledger=require('../../campaign/spell-ledger.cjs');
const Encounter=require('../../campaign/spell-world/encounter.cjs');
const {admit,measured}=require('../../campaign/spell-build/admission.cjs');
const {create}=require('../../campaign/spell-build/integration/overnight-access.cjs');
function healer(actor,preferred=[]){
  const r=record(actor,'cleric',13,'subclass-phb-cleric-life');
  const {always,options}=Lists.lists(library,r.policy);
  const pool=options.filter(id=>library.lookup(id).level>0&&!always.includes(id));
  const choices=['healing-word','heal','regenerate',...preferred,...pool];
  const prepared=[...new Set(choices)].filter(id=>!always.includes(id)).slice(0,16);
  r.book=Prep.create(Lists.view(library,r.policy),{actor,level:13,cls:'cleric',
    subclass:r.policy.subclass,mods:r.mods,always,
    cantrips:['guidance','light','resistance','mending','sacred-flame']},{prepared});
  return r;
}
function setup(actor,ids,preferred=[]){
  const {initial,frame,g}=build(actor==='hero'?'board':'room',actor,2);
  const {encounter,...state}=initial;
  const history=host({hero:wizard('hero'),ally:actor==='hero'?cleric('ally'):healer('ally',preferred)});
  for(const k of ['hero','ally']){
    state.casters[k]={...Funding.restore(library,history,k),
      components:{freeHands:1,canSpeak:true,armorProficient:true,items:[],focusTypes:[]}};
  }
  for(const u of Object.values(state.units))u.place=g.id;
  const {spellItems,spellAwards,awardsActive}=history;
  Object.assign(state,{spellItems,spellAwards,awardsActive,
    places:{[g.id]:{authorized:true,cells:g.observers[actor].cells}}});
  g.permitted[actor]=ids;
  const geometryFor=()=>g;
  const policies=measured(library,ids,(s,k,id)=>id==='fire-bolt'?
    [{id:'guardian',label:'Guardian'}]:[{id:'hero',label:'Companion'}]);
  const opts={library,geometryFor,eligibleIds:ids,...admit(library,geometryFor,policies)};
  return {s:Encounter.attach(Ledger.attach(library,state,history),frame),opts,g};
}
function attack(){
  const {s,opts,g}=setup('hero',['fire-bolt','cure-wounds']);
  const api=create(opts),before=structuredClone(s);
  const rows=api.preview(s,'hero');
  assert.deepEqual(rows.map(r=>[r.id,r.rank,r.cost]),[['fire-bolt',0,'Cantrip']]);
  const [r]=rows;
  assert.match(r.estimate,/1d10 fire .*Hit chance unknown/);
  const cold=JSON.parse(JSON.stringify(s));
  assert.deepEqual(api.resolve(cold,'hero',r.key).choice.targets,['guardian']);
  assert.deepEqual(api.preview(s,'ally'),[]);
  assert.throws(()=>api.resolve(s,'ally',r.key));
  const next=structuredClone(s);next.revision++;next.encounter.revision++;
  assert.throws(()=>api.resolve(next,'hero',r.key));
  assert.throws(()=>api.resolve({...s,review:{}},'hero',r.key));
  const hidden=structuredClone(s);
  hidden.units.guardian.ac=hidden.encounter.units.guardian.ac=22;
  assert.deepEqual(api.preview(hidden,'hero'),rows);
  const witnessFor=(s,scope)=>({reviewed:true,scope,known:{kind:'attack',roll:'normal',ac:15}});
  const known=create({...opts,witnessFor}).preview(s,'hero')[0];
  assert.match(known.estimate,/55% to hit/);
  assert.deepEqual(create({...opts,witnessFor:(s,q)=>witnessFor(s,{...q,revision:0})}).preview(s,'hero'),rows);
  assert.deepEqual(Object.keys(r).sort(),'key id name level rank mode action cost target estimate label concentration'.split(' ').sort());
  const absent=api.audit(s,'hero').find(x=>x.id==='cure-wounds');
  assert(absent.references>0&&absent.source&&absent.earnedRanks.length===0&&absent.offeredRanks.length===0);
  const stale=structuredClone(s);stale.casters.hero.pools['slot-1'].remaining--;
  assert.deepEqual(api.preview(stale,'hero'),[]);
  g.permitted.hero=[];assert.throws(()=>api.resolve(s,'hero',r.key));
  assert.deepEqual(s,before);
}
function restore(){
  const {s,opts,g}=setup('ally',['cure-wounds','healing-word','heal']);
  const api=create(opts);
  const rows=api.preview(s,'ally');
  const cures=rows.filter(r=>r.id==='cure-wounds');
  assert.deepEqual(cures.map(r=>r.rank),[1,2,3,4,5,6,7]);
  assert.equal(cures[0].estimate,'Heal 4–11 HP');
  assert.equal(cures[6].estimate,'Heal 10–59 HP');
  assert.equal(cures[6].cost,'Slot 7 · 1 left');
  assert.equal(cures[6].action,'action');
  const words=rows.filter(r=>r.id==='healing-word');
  assert.equal(words.length,7);
  assert.equal(words[0].action,'bonus');
  assert.deepEqual(rows.filter(r=>r.id==='heal').map(r=>r.rank),[6,7]);
  const spent=structuredClone(s);
  const p=spent.casters.ally,b=spent.spellLedger.balances;
  p.pools['slot-7'].remaining=0;
  b.ally=Rights.record(b.ally,p,b.ally.serial);
  spent.encounter.slots[6]=0;
  assert.throws(()=>api.resolve(spent,'ally',cures[6].key));
  const a=api.audit(spent,'ally').find(x=>x.id==='heal');
  assert.deepEqual([a.earnedRanks,a.fundedRanks,a.offeredRanks],[[6,7],[6],[6]]);
  g.stamp='stale';
  assert.deepEqual(api.preview(spent,'ally'),[]);
  return rows.length;
}
if(require.main===module){
  attack();
  console.log('N3 board cantrip and room healing previews passed, room rows = '+restore());
}
module.exports={setup,healer};
