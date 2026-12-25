'use strict';
// Developer workflow only. Neither this module nor its review records ship.
const fs=require('node:fs'),path=require('node:path');
const {hash,check,key,records,evidence}=require('./policy.cjs');
const root=path.resolve(__dirname,'../../..');
const review='private/architecture-audit/';
const contract='b811cdd141f2e44a5859d97c0fcb8800bfcd40eb6cd88909002e5eb19e4638cb';
const extension='039ad55e4d92da4c9fe6467e659519eccaa6a4d3bd21ad3d874df48dced0463c';
const additions='ef1aea5a611b2439a6ab15561c8ab208a59510cd92e3dd4da451785abb477a34';
function read(name){
 const file=path.resolve(root,name);
 check(file.startsWith(root+path.sep)&&file===fs.realpathSync(file)&&
   fs.lstatSync(file).isFile()&&fs.lstatSync(file).nlink===1,'Unverified input '+name);
 return fs.readFileSync(file);
}
function contracts(){
 const b=read(review+'5.1/contracts.json');
 check(hash(b)===contract,'Shared gameplay contract changed. Independent review required.');
 const c=JSON.parse(b),supplement=read(review+'5.4/code/bell-requirements.json');
 check(hash(supplement)===extension,'Additional check requirements changed');
 const {base,checks,union}=JSON.parse(supplement);
 check(base===contract,'Additional check requirements belong to another contract');
 for(const [file,row] of Object.entries(checks)){
   check(!Object.hasOwn(c.checkFindings,file)&&file.startsWith('tests/')&&
     Array.isArray(row.findings)&&row.findings.length,'Invalid additional requirement');
   c.checkFindings[file]=row.findings;
 }
 check(Object.keys(c.checkFindings).length===union,'Incomplete additional check requirements');
 const a=read(review+'5.4/ui/supplement.json');
 check(hash(a)===additions,'Shared caller requirements changed');
 const extra=JSON.parse(a);
 for(const [file,row] of Object.entries(extra.checks)){
   check(!Object.hasOwn(c.checkFindings,file)&&file.startsWith('tests/')&&
     Array.isArray(row.findings)&&row.findings.length,'Invalid caller requirement');
   c.checkFindings[file]=row.findings;
 }
 check(Object.keys(c.checkFindings).length===extra.union,'Incomplete caller requirements');
 return c;
}
function sources(){
 const inputs={};
 function walk(name){
   for(const e of fs.readdirSync(path.join(root,name),{withFileTypes:true})){
     if(e.name==='node_modules'||e.name==='__pycache__'||e.name==='.git')continue;
     const rel=name+'/'+e.name;
     if(rel==='tools/architecture_audit/guidance/trust.json')continue;
     if(e.isDirectory())walk(rel);
     else if(/\.(?:[cm]?js|ts|css|html|java|kt|sh|py|json|xml|notes|c|cpp|wasm|svg|service)$/.test(rel)){
       check(e.isFile(),'Source alias '+rel);
       inputs[rel]=hash(read(rel));
     }
   }
 }
 for(const name of ['game','campaign','android','tools/handoffs','tools/architecture_audit/guidance','tools/release'])walk(name);
 return inputs;
}
function fingerprint(normalize){
 const inputs=sources(),c=contracts();
 for(const file of Object.keys(c.checkFindings)){
   if(file.startsWith('tests/')&&fs.existsSync(path.join(root,file)))inputs[file]=hash(read(file));
 }
 if(normalize)normalize(inputs);
 return hash(JSON.stringify([contract,Object.entries(inputs).sort()]));
}
function current(){return fingerprint()}
function full(c){
 return {entitlements:records(c),checks:Object.fromEntries(Object.entries(c.checkFindings).map(([id,x])=>[id,hash(JSON.stringify(x))])),
   journeys:Object.fromEntries(c.findings.map(r=>[r.id,hash(JSON.stringify(r))])),
   screens:Object.fromEntries([320,390].flatMap(w=>['arrival','outside','interior','combat','reaction','return','resume'].map(k=>[w+'/'+k,k])))};
}
function proof(pin,id){
 const b=read(review+'5.5/proofs/'+pin);
 if(hash(b)!==pin)return false;
 if(/^(320|390)\//.test(id))return b.length>64&&b.toString('ascii',12,16)==='IHDR'&&b.includes(Buffer.from('IDAT'))&&b.subarray(-12).toString('hex')==='0000000049454e44ae426082'&&b.readUInt32BE(0)===0x89504e47&&
   b.readUInt32BE(4)===0x0d0a1a0a&&b.readUInt32BE(16)===Number(id.split('/')[0])&&b.readUInt32BE(20)>b.readUInt32BE(16);
 const record=JSON.parse(b);
 return record.id===id&&record.observed!=null&&record.observed!==''&&record.verified===true;
}
function approval(stage,request,c){
 // No user-selectable path and no flag that authorizes promotion. The
 // coordinator records the accepted evidence digest after separate review.
 check(fs.existsSync(path.join(root,review+'5.5/decisions.json')),'No independent decision for '+stage);
 const index=JSON.parse(read(review+'5.5/decisions.json'));
 const k=stage==='handoff'?stage+'/'+request.task:stage;
 const decision=Object.hasOwn(index,k)&&index[k];
 check(decision&&key(decision.receipt)&&decision.contract===contract,'No independent decision for '+k);
 const trusted=JSON.parse(read('tools/architecture_audit/guidance/trust.json'));
 check(Object.hasOwn(trusted,k)&&trusted[k]===hash(JSON.stringify(decision)),'Unpinned independent decision');
 const bytes=read(review+'5.5/receipts/'+decision.receipt+'.json');
 check(hash(bytes)===decision.receipt,'Changed receipt');
 const report=JSON.parse(bytes),plan=decision.requirements;
 check(plan.scope===k&&plan.inputs===(stage==='handoff'?request.manifest:current()),'Stale review');
 check(Object.keys(plan.owners).length&&Object.keys(plan.checks).length,'Review omitted owners or checks');
 if(stage==='handoff'){
   check(request.writer===plan.author&&request.writer!==plan.reviewer,'Review belongs to another author');
   if(request.reviewer)check(request.reviewer===plan.reviewer,'Unexpected reviewer');
   check(request.proof===decision.handoffProof,'Stale handoff evidence');
 }else{
   if(['publish','package','select'].includes(stage)){
     Object.assign(plan,full(c));
   check(Object.keys(plan.owners).length===Object.keys(c.contracts).length&&
     Object.keys(c.contracts).every(name=>Object.hasOwn(plan.owners,name)),'Incomplete owner review');
   }
   if(stage==='package')check(key(plan.artifacts['ANDND-Play.html']),'Missing assembled client');
   if(stage==='publish'){
     check(/^ANDND-\d+(?:\.\d+){1,3}\.apk$/.test(request.file)&&key(request.sha)&&
       plan.artifacts[request.file]===request.sha,'Different signed package');
   }
   if(['select','stage','catalog','rollback'].includes(stage)){
     check(decision.selection===hash(JSON.stringify(request)),'Different deployment selection');
     if(stage==='select'){
       const prefix='private/zerotier44/'+request.to+'/';
       check(/^release[0-9]+[a-z]*$/.test(request.to)&&key(plan.artifacts[prefix+'campaign/session-zero44.cjs']),'Missing selected desktop');
       const walk=folder=>{
         for(const e of fs.readdirSync(path.join(root,folder),{withFileTypes:true})){
           if(folder===prefix&&e.name==='private')continue;
           const file=folder+e.name;
           if(e.isDirectory())walk(file+'/');
           else check(e.isFile()&&key(plan.artifacts[file]),'Unexpected desktop bytes');
         }
       };
       walk(prefix);
     }else if(stage==='catalog'||stage==='rollback')check(key(request.head),'Missing reviewed catalog revision');
   }
   for(const [name,pin] of Object.entries(plan.artifacts))
     check(key(pin)&&pin===hash(read(name)),'Changed output '+name);
 }
 evidence(plan,report,proof);
}
function requireGate(stage,request={}){
 const c=contracts();
 if(stage==='preflight')return;
 if(process.env.ANDND_AUDIT_53==='1'&&['assembly','worker'].includes(stage))return;
 check(['assembly','worker','handoff','stage','select','publish','package','catalog','rollback'].includes(stage),'Unknown approval route');
 // An enrolled playtest has its own release evidence. It cannot approve
 // general deployment, catalog changes, or completion of the architecture audit.
 const pins=JSON.parse(read('tools/architecture_audit/guidance/trust.json'));
 if(pins.enrolled&&['assembly','worker','stage','package','select','publish'].includes(stage)){
   const env={pins,read,root,fingerprint};
   if(pins.enrolled==='fe837e6cd1685fa932483a2f06bacca0565668f1e619d15a6db0083717a424d4'){
     const legacy=require('./movement161.cjs');
     legacy.verify(stage,request,env);
     return {catalog:legacy.catalog,to:JSON.parse(read('private/release161/review/build.json')).to};
   }
   return require('./release.cjs').verify(stage,request,env);
 }
 return approval(stage,request,c);
}
module.exports=Object.freeze({requireGate,full,contracts,current,read,root,fingerprint});
if(require.main===module){
 try{
   const stage=process.argv[2];
   requireGate(stage,['handoff','publish'].includes(stage)?JSON.parse(fs.readFileSync(0,'utf8')):{});
 }catch(e){console.error('Gameplay review required. '+e.message);process.exitCode=1}
}
