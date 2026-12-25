'use strict';
// Reconstruct the decision from recorded evidence on every protected operation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {hash,key,check}=require('./policy.cjs');
const receiver='campaign/session-zero44.cjs';
const unit='campaign/andnd-zerotier.service',feed='private/zerotier44/updates/';
const trust='tools/architecture_audit/guidance/trust.json';
const directory=n=>'private/release'+n+'/';
const apk=n=>'ANDND-0.'+n+'.apk';
const movement=d=>[...Object.keys(d.files),...d.changes,...(d.sourceChanges??[])].some(p=>
 /movement|minimap|waypoint|route|travel|walk|crossings|continuous-space|connected-floors|house-offline|offline\/worker|room-|camera|orbit|journey|pathfind|gesture/i.test(p));
function identity(n){
 check(Number.isSafeInteger(n)&&n>0,'Invalid version');
 return {code:n,version:'0.'+n};
}
const machine='release-v2';
const reasons={
 build:'Routine release evidence, source scope and recovery verified.',
 signed:'Signed package, native baseline and approved assets verified.'
};
function independent(author){
 return typeof author==='string'&&author.trim()&&!['chat1',machine].includes(author.trim().toLowerCase());
}
function decision(d,n){
 const kind=Object.hasOwn(d,'build')?'signed':'build';
 const automatic=n>165&&n!==167&&d.reviewer===machine&&d.reason===reasons[kind]&&
  (kind==='signed'?key(d.build):key(d.proofs?.[directory(n)+'integration.json']));
 check(d.scope==='enrolled-'+n&&d.approved===true&&(d.reviewer==='chat1'||automatic)&&
  typeof d.reason==='string'&&d.reason.trim()&&independent(d.author),'Independent review missing');
 return d;
}
// Normalize to 165 so the historical tree pin remains byte-for-byte unchanged.
const bridgeTree='a42587a023040d16bc044c834b73ad5a9c3b26af2f0ae65668998a72279e0e19';
const diagnosticsTree='a52c79399a54af23ea642d95733ef2caf74991a01908fda98d76ba0f18158b02';
function nativeBaseline(n,read){
 check(n>165&&n!==167,'Native transition requires manual review');
 checkTree(n,read,n>167?diagnosticsTree:bridgeTree);
}
function checkTree(n,read,expected){
 const files=['AndroidManifest.xml','build.sh'];
 for(const dir of ['src','res']){
  for(const e of fs.readdirSync('android/'+dir,{recursive:true,withFileTypes:true})){
   if(e.isDirectory())continue;
   check(e.isFile(),'Unexpected native entry');
   files.push(path.relative('android',path.join(e.parentPath,e.name)));
  }
 }
 const entries=files.sort().map(file=>{
  let bytes=read('android/'+file);
  if(file==='AndroidManifest.xml')bytes=bytes.toString().replace(
   'android:versionCode="'+n+'" android:versionName="0.'+n+'"',
   'android:versionCode="165" android:versionName="0.165"');
  return [file,hash(bytes)];
 });
 check(hash(JSON.stringify(entries))===expected,
  'Native changes require manual review');
}
function context({read,root,fingerprint}){
 const pin=file=>hash(read(file));
 function pinned(file,expected){
  const bytes=read(file);
  check(key(expected)&&hash(bytes)===expected,'Changed input '+file);
  return bytes;
 }
 const json=(file,h)=>JSON.parse(pinned(file,h));
 function baseline(n,digest){
  const dir=directory(n);
  const signed=decision(json(dir+'review/signed.json',digest),n);
  const build=decision(json(dir+'review/build.json',signed.build),n);
  const proof=name=>json(dir+name,build.proofs[dir+name]);
  const old=proof('desktop/candidate.json'),desktop=proof('desktop/check.json');
  check(signed.html===old.artifacts['ANDND-Play.html']&&signed.worker===old.artifacts['house-worker.js']&&
   signed.desktop===old.artifacts.desktop&&signed.desktop===hash(JSON.stringify(old.inventory))&&
   key(signed.dex)&&key(signed.apk),'Invalid prior inventory');
  return {signed,build,old,desktop};
 }
 function readerChanges(n,from,old,catalog,delta){
  const {inventory}=catalog,{changes}=delta;
  for(const k of changes){
   if(n>=165&&k===receiver){
    // candidate.cjs staged() relocates exactly one private root in the receiver.
    // Reconcile both source hashes with their deployed bytes, reversibly.
    const source="path.resolve(__dirname,'../private",target="path.resolve(__dirname,'../../..";
    const priorBody=pinned('private/zerotier44/'+from+'/'+k,old.inventory[k]).toString();
    const body=pinned(k,catalog.inputs[k]).toString();
    check(priorBody.split(target).length===2&&!priorBody.includes(source)&&
     hash(priorBody.replace(target,source))===old.inputs[k]&&
     body.split(source).length===2&&!body.includes(target)&&delta.files[k]===catalog.inputs[k]&&
     hash(body.replace(source,target))===inventory[k],'Unreviewed receiver relocation');
   }else check(delta.files[k]===inventory[k]&&key(inventory[k]),'Unreviewed reader change '+k);
  }
 }
 function reconstruct(n,priorSigned,approvedBuild=null){
  const dir=directory(n),proofs={};
  const add=file=>proofs[file]=pin(file);
  const proof=name=>json(dir+name,add(dir+name));
  const plan=proof('plan.json');
  const {from,to,prior,installed,installedSha,predecessor,backup,author}=plan;
  check(plan.code===n&&plan.version===identity(n).version&&prior===n-1&&
    Number.isSafeInteger(installed)&&installed>0&&installed<=prior&&
    from==='release'+prior+'a'&&to==='release'+n+'a'&&plan.priorSigned===priorSigned&&
    backup==='private/recovery-146/barovia'+n+'pre/manifest.json','Unexpected release transition');
  const man=read('android/AndroidManifest.xml').toString();
  check(man.includes('package="io.joey.briarwick" android:versionCode="'+n+'" android:versionName="0.'+n+'"'),'Different app identity');
  const {signed,build,old,desktop:previous}=baseline(prior,priorSigned);
  check(signed.apk===predecessor&&build.to===from,'Different predecessor');
  pinned(apk(prior),predecessor);
  pinned(apk(installed),installedSha);
  const receipt=JSON.parse(read(feed+installedSha+'.installed'));
  assert.deepEqual(receipt,{code:installed,sha256:installedSha});
  check(installed!==prior||installedSha===predecessor,'Different installed APK');
  const raw=read(unit).toString();
  const before=raw.replace('/'+to+'/','/'+from+'/');
  const after=before.replace('/'+from+'/','/'+to+'/');
  check(hash(before)===build.selected&&before.split('/'+from+'/').length===2&&
    (raw===before||raw===after),'Unapproved service definition');
  const inputs=fingerprint(files=>{
   check(files[unit]===hash(raw),'Changed service');
   files[unit]=hash(before);
  });
  const delta=proof('delta.json'),desktop=proof('desktop/check.json'),catalog=proof('desktop/candidate.json');
  const map=catalog.artifacts,{inventory}=catalog;
  check(plan.inputs===inputs&&delta.inputs===inputs&&delta.plan===proofs[dir+'plan.json'],'Stale delta');
  assert.deepEqual(delta.prior,old.artifacts);
  assert.deepEqual(delta.artifacts,map);
  assert.deepEqual(desktop.artifacts,map);
  for(const k of ['desktop','generation','runtime','house-worker.js','ANDND-Play.html'])check(key(map[k]),'Missing artifact '+k);
  check(map.generation===old.artifacts.generation&&map.desktop===hash(JSON.stringify(inventory)),'Different pack or inventory');
  assert.deepEqual(Object.keys(old.inventory),Object.keys(inventory));
  const changes=Object.keys(inventory).filter(k=>inventory[k]!==old.inventory[k]);
  assert.deepEqual(changes,delta.changes);
  readerChanges(n,from,old,catalog,delta);
  for(const [file,h] of Object.entries(delta.files)){
   if(h!==null)pinned(file,h);
   else check(/^(game|campaign)\//.test(file)&&path.normalize(file)===file&&
    !fs.lstatSync(path.join(root,file),{throwIfNoEntry:false}),'Removed source is present');
  }
  check(desktop.queuedToSynced===true&&desktop.coldSynced===true&&desktop.priorReaderInitialStamp===true&&
   desktop.retained===from&&desktop.retainedFiles===previous.currentFiles&&desktop.retainedQueue>0&&
   desktop.skipped===installed&&desktop.skippedQueue>0&&desktop.skippedFiles===Object.keys(old.inventory).length&&desktop.priorFiles===previous.priorFiles&&
   desktop.currentFiles===previous.currentFiles&&desktop.desktopCompared===previous.desktopCompared&&
   desktop.priorJournal===previous.priorJournal&&desktop.files===Object.keys(inventory).length,'Reader upgrade unverified');
  const html=map['ANDND-Play.html'],worker=map['house-worker.js'];
  const pkg=proof('package.json'),journey=proof('integration.json'),saved=proof('save/proof.json');
  check(pkg.negativeControls>=2&&pkg.packaged.html===html&&pkg.packaged.worker===worker,'Unverified package');
  check(journey.html===html&&journey.worker===worker&&journey.restored===true&&journey.verified===true&&
   typeof journey.summary==='string'&&journey.summary.trim()&&[320,390].every(w=>journey.widths.includes(w))&&
   Object.keys(journey.proofs).length&&(!movement(delta)||(journey.zeroDelay===true&&journey.movement===true)),
   'Missing feature, restoration or movement evidence');
  for(const [file,h] of Object.entries(journey.proofs)){
   check((file.startsWith(dir)||file.startsWith('tests/')||file.startsWith('evidence/'))&&
    path.normalize(file)===file,'Invalid feature evidence path');
   pinned(file,h);
  }
  assert.deepEqual(saved.artifacts,map);
  assert.deepEqual(saved.sharedTraining,[['mystic',5],['pugilist',5]]);
  check(saved.html===html&&saved.worker===worker&&saved.generation===map.generation&&
   saved.journalGeneration===desktop.priorJournal&&saved.verifiedCopies===2&&saved.queued>0&&
   saved.priorLogGroups>0&&saved.labels.includes('Enter Death House'),'Different save upgrade');
  for(const file of [backup,'release',...['prep-common.cjs','delta.cjs','desktop.cjs','save.cjs','review.cjs','signed.py','runner.py'].map(p=>'tools/release/'+p),
    'tests/release-audit.py','tests/quest-bundle.cjs','tests/movement-ownership.cjs',
    'private/architecture-audit/5.4/inventory/failed-write.json','private/architecture-audit/5.3/inventory/backlog.json',
    'private/architecture-audit/5.4/checkpoint.json','private/architecture-audit/5.4/journey-current/comparison.json'])add(file);
  if(movement(delta))for(const name of ['tests/open-world-journey.cjs','tests/open-world-restore.cjs'])add(name);
  const draft={scope:'enrolled-'+n,author,approved:false,reviewer:null,reason:null,
   predecessor,priorSigned,from,to,before:hash(before),selected:hash(after),html,worker,
   checkedSave:dir+'save/proof.json',proofs,inputs};
  if(n===165||n===167){
   if(n===167){
    checkTree(n,read,diagnosticsTree);
    checkTree(n,file=>read(file.replace('android/src/io/joey/briarwick/',
     'private/diagnostics73/native/prior/')),bridgeTree);
   }
   // Draft and build approval independently replay both native compilations.
   const native=proof('native/receipt.json');
   check(native.code===n&&native.previous===signed.dex&&key(native.dex)&&
    native.dex!==signed.dex&&key(native.target),'Invalid native transition');
   assert.deepEqual(native.changed,['AndndPerf.java','MainActivity.java',n===165?'ZeroLink.java':'UpdatePanel.java']);
   for(const [file,h] of Object.entries(native.inputs)){
    if(!path.isAbsolute(file))check(add(file)===h,'Changed native input '+file);
   }
   if(!approvedBuild){
    const rebuilt=require('node:child_process').execFileSync('python3',
     ['-I','-B','tools/release/native'+n+'.py'],{cwd:root});
    assert.deepEqual(JSON.parse(rebuilt),native,'Different native rebuild');
   }
   draft.nativeDex=native.dex;
  }
  check(independent(author),'Independent author required');
  return {draft,plan,catalog,delta,journey,selected:raw===after,last:signed};
 }
 function automaticBuild({draft,plan,delta,journey}){
  const n=plan.code,report=directory(n)+'auto/report.json';
  check(!delta.changes.includes(receiver)&&!Object.hasOwn(delta.files,receiver),'Independent receiver review required');
  const result=require('../../release/collect.cjs').validate(n,delta,json(report,journey.proofs[report]));
  check(result.routine===true&&result.movement===movement(delta)&&Array.isArray(result.files)&&result.files.includes(report),
   'Independent feature review required');
  const names=[...result.files];
  if(movement(delta))names.push('tests/open-world-journey.cjs','tests/open-world-restore.cjs');
  const proofs=Object.fromEntries(names.map(file=>[file,pin(file)]));
  assert.deepEqual(journey,{html:draft.html,worker:draft.worker,widths:[320,390],summary:result.summary,
   restored:true,verified:true,movement:result.movement,zeroDelay:result.movement,proofs},'Unbound integration evidence');
 }
 function target(to,inventory){
  const prefix='private/zerotier44/'+to+'/';
  const seen=new Set();
  function walk(dir){
   for(const e of fs.readdirSync(path.join(root,prefix,dir),{withFileTypes:true})){
    const id=dir+e.name;
    if(e.isDirectory()){walk(id+'/');continue}
    check(e.isFile()&&Object.hasOwn(inventory,id),'Unexpected desktop entry '+id);
    pinned(prefix+id,inventory[id]);seen.add(id);
   }
  }
  walk('');
  check(seen.size===Object.keys(inventory).length,'Incomplete desktop');
 }
 function feedCheck(plan,approved){
  const m=JSON.parse(read(feed+'latest.json'));
  const sha=m.code===plan.prior?plan.predecessor:m.code===plan.code?approved:null;
  check(key(sha)&&m.sha256===sha&&m.version===identity(m.code).version&&
   pinned(feed+sha+'.apk',sha).length===m.bytes,'Unexpected feed');
 }
 return {readerChanges,automaticBuild,reconstruct,target,feedCheck,pinned,json,baseline};
}
function verify(stage,q,env){
 const {pins,read}=env;
 const n=Number(read('android/AndroidManifest.xml').toString().match(/android:versionCode="(\d+)"/)?.[1]);
 identity(n);
 const dir=directory(n),ctx=context(env);
 const build=decision(ctx.json(dir+'review/build.json',pins.enrolled),n);
 const current=ctx.reconstruct(n,build.priorSigned,build);
 const {draft,plan,catalog,selected,last}=current;
 assert.deepEqual(build,{...draft,approved:true,reviewer:build.reviewer,reason:build.reason});
 if(build.reviewer===machine){
  nativeBaseline(n,read);
  ctx.automaticBuild(current);
 }
 const {from,to}=build;
 if(['stage','select'].includes(stage)){
  check(!selected,'Reader already selected');
  assert.deepEqual(q,{from,to});
 }
 if(['package','select','publish','signed'].includes(stage)){
  ctx.pinned('ANDND-Play.html',build.html);
  ctx.target(to,catalog.inventory);
 }
 let signed;
 if(['select','publish','signed'].includes(stage)){
  signed=decision(ctx.json(dir+'review/signed.json',pins.enrolledSigned),n);
  if(signed.reviewer===machine)nativeBaseline(n,read);
  check(signed.author===build.author&&signed.build===pins.enrolled&&signed.html===build.html&&
   signed.worker===build.worker&&signed.desktop===catalog.artifacts.desktop&&signed.dex===(n===165||n===167?build.nativeDex:last.dex)&&
   signed.previous===build.predecessor,'Different signing review');
  ctx.pinned(apk(n),signed.apk);
  if(stage==='publish')check(selected&&q.file===apk(n)&&q.sha===signed.apk,'Different package or desktop');
 }
 if(['select','publish','signed'].includes(stage)||!selected)ctx.feedCheck(plan,stage==='select'?null:signed?.apk);
 return {catalog:dir+'desktop/candidate.json',to,plan};
}
module.exports={machine,reasons,nativeBaseline,context,verify,trust,identity,movement,directory,decision};
