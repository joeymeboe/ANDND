'use strict';
// Run the real CLI, gate, source diff and signed inspector in a synthetic checkout.
// Mock only the fingerprint, gameplay validator and Android tools / payload reader.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const policy=require('../architecture_audit/guidance/release.cjs');
const {hash}=require('../architecture_audit/guidance/policy.cjs');
process.umask(0o077);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-review-v2-'));
function receiverRegression(){
 const id='campaign/session-zero44.cjs',from='release201a',prior='private/zerotier44/'+from+'/'+id;
 const source="path.resolve(__dirname,'../private/data')",deployed="path.resolve(__dirname,'../../../data')";
 const old={inventory:{[id]:hash(deployed)},inputs:{[id]:hash(source)}};
 const files={[prior]:deployed};
 const ctx=policy.context({read:file=>Buffer.from(files[file])});
 function verify(body,staged){
  files[id]=body;
  const catalog={inputs:{[id]:hash(body)},inventory:{[id]:hash(staged)}};
  const delta={changes:[id],files:catalog.inputs};
  ctx.readerChanges(202,from,old,catalog,delta);
  assert.throws(()=>ctx.automaticBuild({plan:{code:202},delta}),/Independent receiver review/);
 }
 verify(source+';update()',deployed+';update()');
 assert.throws(()=>verify(source+';'+source,deployed+';'+deployed),/receiver relocation/);
 assert.throws(()=>verify(source+';update()',deployed+';extra()'),/receiver relocation/);
}
function run(){
 receiverRegression();
 const unit='campaign/andnd-zerotier.service',feed='private/zerotier44/updates/';
 const put=(file,data)=>{
  const bytes=typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data);
  fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
  fs.writeFileSync(path.join(root,file),bytes);return hash(bytes);
 };
 const read=file=>fs.readFileSync(path.join(root,file));
 const json=file=>JSON.parse(read(file));
 const inputs=hash('source');
 const cli='tools/release/review.cjs',inspector='tools/release/signed.py',gate='tools/architecture_audit/guidance/gate.cjs';
 const copy=f=>put(f,fs.readFileSync(f));
 for(const file of [cli,inspector,'tools/release/prep-common.cjs','tools/release/delta.cjs',
  'tools/architecture_audit/guidance/release.cjs','tools/architecture_audit/guidance/policy.cjs',
  'campaign/offline/sync/common.cjs','android/build.sh'])copy(file);
 for(const dir of ['android/src','android/res'])fs.cpSync(dir,path.join(root,dir),{recursive:true});
 put(gate,`const fs=require('fs'),root=process.cwd(),read=f=>fs.readFileSync(f);
 module.exports={root,read,fingerprint:normalize=>{
 const f={'${unit}':'${hash('exec /release201a/main')}'};normalize(f);return '${inputs}'}};`);
 put('tools/release/collect.cjs',`exports.validate=(n,d,r)=>({summary:'fixture',movement:false,
 routine:r.kind==='known',files:['private/release'+n+'/auto/report.json']})`);
 put('tests/release-audit.py',`import hashlib,json
FILES=set()
DEX='classes.dex'
HTML='assets/ANDND-Play.html'
RES={'res'}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(ok,reason):
 if not ok:raise ValueError(reason)
def inspect(file,tools):
 n=int(file.stem.split('.')[-1])
 return (n,'0.'+str(n))
def payload(file):
 return {k:v.encode() for k,v in json.loads(file.read_bytes()).items()}
`);
 fs.mkdirSync(path.join(root,'game'));
 for(const id of [41,53])put('campaign/offline/runtime/reader'+id+'.json',{});
 const sources=Object.fromEntries(['campaign/offline/runtime/reader41.json','campaign/offline/runtime/reader53.json',
  'campaign/offline/sync/common.cjs'].map(f=>[f,hash(read(f))]));
 const scope={sources,reader53:{}};
 const runtime="(()=>{'use strict';})();";
 const workerText=runtime+'\n;\nconst loadingBuild="'+hash(runtime)+'"';
 const payload={'classes.dex':'dex',res:'icon','assets/ANDND-Play.html':'new','assets/house-worker.js':workerText};
 const priorData={...payload,'assets/ANDND-Play.html':'old'};
 const dir=policy.directory(202),prior=policy.directory(201);
 const from='release201a',to='release202a',author='worker';
 const approved=n=>({author,scope:'enrolled-'+n,approved:true,reviewer:'chat1',reason:'isolated fixture'});
 const predecessor=put('ANDND-0.201.apk',priorData),apk=put('ANDND-0.202.apk',payload);
 function marker(n,h,bytes){
  put(feed+'latest.json',{code:n,version:'0.'+n,bytes,sha256:h});
 }
 put(feed+predecessor+'.apk',priorData);
 put(feed+predecessor+'.installed',{code:201,sha256:predecessor});
 marker(201,predecessor,JSON.stringify(priorData).length);
 const manifest='android/AndroidManifest.xml';
 const xml=fs.readFileSync(manifest,'utf8').replace(/versionCode="\d+" android:versionName="0.\d+"/,'versionCode="202" android:versionName="0.202"');
 put(manifest,xml);
 const selected=put(unit,'exec /release201a/main');
 const inventory={'main.cjs':hash('reader')},desktop=hash(JSON.stringify(inventory));
 const html=put('ANDND-Play.html','new'),worker=hash(workerText),dex=hash('dex');
 const artifacts={'ANDND-Play.html':html,'house-worker.js':worker,desktop,generation:hash('pack'),runtime:hash(runtime)};
 const old={...artifacts,'ANDND-Play.html':hash('old')};
 const previous={currentFiles:70,priorFiles:69,desktopCompared:20,priorJournal:hash('journal')};
 const proofs={[prior+'delta.json']:put(prior+'delta.json',scope)};
 for(const [file,value] of [['desktop/candidate.json',{inventory,artifacts:old}],['desktop/check.json',previous]])
   proofs[prior+file]=put(prior+file,value);
 const build=put(prior+'review/build.json',{...approved(201),proofs,selected,to:from});
 const priorSigned=put(prior+'review/signed.json',{...approved(201),html:old['ANDND-Play.html'],desktop,worker,dex,build,apk:predecessor});
 const backup='private/recovery-146/barovia202pre/manifest.json';
 const plan={code:202,version:'0.202',prior:201,from,to,author,inputs,installed:201,installedSha:predecessor,predecessor,priorSigned,backup};
 const delta={...scope,artifacts,prior:old,files:{},changes:[],sourceChanges:[],inputs,plan:put(dir+'plan.json',plan)};
 put(dir+'delta.json',delta);
 put(dir+'desktop/candidate.json',{inventory,artifacts});
 put(dir+'desktop/check.json',{...previous,artifacts,files:1,retained:from,retainedFiles:70,retainedQueue:1,
  skipped:201,skippedQueue:1,skippedFiles:1,queuedToSynced:true,coldSynced:true,priorReaderInitialStamp:true});
 put(dir+'save/proof.json',{artifacts,html,worker,generation:artifacts.generation,journalGeneration:previous.priorJournal,
  sharedTraining:[['mystic',5],['pugilist',5]],verifiedCopies:2,queued:1,priorLogGroups:1,labels:['Enter Death House']});
 put(dir+'package.json',{negativeControls:2,packaged:{html,worker}});
 for(const p of [backup,'release',...['desktop.cjs','save.cjs','runner.py'].map(x=>'tools/release/'+x),
  'tests/quest-bundle.cjs','tests/movement-ownership.cjs','private/architecture-audit/5.4/inventory/failed-write.json',
  'private/architecture-audit/5.3/inventory/backlog.json','private/architecture-audit/5.4/checkpoint.json',
  'private/architecture-audit/5.4/journey-current/comparison.json'])put(p,'fixture');
 put('private/zerotier44/'+to+'/main.cjs','reader');
 const pins={enrolled:build,enrolledSigned:priorSigned};
 put(policy.trust,pins);
 const review=dir+'review/',report=dir+'auto/report.json';
 function execute(argv,error){
  const p=spawnSync(argv[0],argv.slice(1),{cwd:root,encoding:'utf8',env:{PATH:process.env.PATH,ANDROID_HOME:root}});
  if(p.error)throw p.error;
  if(error){assert.notEqual(p.status,0);assert.match(p.stderr,error)}
  else assert.equal(p.status,0,p.stderr);
 }
 const call=(...args)=>execute(['node',cli,'202',...args]);
 const refuse=(pattern,...args)=>execute(['node',cli,'202',...args],pattern);
 const draft=kind=>hash(read(review+kind+'.draft.json'));
 function prepare(kind,summary='fixture'){
  put(dir+'integration.json',{html,worker,summary,widths:[320,390],verified:true,restored:true,
   movement:false,zeroDelay:false,proofs:{[report]:put(report,{kind})}});
  call('build');
  return draft('build');
 }
 const novel=prepare('novel');
 refuse(/feature review/,'auto-build',novel);
 refuse(/Unbound/,'auto-build',prepare('known','wrong'));
 const sha=prepare('known');
 for(const reviewer of ['release-v2',' Chat1 '])assert.throws(()=>policy.decision({...approved(202),author:reviewer},202));
 refuse(/only/,'auto-build',sha,'manual');
 refuse(/Changed input/,'auto-build',hash('wrong'));
 put(manifest,xml+' ');refuse(/Native changes/,'auto-build',sha);put(manifest,xml);
 put('game/unseen.js','new');refuse(/source scope/,'auto-build',sha);fs.unlinkSync(path.join(root,'game/unseen.js'));
 assert.deepEqual(json(policy.trust),pins);
 for(const manual of [false,true]){
  if(manual){
   for(const file of ['build.json','signed.json'])fs.unlinkSync(path.join(root,review,file));
   put(policy.trust,pins);
   call('approve-build',prepare('novel'),'Independent inspection');
  }else{
   call('auto-build',sha);
   put(policy.trust,pins);call('auto-build',sha);call('auto-build',sha);
   refuse(/Existing decision differs/,'approve-build',sha,'conflict');
   put(report,{kind:'altered'});refuse(/Changed input/,'verify-build');put(report,{kind:'known'});
  }
  assert.equal(json(review+'build.json').reviewer,manual?'chat1':'release-v2');
  execute(['python3','-I','-B',inspector,'202']);
  const signed=draft('signed'),original=json(policy.trust);
  const file='ANDND-0.202.apk';
  put(file,{...payload,'classes.dex':'changed'});refuse(/bytecode/,'auto-signed',signed);
  put(file,JSON.stringify(payload)+' ');refuse(/Changed signed inspection/,'auto-signed',signed);
  put(file,payload);assert.deepEqual(json(policy.trust),original);
  call('auto-signed',signed);put(policy.trust,original);call('auto-signed',signed);
  call('auto-signed',signed);call('verify-signed');
  const next=policy.context({read}).baseline(202,json(policy.trust).enrolledSigned);
  // The fixture APK is JSON. Substitute only the archive extraction step.
  execute(['node','-e',`
   require('node:child_process').execFileSync=(command,[flag,file,key])=>{
    require('node:assert/strict').equal(command,'unzip');
    return Buffer.from(JSON.parse(require('fs').readFileSync(file))[key]);
   };
   require('./tools/release/prep-common.cjs').baseline(202,'${apk}','${json(policy.trust).enrolledSigned}');
  `]);
  assert.equal(next.signed.reviewer,'release-v2');assert.equal(next.signed.apk,apk);
 }
 console.log('PASS manual and automatic build, automatic signed inspection, next baseline, stale evidence, novel scope, native and package drift, conflicts and interrupted pins');
}
try{run()}finally{fs.rmSync(root,{recursive:true,force:true})}
