'use strict';
const fs=require('node:fs'),{spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),{hash}=require('./policy.cjs');
const dir='private/architecture-audit/5.4/ui/',prior=JSON.parse(fs.readFileSync(dir+'legacy-criteria.json'));
const plans={
 'tests/expedition.cjs':['author graph refusals, pending confirmation, paid psi and tamper refusal','retired Square-specific battle and settlement replay'],
 'tests/expedition-clock.cjs':['preview, movement, short and long rest, repeat waiting, stale history','obsolete interruption sequence and artificial event ties'],
 'tests/expedition-sweep.cjs':['four cold encounter starts across two classes','exhaustive batch and original encounter outcomes','--smoke'],
 'tests/expedition-handoff.cjs':['two processes, replay all four exact heads and reject stale edits','retired journal conversion','--resume'],
 'tests/parallel-pilots.cjs':['hatch audibility, passive checks, switch control and restore','specific historical NPC schedule and memory projection'],
 'tests/production-source/actor_outcomes.cjs':['public before/at/after and forged checkpoints','private outcomes, writer-specific monitors','--synthetic'],
 'tests/production-source/outcome-clock-writers.cjs':['public prefix integrity, mixed plays, stale verdict refusal','private cross-writer outcomes and retired clocks','--synthetic']
};
assert.deepEqual(Object.keys(prior).sort(),Object.keys(plans).sort());
const results={},checks={},criterion=JSON.parse(fs.readFileSync(dir+'criteria.json'));
const temp=fs.mkdtempSync('/tmp/andnd-shared54-');
function run(path,arg){
 const file=temp+'/out',fd=fs.openSync(file,'wx',0o600);
 let r;
 try{
  const opts={stdio:['ignore',fd,fd],timeout:90000};
  r=arg==='--resume'?spawnSync('bash',['-o','pipefail','-c','node tests/expedition-handoff.cjs --write | node tests/expedition-handoff.cjs --resume'],opts):spawnSync(process.execPath,[path,...(arg?[arg]:[])],opts);
 }finally{fs.closeSync(fd)}
 const text=fs.readFileSync(file,'utf8');fs.unlinkSync(file);
 assert.equal(r.status,0,path+' '+text.slice(-350));assert(text.trim(),path);
 console.log(path,'ok');
 return text.slice(-1200);
}
function receipt(id,arg,observed,reason){
 const source=hash(fs.readFileSync(id)),proofFile=dir+'check-'+hash(id)+'.json';
 const raw=JSON.stringify({id,source,arg,observed,verified:true,scope:'Individual public invocation only',open:reason});
 fs.writeFileSync(proofFile,raw);
 checks[id]={criterion:criterion[id].criterion,status:'open',source,proof:hash(raw),proofFile,reason};
}
for(const [id,[scope,outstanding,arg]] of Object.entries(plans)){
 const observed=run(id,arg);
 results[id]={...prior[id],current:hash(fs.readFileSync(id)),scope,outstanding,arg,observed,status:'shared cases executed, legacy equivalence open'};
 receipt(id,arg,observed,outstanding);
}
fs.writeFileSync(dir+'replacements.json',JSON.stringify(results,null,2));
for(const [name,reason] of Object.entries({
 regions:'legacy personal witness and distributed custody', 'regions-linked':'linked encounter play and portable restore',
 'room-layout':'fixture-dependent scene audit requires retained geometry adapter, original movement, fare and interruption',
 'production-routes':'actual conditional movement, transfer of fare, interrupted trip, portable authorization and restore',
 'lockhouse-geometry':'legacy cutaways and hotspot semantics against shared renderer',
 'linked-campaign':'multi-encounter state, prior encrypted restore and concurrent saves',
 'production-board40':'0.39 reader, historical map-specific transfer boundaries and mixed recovery'
})){
 const id='tests/'+name+'.cjs',arg=name==='production-board40'?'--shared':'--compiler-only';
 receipt(id,arg,run(id,arg),reason);
}
fs.rmdirSync(temp);
fs.writeFileSync(dir+'checks.json',JSON.stringify(checks,null,1));
