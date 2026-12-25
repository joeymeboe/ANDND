'use strict';
// An enrolled UI update keeps the exact deployed service, desktop, worker,
// content and native program. There is no stage or select route here.
const fs=require('node:fs'),path=require('node:path');
const {hash,check,key}=require('./policy.cjs');
const version=158,previous=version-1,base='private/release157/',dir='private/release'+version+'/';
const retained='release157a';
const signedPin='e6f6493c469a4f662d68b47bda37f14e3e900f064079038170911b9e270c45b4';
const integrated=dir+'integration.json',catalog=dir+'desktop/candidate.json';
const required=[catalog,integrated,'private/recovery-146/barovia'+version+'pre/manifest.json',
 'tools/release'+version+'/review.cjs','tools/release'+version+'/signed.py',
 'tests/release-audit.py','tests/quest-bundle.cjs','tests/movement-ownership.cjs'];
function pinned(read,file,digest){
 const bytes=read(file);
 check(key(digest)&&hash(bytes)===digest,'Changed reviewed input '+file);
 return bytes;
}
function decision(read,name,pin,code){
 const record=JSON.parse(pinned(read,'private/release'+code+'/review/'+name+'.json',pin));
 check(record.approved===true&&record.scope==='enrolled-'+code&&record.reviewer==='chat1'&&
  record.author&&record.author!==record.reviewer&&record.reason,'Missing independent review');
 return record;
}
function unchanged({root,read},candidate){
 const signed=decision(read,'signed',signedPin,previous),plan=decision(read,'build',signed.build,previous);
 check(signed.html===plan.html&&signed.worker===plan.worker&&plan.to===retained&&
  plan.selected===hash(read('campaign/andnd-zerotier.service')),'Selected reader changed');
 const prior=p=>JSON.parse(pinned(read,p,plan.proofs[p]));
 const old=prior(base+'desktop/candidate.json'),proof=prior(base+'desktop/check.json'),save=prior(plan.checkedSave);
 check(signed.desktop===old.artifacts.desktop&&signed.worker===old.artifacts['house-worker.js']&&
  save.html===signed.html&&save.worker===signed.worker&&save.generation===old.artifacts.generation&&
  save.journalGeneration===proof.priorJournal&&save.verifiedCopies===2&&save.queued>0&&
  save.priorLogGroups>0&&save.labels.includes('Enter Death House')&&proof.queuedToSynced&&
  proof.coldSynced&&proof.priorReaderInitialStamp&&proof.retainedQueue>0&&proof.retainedFiles===70&&
  proof.priorFiles===69&&proof.currentFiles===70&&proof.desktopCompared===20,'Missing retained recovery evidence');
 check(candidate.ui.prior===signed.html,'Unexpected prior client');
 for(const file of ['game/minimap.js','game/combat-overlay.js'])pinned(read,file,candidate.ui.sources[file]);
 const artifacts=candidate.artifacts;
 for(const k of ['desktop','generation','runtime','house-worker.js']){
  check(key(artifacts[k])&&artifacts[k]===old.artifacts[k]&&proof.artifacts[k]===artifacts[k],
   'UI-only update changed '+k);
 }
 check(hash(JSON.stringify(candidate.inventory))===signed.desktop,'Different candidate inventory');
 const target='private/zerotier44/'+retained+'/';
 let files=0;
 function walk(folder){
  const full=path.resolve(root,target,folder);
  const stat=fs.lstatSync(full);
  check(fs.realpathSync(full)===full&&stat.isDirectory()&&stat.uid===process.getuid()&&!(stat.mode&0o077),'Reader directory changed');
  for(const e of fs.readdirSync(full,{withFileTypes:true})){
   const name=folder+e.name;
   if(e.isDirectory()){walk(name+'/');continue}
   const meta=fs.lstatSync(path.join(full,e.name));
   check(e.isFile()&&meta.uid===process.getuid()&&!(meta.mode&0o077)&&meta.nlink===1&&
    Object.hasOwn(candidate.inventory,name),'Unexpected reader file '+name);
   pinned(read,target+name,candidate.inventory[name]);files++;
  }
 }
 walk('');
 check(files===proof.files&&files===Object.keys(candidate.inventory).length,'Incomplete retained desktop');
 return {signed,files};
}
function integration(read,artifacts){
 const report=JSON.parse(read(integrated));
 check(report.html===artifacts['ANDND-Play.html']&&report.worker===artifacts['house-worker.js']&&
  report.snapping===true&&report.restored===true&&[320,390].every(w=>report.widths.includes(w))&&
  Object.keys(report.proofs).length,'Missing current browser evidence');
 for(const [file,h] of Object.entries(report.proofs))pinned(read,file,h);
}
function verify(stage,q,ctx){
 const {read,pins,fingerprint}=ctx;
 check(['assembly','worker','package','publish'].includes(stage),'No desktop changes on a UI update');
 const plan=decision(read,'build',pins.enrolled,version);
 check(read('android/AndroidManifest.xml').toString().includes(
  'package="io.joey.briarwick" android:versionCode="'+version+'" android:versionName="0.'+version+'"'),'Different app identity');
 check(plan.inputs===fingerprint(),'Changed reviewed sources');
 for(const file of required)check(key(plan.proofs[file]),'Missing proof '+file);
 for(const [file,h] of Object.entries(plan.proofs))pinned(read,file,h);
 const candidate=JSON.parse(read(catalog)),{signed}=unchanged(ctx,candidate);
 check(plan.predecessor===signed.apk&&plan.retained===retained&&plan.html===candidate.artifacts['ANDND-Play.html']&&
  key(plan.html)&&plan.worker===signed.worker&&plan.desktop===signed.desktop,'Unreviewed update');
 integration(read,candidate.artifacts);
 if(stage==='package'||stage==='publish')pinned(read,'ANDND-Play.html',plan.html);
 if(stage==='publish'){
  const next=decision(read,'signed',pins.enrolledSigned,version);
  const file='ANDND-0.'+version+'.apk';
  check(next.build===pins.enrolled&&next.html===plan.html&&next.worker===signed.worker&&next.desktop===signed.desktop&&
   next.dex===signed.dex&&next.previous===signed.apk&&q.file===file&&q.sha===next.apk,'Different signed package');
  pinned(read,file,next.apk);
  const current=JSON.parse(read('private/zerotier44/updates/latest.json'));
  check((current.code===previous&&current.sha256===signed.apk)||(current.code===version&&current.sha256===next.apk),
   'Feed changed during review');
 }
}
module.exports={verify,unchanged,integration,version,previous,retained,dir,catalog,required};
