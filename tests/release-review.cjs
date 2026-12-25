'use strict';
// In-memory fixture with an isolated directory for the target inventory. No trust,
// feed, APK, reader, recovery or service writes outside the disposable folder.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const policy=require('../tools/architecture_audit/guidance/release.cjs');
const {hash}=require('../tools/architecture_audit/guidance/policy.cjs');
const {reviewedDraft}=require('../tools/release/review.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-review-'));
function run(){
 const files=new Map(),unit='campaign/andnd-zerotier.service',feed='private/zerotier44/updates/';
 const put=(file,data)=>{const bytes=Buffer.from(typeof data==='string'?data:JSON.stringify(data));files.set(file,bytes);return hash(bytes)};
 const read=file=>{assert(files.has(file),file);return files.get(file)};
 const inputs=hash('source'),pins={};
 const env={root,read,pins,fingerprint:normalize=>{
  const f={[unit]:hash(read(unit))};normalize(f);
  assert.equal(f[unit],hash('exec /release201a/main'));
  return inputs;
 }};
 const ctx=policy.context(env);
 const dir=policy.directory(202),prior=policy.directory(201);
 const from='release201a',to='release202a',author='worker';
 const approved=n=>({author,scope:'enrolled-'+n,approved:true,reviewer:'chat1',reason:'isolated fixture'});
 const predecessor=put('ANDND-0.201.apk','prior'),apk=put('ANDND-0.202.apk','next');
 function marker(n,h,bytes){
  put(feed+'latest.json',{code:n,version:'0.'+n,bytes,sha256:h});
 }
 put(feed+predecessor+'.apk','prior');
 put(feed+predecessor+'.installed',{code:201,sha256:predecessor});
 marker(201,predecessor,5);
 put('android/AndroidManifest.xml','package="io.joey.briarwick" android:versionCode="202" android:versionName="0.202"');
 const selected=put(unit,'exec /release201a/main');
 const inventory={'main.cjs':hash('reader')},desktop=hash(JSON.stringify(inventory));
 const html=put('ANDND-Play.html','new'),worker=hash('worker'),dex=hash('dex');
 const artifacts={'ANDND-Play.html':html,'house-worker.js':worker,desktop,generation:hash('pack'),runtime:hash('runtime')};
 const old={...artifacts,'ANDND-Play.html':hash('old')};
 const previous={currentFiles:70,priorFiles:69,desktopCompared:20,priorJournal:hash('journal')};
 const proofs={};
 for(const [file,value] of [['desktop/candidate.json',{inventory,artifacts:old}],['desktop/check.json',previous]])
   proofs[prior+file]=put(prior+file,value);
 const build=put(prior+'review/build.json',{...approved(201),proofs,selected,to:from});
 const priorSigned=put(prior+'review/signed.json',{...approved(201),html:old['ANDND-Play.html'],desktop,worker,dex,build,apk:predecessor});
 const backup='private/recovery-146/barovia202pre/manifest.json';
 const plan={code:202,version:'0.202',prior:201,from,to,author,inputs,installed:201,installedSha:predecessor,predecessor,priorSigned,backup};
 const delta={artifacts,prior:old,files:{},changes:[],sourceChanges:[],inputs,plan:put(dir+'plan.json',plan)};
 put(dir+'delta.json',delta);
 put(dir+'desktop/candidate.json',{inventory,artifacts});
 put(dir+'desktop/check.json',{...previous,artifacts,files:1,retained:from,retainedFiles:70,retainedQueue:1,
  skipped:201,skippedQueue:1,skippedFiles:1,queuedToSynced:true,coldSynced:true,priorReaderInitialStamp:true});
 put(dir+'save/proof.json',{artifacts,html,worker,generation:artifacts.generation,journalGeneration:previous.priorJournal,
  sharedTraining:[['mystic',5],['pugilist',5]],verifiedCopies:2,queued:1,priorLogGroups:1,labels:['Enter Death House']});
 put(dir+'package.json',{negativeControls:2,packaged:{html,worker}});
 const evidence=dir+'observed.log';
 put(dir+'integration.json',{html,worker,summary:'fixture',widths:[320,390],restored:true,verified:true,proofs:{[evidence]:put(evidence,'passed')}});
 for(const p of [backup,'release',...['prep-common.cjs','delta.cjs','desktop.cjs','save.cjs','review.cjs','signed.py','runner.py'].map(x=>'tools/release/'+x),
  'tests/release-audit.py','tests/quest-bundle.cjs','tests/movement-ownership.cjs','private/architecture-audit/5.4/inventory/failed-write.json',
  'private/architecture-audit/5.3/inventory/backlog.json','private/architecture-audit/5.4/checkpoint.json','private/architecture-audit/5.4/journey-current/comparison.json'])put(p,'fixture');
 const reconstruct=()=>ctx.reconstruct(202,priorSigned);
 put(dir+'plan.json',{...plan,prior:199});assert.throws(reconstruct,/transition/);
 put(dir+'plan.json',plan);
 assert.throws(()=>policy.decision({...approved(202),author:' Chat1 '},202),/Independent/);
 put(dir+'delta.json',{...delta,sourceChanges:['game/minimap.js']});assert.throws(reconstruct,/movement/);
 put(dir+'delta.json',delta);
 const {draft}=reconstruct();
 const draftFile=dir+'review/build.draft.json',sha=put(draftFile,draft);
 reviewedDraft(ctx,draftFile,sha,draft);
 assert.throws(()=>reviewedDraft(ctx,draftFile,hash('stale'),draft),/Changed input/);
 assert.throws(()=>reviewedDraft(ctx,draftFile,sha,{...draft,author:'other'}),/Draft differs/);
 pins.enrolled=put(dir+'review/build.json',{...draft,...approved(202)});
 const test=(stage,q={})=>policy.verify(stage,q,env);
 test('stage',{from,to});
 assert.throws(()=>test('stage',{from,to:'release203a'}));
 put(evidence,'changed');assert.throws(()=>test('build'),/Changed input/);put(evidence,'passed');
 const target='private/zerotier44/'+to+'/';
 fs.mkdirSync(path.join(root,target),{recursive:true});
 assert.throws(()=>test('package'),/Incomplete/);
 for(const id of ['main.cjs','extra.cjs']){
  fs.writeFileSync(path.join(root,target,id),'reader');put(target+id,'reader');
  if(id==='main.cjs')test('package');
 }
 assert.throws(()=>test('package'),/Unexpected desktop/);
 fs.unlinkSync(path.join(root,target,'extra.cjs'));
 assert.throws(()=>test('select',{from,to}),/signed.json/);
 pins.enrolledSigned=put(dir+'review/signed.json',{...approved(202),html,worker,desktop,dex,apk,previous:predecessor,build:pins.enrolled});
 test('select',{from,to});
 const publish=()=>test('publish',{file:'ANDND-0.202.apk',sha:apk});
 assert.throws(publish,/Different package/);
 put(unit,'exec /release202a/main');test('signed');publish();
 put(feed+apk+'.apk','next');marker(202,apk,4);publish();test('signed');
 marker(202,predecessor,4);assert.throws(publish,/Unexpected feed/);
 marker(202,apk,4);put('ANDND-0.202.apk','modified');assert.throws(publish,/Changed input/);
 console.log('PASS isolated decisions, transition, movement, changed proof, target, signed selection, publication, repeat and drift');
}
try{run()}finally{fs.rmSync(root,{recursive:true,force:true})}
