'use strict';
// Independent temp project and synthetic journals. No player data or services.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {Worker}=require('node:worker_threads');
const {once}=require('node:events');
const id=n=>n.toString(16).padStart(32,'0');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-rules-backup-'));
const p=(...s)=>path.join(root,...s);
const denied=promise=>assert.rejects(promise,{message:'Campaign copy unavailable.'});
let journal,preferences;
async function run(){
 try{
  for(const folder of ['campaign','game','private'])fs.mkdirSync(p(folder),{mode:0o700});
  for(const f of ['session-backup40.cjs','session-journal40.cjs','session-rule-preferences.cjs'])
    fs.copyFileSync(path.resolve(__dirname,'../campaign',f),p('campaign',f));
  fs.copyFileSync(path.resolve(__dirname,'../game/optional-rules.js'),p('game/optional-rules.js'));
  const {open:openJournal}=require(p('campaign/session-journal40.cjs'));
  const {open:openRules}=require(p('campaign/session-rule-preferences.cjs'));
  const {backup,restore}=require(p('campaign/session-backup40.cjs'));
  journal=openJournal(p('private/current'));
  const game=journal.create(id(1),{room:1}),other=journal.create(id(2),{room:2});
  // A pre-existing journal produces and restores the unchanged format 1.
  const old=await backup('private/current','old');
  assert(!Object.hasOwn(old,'preferences'));
  const oldReceipt=JSON.parse(fs.readFileSync(p('private/session-backups40/old/receipt.json'),'utf8'));
  assert.equal(oldReceipt.format,1);
  await restore('old','private/restored-old');
  const oldStore=openJournal(p('private/restored-old'));
  assert.deepEqual(oldStore.read(id(1)),game);oldStore.close();
  assert(!fs.existsSync(p('private/restored-old/rule-preferences.sqlite3')));
  // A current generation preserves later independent preferences for both plays.
  preferences=openRules(p('private/current'));
  preferences.ensure(id(1),{v:1,values:{fastRun:true}});
  preferences.ensure(id(2),{v:1,values:{}});
  preferences.change(id(1),0,id(11),{v:1,values:{carry:'unlimited'}});
  preferences.change(id(2),0,id(12),{v:1,values:{quickRitual:true}});
  const current=await backup('private/current','with-rules');
  assert(current.preferences.bytes>0);
  const receipt=JSON.parse(fs.readFileSync(p('private/session-backups40/with-rules/receipt.json'),'utf8'));
  assert.equal(receipt.format,2);
  assert.deepEqual(receipt.preferences,current.preferences);
  const originalLink=fs.linkSync;
  let calls=0;
  fs.linkSync=(...args)=>{if(++calls===3)throw Error('Synthetic link failure');return originalLink(...args)};
  try{
    await denied(backup('private/current','failed-link'));
    assert(!fs.existsSync(p('private/session-backups40/failed-link')));
  }finally{fs.linkSync=originalLink}
  await restore('with-rules','private/restored');
  const restoredJournal=openJournal(p('private/restored'));
  const restoredRules=openRules(p('private/restored'));
  assert.deepEqual(restoredJournal.read(id(1)),game);
  assert.deepEqual(restoredJournal.read(id(2)),other);
  assert.deepEqual(restoredRules.ensure(id(1),{v:1,values:{}}),{v:1,revision:1,values:{carry:'unlimited'}});
  assert.deepEqual(restoredRules.ensure(id(2),{v:1,values:{}}),{v:1,revision:1,values:{quickRitual:true}});
  restoredRules.close();restoredJournal.close();
  // Missing or malformed declared components cannot become a fresh default.
  for(const file of ['preferences.sqlite3','rule-preferences.expected']){
    const bad='private/session-backups40/missing-'+file.replaceAll('.','-');
    fs.cpSync(p('private/session-backups40/with-rules'),p(bad),{recursive:true});
    fs.unlinkSync(p(bad,file));
    await denied(restore(path.basename(bad),'private/rejected-'+file.replaceAll('.','-')));
    assert(!fs.existsSync(p('private/rejected-'+file.replaceAll('.','-'))));
  }
  const corrupt='private/session-backups40/corrupt';
  fs.cpSync(p('private/session-backups40/with-rules'),p(corrupt),{recursive:true});
  const badDb=new DatabaseSync(p(corrupt,'preferences.sqlite3'));
  badDb.exec("UPDATE prefs SET body='{}'");badDb.close();
  await denied(restore('corrupt','private/rejected-corrupt'));
  assert(!fs.existsSync(p('private/rejected-corrupt')));
  const sourceMissing='private/source-missing';
  fs.mkdirSync(p(sourceMissing),{mode:0o700});
  fs.copyFileSync(p('private/current/sessions.sqlite3'),p(sourceMissing,'sessions.sqlite3'));
  fs.copyFileSync(p('private/current/rule-preferences.expected'),p(sourceMissing,'rule-preferences.expected'));
  await denied(backup(sourceMissing,'no-database'));
  assert(!fs.existsSync(p('private/session-backups40/no-database')));
  // An old receipt cannot hide extra files pretending to be preferences.
  fs.copyFileSync(p('private/current/rule-preferences.expected'),p('private/session-backups40/old/rule-preferences.expected'));
  await denied(restore('old','private/rejected-extra'));
  assert(!fs.existsSync(p('private/rejected-extra')));
  // A concurrent settings writer holds the same game lock used by backup.
  const worker=new Worker(`
    const {parentPort,workerData:w}=require('node:worker_threads');
    const j=require(w.journal).open(w.dir),r=require(w.rules).open(w.dir);
    j.withCurrent(w.id,()=>{
      parentPort.postMessage('locked');
      r.change(w.id,1,w.operation,{v:1,values:{extendedBuffs:true}});
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,350);
    });
    r.close();j.close();parentPort.postMessage('finished');
  `,{eval:true,workerData:{journal:p('campaign/session-journal40.cjs'),
    rules:p('campaign/session-rule-preferences.cjs'),dir:p('private/current'),id:id(1),operation:id(13)}});
  try{
    assert.deepEqual(await once(worker,'message'),['locked']);
    await backup('private/current','concurrent');
    await restore('concurrent','private/restored-concurrent');
    const r=openRules(p('private/restored-concurrent'));
    assert.deepEqual(r.ensure(id(1),{v:1,values:{}}),{v:1,revision:2,values:{extendedBuffs:true}});
    r.close();
  }finally{await worker.terminate()}
  console.log('PASS legacy generations, two-play settings, later changes, independent restore, missing or damaged components, and concurrent writer.');
 }finally{
  preferences?.close();journal?.close();
  fs.rmSync(root,{recursive:true,force:true});
 }
}
run().catch(error=>{console.error(error);process.exitCode=1});
