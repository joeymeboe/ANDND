'use strict';
// Distinct grant IDs. Reuse original commits, verify actual per-branch costs,
// retain variants and review metadata without expanding aliases into actions.
const fs=require('fs'),A=require('assert/strict'),vm=require('vm'),{hash}=require('./policy.cjs');
const dir='private/architecture-audit/5.4/',inputs={};
function read(name){const raw=fs.readFileSync(dir+name+'.json');inputs[name]=hash(raw);return JSON.parse(raw)}
const exposure=read('ui/remaining'),claims={},ids=new Set(exposure.groups['executed sample']);
const profiles=read('ui/earned').rows;
for(const [i,rider] of read('code/riders').entries()){
 A(rider.restored&&rider.plain!==rider.after&&rider.head!==rider.after);
 A.equal(rider.n,rider.option==='colossus-slayer'?1:3);
 A(profiles.some(p=>p.cls===rider.cls&&p.actions.includes(rider.option)));
 claims[rider.option]=[{name:'code/riders',i,variant:rider.option,head:rider.head,result:rider.after}];ids.add(rider.option);
}
for(const [i,row] of read('code/cards').entries()){
 A(row.restored&&row.stale&&row.card===43&&row.head!==row.after);
 A(profiles.some(p=>p.cls==='tarocchi'&&p.actions.includes(row.id)));
 (claims[row.id]??=[]).push({name:'code/cards',i,variant:'Queen',head:row.head,result:row.after});ids.add(row.id);
}
const evidence=['ui/conditions-warlock','ui/conditions-fighter','ui/conditions-warlock-druid-mystic','ui/conditions-bard','ui/conditions-barbarian-fighter-tarocchi-ranger','ui/conditions-tarocchi','code/technique-monk','code/technique-pugilist'];
for(const name of evidence){
 const data=read(name);A.deepEqual(data.errors,[]);
 for(const [i,r] of data.runs.entries()){
   A(data.states.some(st=>st.head===r.head&&st.cls===r.cls));
   const id=r.id.startsWith('flurry-')&&r.id!=='flurry-of-blows'?'open-hand-technique':r.id;
   A(profiles.some(p=>p.cls===r.cls&&(p.actions.includes(id)||p.psi.some(v=>v.supported.includes(id)))),id);
   A(r.choice&&r.confirm&&r.head!==r.after);
   const b=r.before,a=r.result;
   if(id.startsWith('ritual-')){
     A.equal(a.time-b.time,606);A.deepEqual(a.slots,b.slots);A.match(r.confirm,/no slot/);
   }
   if(id==='mend-wounds'){A.equal(b.res.psi-a.res.psi,1);A(a.hp.some((h,j)=>h>b.hp[j]))}
   if(id==='hellish-rebuke'){A.equal(b.slots[2]-a.slots[2],1);A.match(r.confirm,/4d10.*Slot 3/)}
   if(id==='create-or-destroy-water'){A.equal(b.cards.hand.length-a.cards.hand.length,1)}
   if(id==='mirror-image'){A.equal(b.slots[1]-a.slots[1],1);A.match(r.confirm,/Slot 2/)}
   if(id==='spare-the-dying'){A(b.hp.includes(0));A.deepEqual(a.slots,b.slots)}
   if(['inflict-wounds','divine-smite','shield','cure-wounds','healing-word'].includes(id)){
     A.match(r.confirm,/slot 1/i);A.equal(a.slots[0],b.slots[0]-1);A.deepEqual(b.slots.slice(1),a.slots.slice(1));
   }
   if(['cure-wounds','healing-word','lay-on-hands'].includes(id))A(a.hp.some((n,j)=>n>b.hp[j]));
   if(id==='action-surge'){A.equal(b.surge-a.surge,1);A(b.used&&!a.used)}
   if(id==='force-a-card')A.equal(a.cards.hand.length,b.cards.hand.length+1);
   const pool={'lay-on-hands':'lay-on-hands','corrosive-touch':'psi','pug-one-two':'moxie','pug-drive':'moxie','pug-shove':'moxie','pug-dash':'moxie','flurry-of-blows':'ki','open-hand-technique':'ki'}[id];
   if(pool)A.equal(b.res[pool]-a.res[pool],1);
   (claims[id]??=[]).push({name,i,variant:r.id,head:r.head,result:r.after});
   ids.add(id);
 }
}
const v=vm.runInNewContext(fs.readFileSync('game/spell-data.js','utf8')+';({s:PlayableSpells43,r:PlayableRituals43})');
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const catalog=new Set();
for(const cls of ['cleric','paladin','barbarian','druid']){
 let a=K.actor(K.defaults(cls),'hero');
 for(let level=2;level<=5;level++)a=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks});
 const p=C.profile(a);
 for(const id of p.actions)if(p.prepared.includes(id)&&!v.s.includes(id)||id.startsWith('ritual-')&&!v.r.includes(id.slice(7)))catalog.add(id);
}
const inactive=read('code/inactive');A.deepEqual(inactive.missing,[]);
A.deepEqual([...catalog].sort(),inactive.held.slice().sort());
for(const id of inactive.held)for(const width of [320,390])A(inactive.results.some(r=>r.id===id&&r.width===width&&r.head));
for(const r of read('ui/subjects')){
 A(r.choice&&r.head!==r.result&&r.cost===1&&r.clock===6&&r.water===Number(r.id==='protection-from-evil-and-good'));
 ids.add(r.id);claims[r.id]={evidence:'ui/subjects',choice:r.choice,head:r.result};
}
const recovery=read('code/recovery');
for(const id of ['arcane-recovery','natural-recovery']){
 const r=recovery.rows.find(v=>v.id===id);A(r.staleRefused&&r.remaining===0&&r.level===5&&r.after[2]===2);
 A(recovery.prior!==recovery.head);
}
ids.add('arcane-recovery');claims['arcane-recovery']={evidence:'code/recovery',head:recovery.head};
const held=[...exposure.groups['explicitly inactive'].filter(id=>!ids.has(id)),...inactive.held],unresolved={};
const triggers=read('ui/triggers'),ownerOnly=['compelled-duel','entangle','ensnaring-strike','feather-fall'];
for(const id of ownerOnly)A(triggers.some(r=>r.id===id&&r.level===5&&r.head!==r.result&&r.accepted!==false));
const injuries=read('ui/injuries');A(injuries.syntheticConditions);
for(const id of ['lesser-restoration','restore-health']){
 for(const condition of ['poisoned','paralyzed'])A(injuries.out.some(r=>r.id===id&&r.cmd.condition===condition&&r.before-r.after===(id==='restore-health'?3:1)));
 ownerOnly.push(id);
}
const hand=read('ui/hand');A(hand.checked>hand.eligible&&hand.eligible>0&&hand.seconds===12&&hand.staleRejected&&hand.syntheticSeating);
ownerOnly.push(hand.id);
const bindings={
 'mage-hand':'dm-house-subjects43.match requires measured visited room, sight, authorized exposed take and range',
 'protection-from-evil-and-good':'session-senses43 requires ward source, preparation, free hand, slot and holy water or Ceremony',
 'detect-poison-and-disease':'dm-house-subjects43.match carried supplies subject requires measured visited room and material access'
};
for(const source of ['dm-house-subjects43','session-senses43','session-powers43','dm-house-sources43'])inputs[source]=hash(fs.readFileSync('campaign/'+source+'.cjs'));
const selectorMap=read('inventory/consumer-map');read('code/spell-reach');
for(const [group,list] of Object.entries(exposure.groups))for(const id of list){
 if(ids.has(id)||held.includes(id)||ownerOnly.includes(id))continue;
 const reason=catalog.has(id)?'creator marks inactive, require shared handler check':group;
 (unresolved[reason]??=[]).push(id);
}
const total=ids.size+held.length+ownerOnly.length+Object.values(unresolved).flat().length;A.equal(total,112);
const approved=read('inventory/superseded'),snapshot=read('ui/check-status'),factual=read('ui/additional');
A.equal(inputs['inventory/superseded'],'a09fb33c14e11c32b843428eb6340b28dfaba5aa44c99cb2906984a7d1eedf1c');
A.equal(read('inventory/coordinator-review').input,inputs['inventory/superseded']);
const acceptedCode=read('code/checks');A.equal(read('code/coordinator-review').input,inputs['code/checks']);A.equal(inputs['code/checks'],'23294c912fb8cca5f7f0482c512730e5e4702742d357693d64f62d0a625b2dc9');
const boundary=read('inventory/pre-wire/boundary54'),historic=read('inventory/historical54'),affinity=read('code/affinity');
A.equal(read('inventory/coordinator-historical').input,inputs['inventory/pre-wire/boundary54']);
A.equal(read('code/coordinator-affinity').input,inputs['code/affinity']);
A.equal(Object.keys(affinity).length,6);A.equal(Object.keys(historic).length,2);
for(const [id,r] of Object.entries(historic)){
 const decision=boundary.records[id];A.equal(decision.decision,'historical-only');
 for(const k of ['reason','source','criterion'])A.equal(decision[k],r[k]);
}
const targeted=read('ui/applicability');
A.equal(read('ui/coordinator-applicability').input,inputs['ui/applicability']);
A.equal(Object.keys(targeted).length,12);
const byId={...snapshot.checks,...factual},tests={};
A.equal(Object.keys(byId).length,596);
for(const [id,record] of Object.entries(byId)){
 const data=snapshot.claims[id]??record;
 let status=record.status;
 const unaffected=historic[id]||affinity[id]||targeted[id];
 if(unaffected){
  const raw=fs.readFileSync(unaffected.proofFile),proof=JSON.parse(raw);
  A.equal(hash(raw),unaffected.proof);A.equal(proof.id,id);A(proof.verified&&proof.observed);
  A.equal(unaffected.source,hash(fs.readFileSync(id)));A.equal(unaffected.criterion,record.criterion);
  A.equal(status,'open');status='reviewed unaffected';
 }
 if(status==='passed'||status==='superseded'){
   const raw=fs.readFileSync(data.proofFile),p=JSON.parse(raw);
   A.equal(hash(raw),data.proof);A(p.verified&&p.id===id&&p.observed);
   A.equal(p.source??record.source,hash(fs.readFileSync(id)));
 }
 if(status==='superseded'){
   A.equal(byId[data.replacement].status,'passed');
   if(approved[id]){A.equal(data.proof,approved[id].proof);status='reviewed equivalent'}
   else if(acceptedCode[id]?.proof===data.proof)status='reviewed equivalent';else status='proposed equivalent';
 }
 (tests[status]??=[]).push(id);
}
const taps=read('ui/taps');A.deepEqual(taps.mesh,taps.list);A(taps.mesh.pending.canvas&&taps.mesh.after.again);
A.deepEqual(Object.values(unresolved).flat().sort(),Object.keys(bindings).filter(id=>!ids.has(id)&&!ownerOnly.includes(id)).sort());
const groups={},risks={};
for(const id of tests.open){
 const {kind,evidence,drift,source}=selectorMap[id];
 const owner=evidence?.impact?.[1]??evidence?.common?.[1]??'unresolved';
 const control=evidence?.selector?.[1]?.split('@')[0]??'module-only';
 ((groups[kind]??={})[owner]??=[]).push({id,control,drift,changed:hash(fs.readFileSync(id))!==source});
 if(kind==='active') (risks[control]??=[]).push(id);
}
fs.writeFileSync(dir+'ui/consumer-impact.json',JSON.stringify({groups,risks},null,1));
const proof={bindings,ownerOnly,tests,total,measured:ids.size,held,claims,inputs,unresolved,remaining:total-ids.size-held.length-ownerOnly.length,
 limits:'Only positive scoped samples. Does not certify alternate builds, all targets, every phase or approval. Creator notation and owner support are distinct. Ineligible or trigger-dependent rows are retained.'};
fs.writeFileSync(dir+'ui/registry.json',JSON.stringify(proof,null,1));
console.log(proof.measured,proof.remaining,proof.unresolved);
