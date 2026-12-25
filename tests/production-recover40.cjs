'use strict';
// Run against a temporary project root. No production path or player data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {Worker}=require('node:worker_threads');
const id='a'.repeat(32),other='b'.repeat(32);
const first='1'.repeat(32),second='2'.repeat(32);
const state={room:1,choice:'wait',pending:{cost:2,roll:17}};
const later={room:2,choice:'continue',pending:null};
const refuse=promise=>assert.rejects(promise,{message:'Campaign copy unavailable.'});

// Each worker has an independent SQLite connection opened on the same head.
// Release both at once and require the losing writer to see the winner.
async function competing(root){
  const start=new Int32Array(new SharedArrayBuffer(4));
  const workers=['5','6'].map(key=>new Worker(`
    const {parentPort,workerData:{modulePath,dir,id,key,start}}=require('node:worker_threads');
    const journal=require(modulePath).open(dir);
    if(journal.read(id).revision!==0)throw Error('Unexpected initial head');
    parentPort.postMessage('ready');
    Atomics.wait(start,0,0,10000);
    let won=false;
    try{journal.commit(id,0,key.repeat(32),{key});won=true}
    catch(e){if(e.message!=='Campaign journal unavailable.')throw e}
    const head=journal.read(id);
    journal.close();
    parentPort.postMessage({won,key,head});
  `,{eval:true,stderr:true,workerData:{id,key,start,
    modulePath:path.join(root,'campaign/session-journal40.cjs'),
    dir:path.join(root,'private/racing')}}));
  try{
    const ready=await Promise.all(workers.map(worker=>once(worker,'message')));
    assert.deepEqual(ready,[['ready'],['ready']]);
    const answer=Promise.all(workers.map(worker=>once(worker,'message')));
    Atomics.store(start,0,1);Atomics.notify(start,0);
    const rows=(await answer).flat();
    assert.equal(rows.filter(r=>r.won).length,1);
    const {key}=rows.find(r=>r.won);
    for(const {head} of rows)assert.deepEqual(head,{revision:1,snapshot:{key}});
  }finally{await Promise.all(workers.map(worker=>worker.terminate()))}
}

// Give the actual journal connection a hard SQLite page budget in a disposable
// process. Confirm the precise SQLITE_FULL code on that database before using
// the journal, which deliberately reports only an opaque failure.
async function full(root){
  const probe=`
    const assert=require('node:assert/strict'),sqlite=require('node:sqlite');
    let db;
    sqlite.DatabaseSync=class extends sqlite.DatabaseSync{
      constructor(...opts){super(...opts);db=this}
    };
    const store=require('./campaign/session-journal40.cjs').open('private/phone-campaigns');
    const id='a'.repeat(32),before=store.read(id),op='3'.repeat(32);
    const pages=db.prepare('PRAGMA page_count').get().page_count;
    assert.equal(db.prepare('PRAGMA max_page_count='+pages).get().max_page_count,pages);
    assert.throws(()=>db.exec('CREATE TABLE no_space(x TEXT)'),{errcode:13});
    assert.throws(()=>store.commit(id,before.revision,op,{text:'q'.repeat(512*1024)}),
      {message:'Campaign journal unavailable.'});
    assert.deepEqual(store.read(id),before);
    store.close();
  `;
  const child=spawn(process.execPath,['-e',probe],{cwd:root,stdio:'ignore'});
  const [status,signal]=await once(child,'exit');
  assert.equal(signal,null);
  assert.equal(status,0,'Failed SQLite capacity check');
}

