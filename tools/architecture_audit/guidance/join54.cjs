'use strict';
// Join the frozen check census with narrower observations. Scope is not proof.
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs'),gate=require('./gate.cjs');
const root='private/architecture-audit/',dest=root+'5.4/ui/';
const input={},read=path=>{const b=fs.readFileSync(root+path+'.json');input[path]=hash(b);return JSON.parse(b)};
const c=gate.contracts(),full=gate.full(c),base=read('5.2/inventory/check-map'),extra=read('5.4/inventory/check-map'),refs=read('5.4/inventory/coverage-join');
A.equal(input['5.2/inventory/check-map'],refs.base);A.equal(input['5.4/inventory/check-map'],refs.supplement);
const all={...base.checks,...extra.checks},impact={},checks={},grants=read('5.4/ui/grants'),old=read('3.2/comparison');
A.equal(Object.keys(all).length,565);
A.deepEqual(Object.keys(all).concat(Object.keys(read('5.4/ui/supplement').checks)).sort(),Object.keys(full.checks).sort());
const legacy=read('5.4/ui/legacy-criteria'),replace=read('5.4/ui/replacements');
const bindings=read('5.4/ui/bindings'),executed=read('5.4/ui/executions');
A.equal(executed.grants,input['5.4/ui/grants']);A.equal(executed.errors.length,0);
const queued={...read('5.2/inventory/execution').queue,...read('5.4/inventory/execution').queue};
const byPath=Object.fromEntries(Object.entries(queued).map(([digest,q])=>[q.path,digest]));
A.equal(Object.keys(byPath).length,565);
for(const [id,r] of Object.entries(all)){
 A.equal(full.checks[id],r.criterion);
 const criteria=r.findings.map(i=>c.findings[i].consumer);
 const stage=Object.hasOwn(legacy,id)?'migrated entry point, assess residual assertions':r.risks&&Object.keys(r.risks).length?'controlled invocation review':'shared dependency review';
 const row=checks[id]={criterion:r.criterion,prior:r.work,current:fs.existsSync(id)?hash(fs.readFileSync(id)):null,criteria,stage,proof:'pending',groups:[...new Set([...r.historicalGroups,...r.nowGroups])],missing:r.missing};
 A(row.queue=byPath[id]);
 if(replace[id]){
   const item=replace[id];A.equal(item.current,row.current);
   row.proof={kind:'scoped replacement',scope:item.scope,open:item.outstanding,oldNegativeLines:item.negativeLines};
 }
 for(const t of criteria)(impact[t]??=[]).push(id);
}
const observed={},noted=(id,seat,phase,field,index)=>{
 const key=JSON.stringify([id,seat,phase]);if(!Object.hasOwn(full.entitlements,key))return;
 ((observed[key]??={})[field]??=[]).push(index);
};
for(const [i,r] of grants.runs.entries()){
 for(const id of Object.keys(r.profile)){
   noted(id,r.seat,r.phase,'profile',i);noted(id,r.seat,'resume','restoredProfile',i);
 }
 for(const {id} of r.matches){
   if(id==='move')continue; // An ordinary board step is not the psionic mode of the same name.
   noted(id,r.seat,r.phase,'offers',i);noted(id,r.seat,'resume','restoredOffers',i);
 }
}
for(const [i,r] of grants.executions.entries()){
 A.equal(r.before-r.paid,1);A(r.restored);
 noted(r.id,r.seat,r.phase,'paid',i);noted(r.id,r.seat,'resume','restoredCost',i);
}
const costs={},commands=new Set(),costsById={
 'bardic-inspiration':['bardic-inspiration',1], 'rage':['rage',1], 'step-of-the-wind':['ki',1], 'patient-defense':['ki',1], 'divine-sense':['divine-sense',1],
 'sacred-weapon':['channel-divinity',1], 'pug-brace':['moxie',1],
 'comforting-aura':['psi',2], 'exp-exaltation':['psi',1], 'soothing-presence':['psi',1],
 'psionic-blast':['psi',1], 'energy-beam':['psi',0]
};
for(const id of ['disguise-self','comprehend-languages','detect-magic','sanctuary','armor-of-agathys'])costsById[id]=['slot',1];
for(const [i,x] of executed.runs.entries()){
 const r=grants.runs[x.old];A.equal(r.before,x.head);A.notEqual(x.result,x.head);
 A(r.matches.some(m=>m.id===x.id&&m.choice===x.choice));A(x.restored&&x.staleRefused&&x.confirm);
 const [type,n]=costsById[x.id]??['no immediate pool debit',0];
 const expected=structuredClone(x.before);
 if(type==='slot'){A.match(x.confirm,/slot 1/i);expected.slots[0]-=n}
 else if(type!=='no immediate pool debit'){
   expected.resources[type]-=n;
   const label=['bardic-inspiration','divine-sense'].includes(type)?'use':type.replace('-',' ');
   A(x.confirm.toLowerCase().includes(n+' '+label));
 }
 A.deepEqual(x.after.resources,expected.resources);A.deepEqual(x.after.slots,expected.slots);
 if(x.phase==='exploration')A.equal(x.after.clock-x.before.clock,6);
 costs[i]={type,n,scope:'Immediate resource and slot debit. Turn use, deferred costs, effectiveness and visual targeting are separate.'};
 noted(x.id,x.seat,x.phase,'committed',i);noted(x.id,x.seat,'resume','cold',i);
 commands.add(x.phase+'/'+x.id);
}
A.deepEqual([...commands].sort(),[...new Set(grants.runs.flatMap(r=>r.matches.filter(m=>m.id!=='move').map(m=>r.phase+'/'+m.id)))].sort());
const group={},rows={},previous=Object.fromEntries(old.results.map(r=>[r.id,r]));
for(const [key,authority] of Object.entries(full.entitlements)){
 const [id,seat,phase]=JSON.parse(key),g=c.capability[id].group;
 const data=observed[key]||{},prior=previous[id];A.equal(prior.group,g);
 const stage=data.committed||data.cold?'commit and restore observed':data.paid||data.restoredCost?'cost and restore observed':data.offers||data.restoredOffers?'offer observed':data.profile||data.restoredProfile?'profile association':'unobserved';
 const bucket=group[g]??={authority,byPhase:{}},phaseCounts=bucket.byPhase[phase]??={};
 phaseCounts[stage]=(phaseCounts[stage]||0)+1;
 const binding=bindings.rows[id];A.equal(g,binding.id);
 rows[key]={authority,stage,kind:binding.kind,...data};
}
A.equal(Object.keys(rows).length,12244);
const owners=Object.fromEntries(Object.entries(c.contracts).map(([k,v])=>[k,v.interface]));
const summary={input,checks:Object.keys(checks).length,byImpact:Object.fromEntries(Object.entries(impact).map(([k,v])=>[k,v.length])),
 identities:Object.keys(c.capability).length,seatPhaseRows:Object.keys(rows).length,observations:Object.keys(observed).length,
 owners,group,bindings:bindings.counts,matchedGrantTables:bindings.matchingGrantTables,matchedPairs:bindings.defaults.length,costs,distinctCommands:commands.size,profiles:grants.runs.length,executions:grants.executions.length,errors:grants.errors,
 limits:'Scoped associations only. Conditional, unsupported, unobserved, and missing controls remain open until independent evidence. Explicit terminal defeat seed 7 excluded from living ally combat, exercised separately.'};
for(const [name,r] of Object.entries({'coverage':summary,'criteria':checks,'by-impact':impact,'entitlements':rows}))
 fs.writeFileSync(dest+name+'.json',JSON.stringify(r,null,name==='coverage'?2:0)+'\n');
console.log(summary.checks,summary.identities,summary.seatPhaseRows,summary.observations,summary.executions);
