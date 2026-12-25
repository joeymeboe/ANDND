'use strict';
// Only the spawned helper terminates itself. No network, devices or real DBs.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),A=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const Phone=require('../campaign/offline/sync/phone.cjs');
const Desktop=require('../campaign/offline/sync/desktop.cjs');
const Store=require('../campaign/offline/sync/sqlite.cjs');
const {hash}=require('../campaign/offline/sync/common.cjs');
const Session=require('../campaign/session-desktop40.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator,dm=require('../campaign/dm-house43.cjs').open();
const generation=hash('approved fixture'),play='1'.repeat(32);
if(process.argv[2]==='helper'){
 const db=Store.open(process.argv[3]),boundary=process.argv[4];
 const die=()=>process.kill(process.pid,'SIGKILL');
 const phone=Phone.open({dm,generation,store:{read:db.read,write(...args){
   if(boundary==='before')die();
   db.write(...args);
   if(boundary==='after')die();
 }}});
 phone.commit({op:'new',width:320,play,operation:'b'.repeat(32),draft:K.party(K.defaults('wizard'),K.defaults('fighter'))});
 throw Error('Fixture boundary missed');
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sync-recovery-'));
let host,desk,store;
try{
 const directory=path.join(dir,'desktop'),mobile=path.join(dir,'phone');
 const crash=where=>{
   const child=spawnSync(process.execPath,['--no-warnings',__filename,'helper',mobile,where],{stdio:'ignore'});
   A.equal(child.signal,'SIGKILL');
 };
 crash('before');store=Store.open(mobile);A.equal(store.read(play),null);store.close();
 crash('after');store=Store.open(mobile);
 const p=Phone.open({dm,generation,store});
 const original=p.checkpoint(play);A(original);A.equal(p.status(play).pending,1);
 const durable=store.read(play);store.close();store=null;
 const file=path.join(mobile,'offline-v2.sqlite3');
 const mark=version=>{const db=new DatabaseSync(file);db.exec('PRAGMA user_version='+version);db.close()};
 mark(3);A.throws(()=>Store.open(mobile));mark(2);store=Store.open(mobile);
 A.equal(store.read(play),durable);
 const restored=Phone.open({dm,generation,store});
 A.equal(restored.checkpoint(play).digest,original.digest);
 const old='9'.repeat(32);
 // Only synthetic data. An unsupported edition must stay recoverable as
 // stored bytes. A valid preexisting campaign must still resume identically.
 const journal=require('../campaign/session-journal40.cjs');
 const foreign={...structuredClone(original.snapshot),play:old,adapter:hash('unrecognized synthetic edition')};
 const seed=journal.open(directory);
 try{
   seed.create(play,original.snapshot);
   seed.create(old,foreign);
 }finally{seed.close()}
 host=Session.openCampaigns(directory,dm,C.house43);
 A.throws(()=>host.handle({op:'new',play:'8'.repeat(32),width:320,draft:null}));
 const v=host.handle({op:'resume',play,width:320});
 A(v.stamp);
 desk=Desktop.open({directory,dm,generation});
 const q=restored.request(old),response=desk.handle(q);
 A.equal(response.state,'incompatible');A.equal(restored.receive(q,response),false);
 A.equal(restored.status(old).ready,false);
 A.throws(()=>host.handle({op:'resume',play:old,width:320}));
 A.equal(host.handle({op:'resume',play,width:320}).stamp,v.stamp);
 const verify=journal.open(directory);
 try{
   A.deepEqual(verify.read(old),{revision:0,snapshot:foreign});
   A.deepEqual(verify.read(play),{revision:0,snapshot:original.snapshot});
   A.equal(verify.bookmarks().length,2);
 }finally{verify.close()}
 A.equal(restored.status(play).pending,1);
 console.log(JSON.stringify({killedAt:['before','after'],preservedOperations:1,compatibleResume:true,unsupportedPreserved:true,downgradeRefused:true}));
}finally{store?.close();desk?.close();host?.close();fs.rmSync(dir,{recursive:true,force:true})}
