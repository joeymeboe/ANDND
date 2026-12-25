'use strict';
// Disposable desktop journals only. Do not open a player's actual campaign.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const {open}=require('../campaign/session-journal40.cjs');
const id='a'.repeat(32),other='b'.repeat(32),op='1'.repeat(32),next='2'.repeat(32);
const state={where:'foyer',checks:[true,12,null],pending:{action:'observe',cost:1}};
const taken={where:'foyer',roll:4,pending:null};
const refuse=fn=>assert.throws(fn,{message:'Campaign journal unavailable.'});

if(process.argv[2]==='--child'){
  // Simulate process loss after COMMIT but before returning a reply.
  open(process.argv[3]).commit(id,0,op,taken);
  process.exit(0);
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-journal-test-'));
const dir=path.join(root,'host'),file=path.join(dir,'sessions.sqlite3');
try{
  const a=open(dir),b=open(dir);
  assert.equal(fs.statSync(dir).mode&0o777,0o700);
  assert.equal(fs.statSync(file).mode&0o777,0o600);
  refuse(()=>a.read(id));
  refuse(()=>a.commit(id,0,op,taken));
  for(const malformed of [id.toUpperCase(),id+'1','',null,[]])refuse(()=>a.create(malformed,state));
  for(const invalid of [null,[],false,new Date(),{x:undefined},{x:Infinity},{x:[,,1]},
    {get label(){throw Error('private detail')}},{toJSON(){return {}}}])refuse(()=>a.create(id,invalid));
  const original={revision:0,snapshot:state};
  const saved=a.create(id,state);
  assert.deepEqual(saved,original);
  saved.snapshot.pending.cost=10;
  assert.deepEqual(a.read(id),original);
  assert.deepEqual(b.create(id,state),original);
  assert.deepEqual(b.create(other,state),original);
  refuse(()=>a.create(id,taken));
  const child=spawnSync(process.execPath,[__filename,'--child',dir],{stdio:'pipe'});
  assert.equal(child.status,0);
  const once={revision:1,snapshot:taken};
  assert.deepEqual(a.read(id),once);
  assert.deepEqual(b.commit(id,0,op,{roll:4,pending:null,where:'foyer'}),once);
  refuse(()=>b.commit(id,0,next,taken));
  refuse(()=>b.commit(id,0,op,state));
  refuse(()=>b.commit(id,1,op,state));
  refuse(()=>b.commit(id,-1,'',state));
  refuse(()=>b.commit(id,'1',next,state));
  refuse(()=>b.create(id,state));
  assert.deepEqual(a.read(id),once);
  const twice={revision:2,snapshot:state};
  assert.deepEqual(a.commit(id,1,next,state),twice);
  refuse(()=>b.commit(id,0,op,taken));
  refuse(()=>b.commit(id,2,op,taken));
  assert.deepEqual(b.read(id),twice);
  assert.deepEqual(b.read(other),original);
  assert.deepEqual(b.commit(other,0,op,taken),once);
  a.close();a.close();b.close();
  refuse(()=>a.read(id));
  const reopened=open(dir);
  assert.deepEqual(reopened.commit(id,1,next,state),twice);
  assert.deepEqual(reopened.read(other),once);
  reopened.close();
  console.log('PASS atomic commit, lost reply, cold retry, two writers, replay refusal and slot isolation.');

  for(const [n,sql] of [
    "UPDATE plays SET body='{}' WHERE revision=2",
    "UPDATE receipts SET operation='33333333333333333333333333333333' WHERE revision=1",
    'DELETE FROM receipts WHERE revision=2',
    'PRAGMA user_version=2'
  ].entries()){
    const bad=path.join(root,'damaged-'+n);
    fs.mkdirSync(bad,{mode:0o700});
    const copy=path.join(bad,'sessions.sqlite3');
    fs.copyFileSync(file,copy);
    const handle=open(bad),editor=new DatabaseSync(copy);
    editor.exec(sql);editor.close();
    refuse(()=>handle.read(id));
    refuse(()=>handle.commit(id,2,'3'.repeat(32),taken));
    handle.close();
    refuse(()=>open(bad));
  }
  const live=open(dir);
  const fd=fs.openSync(file,'r+');
  const offset=fs.readFileSync(file).indexOf('foyer');
  assert(offset>=0);
  fs.writeSync(fd,Buffer.from('other'),0,5,offset);
  refuse(()=>live.read(id));
  fs.writeSync(fd,Buffer.from('foyer'),0,5,offset);
  fs.closeSync(fd);
  assert.deepEqual(live.read(id),twice);
  fs.renameSync(file,file+'.old');
  fs.copyFileSync(file+'.old',file);
  refuse(()=>live.read(id));
  live.close();
  fs.chmodSync(file,0o644);
  refuse(()=>open(dir));
  fs.chmodSync(file,0o600);
  fs.truncateSync(file,0);
  refuse(()=>open(dir));
  assert.equal(fs.statSync(file).size,0);
  console.log('PASS altered snapshot and history, lost tail, unknown format, replacement, permissions and truncation refused.');
}finally{
  fs.rmSync(root,{recursive:true,force:true});
}
