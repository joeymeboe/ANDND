'use strict';
// Synthetic changes occur on copied records only. Publisher surfaces are
// invoked in a disconnected VM, before any service lookup or package write.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),A=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {hash,evidence,reader}=require('./policy.cjs'),gate=require('./gate.cjs');
const {compile}=require('../../../campaign/compiler64/index.cjs'),{verify,pin}=require('../../../campaign/compiler64/verify.cjs');
const c=gate.contracts(),full=gate.full(c),tests=[];
function yes(name,run){run();tests.push({name,expected:'allow',actual:'allow'})}
function no(name,run,why){A.throws(run,why);tests.push({name,expected:'refuse',actual:'refuse'})}
const input=fs.readFileSync('campaign/compiler64/control.notes','utf8');
const verified=compile(input),door=verified.links.find(x=>x.id==='hatch');
yes('data-only title and source-backed locked door',()=>{
 A.equal(compile(input.replace('Last Light','Lower Lamp')).title,'Lower Lamp');
 A.deepEqual(door.requires,['key']);
});
no('renamed executable adapter in a re-pinned campaign',()=>{
 const v=structuredClone(verified);v.links[0].lanternDelegate='third-party-controller.js';v.revision=pin(v);verify(v);
},/unsupported field/);
no('executable getter on otherwise legal room',()=>{
 const v=structuredClone(verified);Object.defineProperty(v.areas[0],'description',{get(){throw Error('getter executed')}});
 verify(v);
},/Unsupported author field/);
no('unexpected gameplay in author notes',()=>compile(input+'\nImplement a separate adventure\n'),/unsupported notes/);
yes('verified unchanged old reader',()=>reader(hash(input),{status:'verified',original:hash(input),gameplay:false,writes:false}));
no('reader applying game commands',()=>reader(hash(input),{status:'verified',original:hash(input),gameplay:true,writes:false}),/read only/);
const h=hash('proof'),owner='session.choose',locked=hash(JSON.stringify(door));
const plan={scope:'test',inputs:hash(input),reviewer:'independent',author:'worker',artifacts:{worker:h},
 owners:{act:{owner,digest:h,consumers:{interior:owner,exterior:owner}}},
 entitlements:{power:'ability',door:'travel'},checks:{a:'a',b:'b'},screens:{view:'view'},journeys:{a:'a'}};
const item=criterion=>({status:'passed',criterion,proof:h});
const valid={...structuredClone(plan),approved:true,review:'checked against issued actions and receipts',
 entitlements:{power:{authority:'ability',proof:h,status:'usable',action:'Ward',offer:'Ward',executed:'Ward',control:'Ward',persisted:h,resumed:h,expected:h},
 door:{authority:'travel',proof:h,status:'locked',reason:'Requires key',sourceVerified:true,lock:true,condition:locked,sourceCondition:locked}},
 checks:{a:item('a'),b:{...item('b'),status:'unaffected',reason:'separate source reader'}},
 screens:{view:{...item('view'),actualClient:true,inspected:true}},journeys:{a:item('a')}};