// Limit only a disposable child process. Use the OS file ceiling for both
// a database extension and the online snapshot operation.
async function limited(root,mode){
  const probe=`
    const assert=require('node:assert/strict'),fs=require('node:fs');
    process.on('SIGXFSZ',()=>{});
    const {open}=require('./campaign/session-journal40.cjs');
    const {backup}=require('./campaign/session-backup40.cjs');
    const id='a'.repeat(32),large={area:'p'.repeat(512*1024)};
    async function run(){
      assert.throws(()=>fs.writeFileSync('quota-check',large.area),{code:'EFBIG'});
      if(process.argv[1]==='backup'){
        await assert.rejects(backup('private/phone-campaigns','over-limit'),
          {message:'Campaign copy unavailable.'});
        return;
      }
      const a=open('private/phone-campaigns');
      const before=a.read(id);
      assert.throws(()=>a.commit(id,before.revision,'3'.repeat(32),large),
        {message:'Campaign journal unavailable.'});
      assert.deepEqual(a.read(id),before);
      a.close();
    }
    run().catch(()=>{process.exitCode=1});
  `;
  const child=spawn('prlimit',['--fsize=65536:65536','--',process.execPath,'-e',probe,mode],
    {cwd:root,stdio:'ignore'});
  const [status,signal]=await once(child,'exit');
  assert.equal(signal,null);
  assert.equal(status,0,'Failed file ceiling check for '+mode);
}
async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-recovery-'));
  const p=(...s)=>path.join(root,...s);
  const active='private/phone-campaigns',base=p('private','session-backups40');
  const library=label=>path.join(base,label);
  let live,restored;
  try{
    fs.mkdirSync(p('campaign'),{mode:0o700});
    for(const file of ['session-journal40.cjs','session-backup40.cjs']){
      fs.copyFileSync(path.resolve(__dirname,'../campaign',file),p('campaign',file));
    }
    const {open}=require(p('campaign/session-journal40.cjs'));
    const {backup,restore}=require(p('campaign/session-backup40.cjs'));
    live=open(p(active));
    const slot=live.create(id,state);
    const otherSlot=live.create(other,{gain:0});
    const receipt=await backup(active,'original');
    assert.equal(receipt.plays,2);
    await restore('original','private/racing');
    await competing(root);
    assert.equal(fs.statSync(path.join(library('original'),'snapshot.sqlite3')).mode&0o777,0o600);
    const after=live.commit(id,0,first,later);
    await refuse(backup(active,'original'));
    await refuse(restore('original',active));
    await refuse(restore('missing','private/recovery'));
    await refuse(backup(active,'../elsewhere'));
    await refuse(backup('private/no-such-play','invalid'));
    await refuse(restore('original','outside-private'));
    await refuse(restore('original','private/../outside-private'));
    fs.symlinkSync(root,p('private','redirect'));
    await refuse(restore('original','private/redirect/new'));
    assert.equal(fs.existsSync(p('new')),false);
    assert.deepEqual(await restore('original','private/recovery'),receipt);
    restored=open(p('private/recovery'));
    assert.deepEqual(restored.read(id),slot);
    assert.deepEqual(restored.read(other),otherSlot);
    assert.deepEqual(restored.commit(id,0,first,later),after);
    restored.commit(id,1,second,state);
    assert.deepEqual(live.read(id),after);
    await refuse(restore('original','private/recovery'));
    restored.close();
    const updated=await backup(p(active),'updated');
    await restore('updated','private/fresh');
    restored=open(p('private/fresh'));
    assert.deepEqual(restored.commit(id,0,first,later),after);
    assert.notEqual(receipt.sha256,updated.sha256);
    fs.copyFileSync(path.join(library('updated'),'snapshot.sqlite3'),
      path.join(library('original'),'snapshot.sqlite3'));
    await refuse(restore('original','private/invalid'));
    assert.equal(fs.existsSync(p('private/invalid')),false);
    fs.truncateSync(path.join(library('updated'),'snapshot.sqlite3'),400);
    await refuse(restore('updated','private/truncated'));
    assert.equal(fs.existsSync(p('private/truncated')),false);
    console.log('PASS independent private restore, pending choice, duplicate ack, slot isolation, path and checksum checks.');
    live.close();
    await full(root);
    await limited(root,'commit');
    live=open(p(active));
    assert.deepEqual(live.read(id),after);
    assert.deepEqual(live.read(other),otherSlot);
    const big=live.commit(id,1,'3'.repeat(32),{area:'p'.repeat(512*1024)});
    await limited(root,'backup');
    assert.equal(fs.existsSync(library('over-limit')),false);
    assert.deepEqual(fs.readdirSync(base).sort(),['original','updated']);
    assert.deepEqual(live.read(id),big);
    const large=await backup(active,'recovered');
    assert(large.bytes>512*1024);
    assert.deepEqual(await restore('recovered','private/after-limit'),large);
    console.log('PASS concurrent writers, SQLITE_FULL and 64 KiB Linux file ceiling preserved the committed head and allowed clean retries.');
  }finally{
    live?.close();restored?.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});
