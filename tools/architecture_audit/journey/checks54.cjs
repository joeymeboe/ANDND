'use strict';
// Explicit, narrow diagnostic invocations only. Never infer test success from a mapping.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const base='private/architecture-audit/5.4/inventory/',criteria=JSON.parse(fs.readFileSync(base+'../ui/criteria.json'));
const pin=p=>sha(fs.readFileSync(p)),result=base+'checks.json',candidate=JSON.parse(fs.readFileSync(base+'candidate.json'));
const cases={
 'offline-pack-worker':'Real VM installation matched edition, rules and generation. Corrupted bytes refused.',
 'offline-pack-install':'Cold install, abort, stale index, rehash, atomic activation and cold reopen on an offline Chromium origin.',
 'offline-runtime-inventory':'Native selectors and worker import graph checked, retired selector absent.',
 'offline-runtime-pins':'Source delta and original pins compared to the disposable desktop. Approved and unavailable lazy spell probes.',
 'offline-runtime':'Two synthetic spell paths compared desktop heads, projection, durable commit and cold receipt recovery.',
 'offline-sync-worker':'Real worker and temporary desktop exchanged serialized journal records and compared resume.',
 'quest-bundle':'Exact candidate in isolated directory checked for required markers, references and absence of retired names.',
 'snapshot-webview':'Held acknowledgement across cold app restore and phone play on a temporary IndexedDB origin.',
 'world75-journey-slots':'Linked slot identity, changed branches, corrupted primary, surviving previous copy, marker-only preservation and no automatic write.',
 'tunnel-recovery':'Synthetic tunnel event exercised the same position in both readers, pending decision and cold replay.',
 'house42-scenes':'Existing disposable A and B receipts checked by the current reader. Compared representative witnessed worker and desktop scenes at both widths.',
 'movement-ownership':'Checked current movement ownership, historical pin ancestry, compiler outputs and negative controls.',
 'local-first-journey':'Replayed authenticated QA prefix, held initial import, offline crossing, cold resume, queued upload and exact desktop reconciliation.',
 'floor-upgrade':'Replayed the original survey queue and cold-upgraded a checkpoint via the current reader, comparing the installed worker on signed inputs.',
 'loading-checkpoints':'Cold, cached and suffix replay counted in worker. Corrupted cache rejected.',
 'house42-reports':'Synthetic recovery, interrupted content transfers and authenticated receipts. No provider.',
 'local-first-phone':'Scheduler, interrupted resume, upgrade, offline use and fork protection.',
 'world73-sync':'Synthetic installation and in-memory desktop checked legacy transfer, failure and durable recovery.'
};
function join(){
 const checks={};
 for(const [name,observed] of Object.entries(cases)){
  const id='tests/'+name+'.cjs',proofFile=base+'proof-'+name+'.json';
  if(!fs.existsSync(proofFile))continue;
  const proof=JSON.parse(fs.readFileSync(proofFile));
  if(!proof.verified||proof.observed!==observed||proof.id!==id||proof.source!==pin(id)||
    proof.criterion!==criteria[id].criterion||!proof.logs?.length||proof.logs.some(l=>l.exit!==0))continue;
  checks[id]={criterion:proof.criterion,proofFile,proof:pin(proofFile),status:'passed',reason:observed};
 }
 fs.writeFileSync(result+'.'+process.pid,JSON.stringify(checks,null,2)+'\n');
 fs.renameSync(result+'.'+process.pid,result);
}
if(process.argv.length===2)join();
for(const name of process.argv.slice(2)){
 assert(Object.hasOwn(cases,name));
 for(const variable of ['PRIOR_RULES','STAGED_RULES','HOUSE41_HTML'])assert(!process.env[variable]);
 const id='tests/'+name+'.cjs',source=pin(id),criterion=criteria[id].criterion;
 const proofFile=base+'proof-'+name+'.json',logs=[];
 let dir=null;
 try{
  if(name==='quest-bundle'){
   const body=require('../../../game/build.cjs').assemble();
   assert.equal(sha(body),candidate.artifacts['ANDND-Play.html']);
   dir=fs.mkdtempSync('/tmp/andnd-check-');
   fs.mkdirSync(dir+'/game');fs.copyFileSync('game/build-imports.js',dir+'/game/build-imports.js');
   fs.writeFileSync(dir+'/ANDND-Play.html',body);
  }
  for(const args of name==='offline-runtime'?[[],['--recover']]:name==='movement-ownership'?[['--package']]:[[]]){
   const r=spawnSync(process.execPath,['--no-warnings',path.resolve(id),...args],{cwd:dir||process.cwd(),env:{...process.env,...name==='floor-upgrade'?{PHONE_READER:'1'}:{}},timeout:name==='house42-scenes'?900000:180000,encoding:'utf8'});
   if(r.status!==0){
    console.error(name,r.status,(r.stderr||'').split('\n').filter(l=>l.length<190).slice(0,7).join('\n'));
    process.exitCode=1;break;
   }
   logs.push({args,digest:sha(r.stdout),exit:r.status});
  }
  if(logs.length!==(name==='offline-runtime'?2:1))continue;
  assert.equal(pin(id),source);
  const proof={id,criterion,source,observed:cases[name],verified:true,logs,candidateAtRun:candidate.artifacts};
  fs.writeFileSync(proofFile,JSON.stringify(proof)+'\n');
  join();console.log(name,'verified');
 }finally{if(dir)fs.rmSync(dir,{recursive:true,force:true})}
}