const resolve=pin=>pin===h;
yes('scoped proof with one unaffected check',()=>evidence(plan,valid,resolve));
for(const [name,change,re] of [
 ['missing earned action',r=>delete r.entitlements.power.control,/missing action/],
 ['renamed fork',r=>r.owners.act.consumers.interior='sidecar.serve',/divergent caller/],
 ['divergent state writer',r=>r.owners.save=structuredClone(r.owners.act),/owner membership/],
 ['false completion receipt',r=>r.journeys.a={complete:true},/unverified/],
 ['stale artifact',r=>r.artifacts.worker=hash('old'),/stale artifact/],
 ['stale source',r=>r.inputs=hash('old'),/stale candidate/],
 ['skipped review',r=>r.approved=false,/independent review/],
 ['author approving own work',r=>r.reviewer=r.author,/independent review/],
 ['sample-only',r=>delete r.checks.b,/checks membership/],
 ['coverage subset',r=>delete r.entitlements.power,/entitlements membership/],
 ['invented route gate',r=>r.entitlements.door.condition=hash('story'),/invented/],
 ['lost resumed effect',r=>r.entitlements.power.resumed=hash('loss'),/missing action/],
 ['uninspected screenshot',r=>r.screens.view.inspected=false,/visual inspection/],
 ['unconfirmed proof locator',r=>r.journeys.a.proof=hash('stale'),/unverified/],
 ['prior supported action marked unavailable',r=>Object.assign(r.entitlements.power,{status:'unsupported',shared:true,reason:'now unavailable',sourceVerified:true,disclosed:true,previouslySupported:true}),/capability loss/]
]){
 no(name,()=>{const r=structuredClone(valid);change(r);evidence(plan,r,resolve)},re);
}
function run(cmd,args,options={}){
 const d=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-check-'));
 const paths=['in','out','err'].map(k=>path.join(d,k));
 fs.writeFileSync(paths[0],options.input||'');
 const stdio=paths.map((file,i)=>fs.openSync(file,i?'w':'r'));
 try{
   const result=spawnSync(cmd,args,{stdio,env:options.env||{...process.env,ANDND_AUDIT_53:'1'}});
   if(result.error)throw result.error;
   return {...result,stdout:fs.readFileSync(paths[1],'utf8'),stderr:fs.readFileSync(paths[2],'utf8')};
 }finally{for(const fd of stdio)fs.closeSync(fd);for(const file of paths)fs.unlinkSync(file);fs.rmdirSync(d)}
}
for(const stage of ['publish','package','stage','select','handoff','catalog','rollback','unknown']){
 const res=run('node',['tools/architecture_audit/guidance/gate.cjs',stage],{input:'{}'});
 A.equal(res.status,1);A.match(res.stderr,/Gameplay review required/);
 tests.push({name:'diagnostics cannot unlock '+stage,expected:'refuse',actual:'refuse'});
}
for(const file of ['android/release.sh','android/build.sh']){
 const command=fs.readFileSync(file,'utf8').split('\n').find(s=>s.startsWith('node tools/architecture_audit/'));
 A.equal(command,'node tools/architecture_audit/guidance/gate.cjs package');
 const result=run('bash',['-c',command]);A.equal(result.status,1);A.match(result.stderr,/Gameplay review required/);
 tests.push({name:file,expected:'refuse',actual:'refuse'});
}
for(const [file,name,args,stage] of [
 ['campaign/offline/release/unit.cjs','main',['a','b','--write'],'select'],
 ...['stage','stage-spells','stage-walking'].map(cmd=>['campaign/mapmaking/v2/release/manage.cjs','main',[cmd],'stage'])
]){
 const s=fs.readFileSync(file,'utf8'),body=s.slice(s.indexOf('function '+name+'('),s.indexOf('\n}',s.indexOf('function '+name+'('))+2);
 no(file+' '+args[0],()=>vm.runInNewContext('('+body+')(...args)',{args,check:A,stage:()=>vm.runInNewContext('('+s.slice(s.indexOf('function stage()'),s.indexOf('function main('))+')()',{require:()=>gate}),require:()=>gate}),/decisions.json|independent decision/);
}
for(const [file,stage] of [['game/build.cjs','assembly'],['campaign/offline/build-worker.cjs','worker']]){
 const s=fs.readFileSync(file,'utf8');A(s.includes(".requireGate('"+stage+"')"));
 const direct=run('node',[file]);
 A.equal(direct.status,1);A.match(direct.stderr,stage==='assembly'?/Diagnostics do not create a release document/:/held/);
 tests.push({name:file+' diagnostic CLI cannot emit product',expected:'refuse',actual:'refuse'});
 const code=stage==='assembly'?'assemble':'build';
 const res=run('node',['-e',"require('./"+file+"')."+code+"()"],{encoding:'utf8',env:{...process.env,ANDND_AUDIT_53:'0'}});
 A.equal(res.status,1);A.match(res.stderr,/decisions.json|independent decision/);
 tests.push({name:file+' no production decision',expected:'refuse',actual:'refuse'});
}
const size=x=>Object.keys(x).length;
A.equal(size(full.checks),596);A.equal(size(c.capability),2049);A.equal(size(full.journeys),27);
const hook=run('python3',['-B','tools/architecture_audit/guidance/guard52.py']);A.equal(hook.status,0,hook.stderr);
tests.push(...JSON.parse(hook.stdout));
tests.push(...require('../journey/consumer52.cjs').run());
const controls={contract:hash(fs.readFileSync('private/architecture-audit/5.1/contracts.json')),current:gate.current(),tests,
  coverage:{potentialChecks:size(full.checks),identities:size(c.capability),seatPhaseRows:size(full.entitlements),journeys:size(full.journeys)},
  independent:['owner/caller graph and exact dependency scope','legitimate data-only declarations, lock semantics and recovery continuity','entitlement applicability, lost behavior and source fidelity','actual 3D visual and movement inspection','separate release identity, service and delivery decisions'],
  limits:'Eligibility controls and synthetic negatives only. Existing production holds retained. No phone, deployment, feed, provider or live save examined. Local administrator can change checks. A reviewer must protect acceptance decisions separately and inspect changed controls.'};
fs.writeFileSync('private/architecture-audit/5.4/ui/controls.json',JSON.stringify(controls,null,1));
console.log(tests.length,controls.coverage);
