'use strict';
// The enrollment check lives at the TLS boundary. Nothing sent by a client
// can approve packs, supply a policy, choose a filename or open a journal.
const path=require('node:path'),fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
const {Area:A}=require('../game-runtime.cjs');
const {ownerOnly}=require('../session-journal40.cjs');
const {resolve}=require('./compat.cjs');
const commands=['content-index','content-read','content-status','content-receipt'];
const page=12288,sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function check(ok){if(!ok)throw Error('Content unavailable')}
function open(dir){
 const file=path.join(dir,'offers.sqlite');
 let db,closed=false;
 function connect(create){
   check(!closed);
   if(!fs.existsSync(file)){
     if(!create){check(!db);return false}
     fs.mkdirSync(dir,{mode:0o700,recursive:true});
     ownerOnly(dir,true);
     try{fs.closeSync(fs.openSync(file,'wx',0o600))}catch(e){if(e.code!=='EEXIST')throw e}
   }
   ownerOnly(dir,true);ownerOnly(file);
   if(!db){
     db=new DatabaseSync(file);
     db.exec('PRAGMA busy_timeout=1000; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL;');
   }
   if(create)db.exec([
     'CREATE TABLE IF NOT EXISTS packs(id TEXT PRIMARY KEY, bundle TEXT NOT NULL, policy TEXT NOT NULL, withdrawn INTEGER NOT NULL DEFAULT 0)',
     'CREATE TABLE IF NOT EXISTS revisions(name TEXT PRIMARY KEY, hash TEXT NOT NULL)',
     'CREATE TABLE IF NOT EXISTS current(slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL)',
     'CREATE TABLE IF NOT EXISTS permits(id TEXT PRIMARY KEY, data TEXT NOT NULL)',
     'CREATE TABLE IF NOT EXISTS receipts(peer TEXT, id TEXT, idx TEXT, PRIMARY KEY(peer,id,idx))'
   ].join(';'));
   return true;
 }
 function transaction(fn,create=false){
   check(connect(create));
   db.exec('BEGIN IMMEDIATE');
   try{const result=fn();db.exec('COMMIT');return result}
   catch(err){db.exec('ROLLBACK');throw err}
 }
 const current=()=>db.prepare('SELECT id FROM current WHERE slot=1').get()?.id;
 // Older stores have no history. Start tracking only on a real switch.
 const hasHistory=()=>db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='previous'").get();
 const previous=()=>hasHistory()?db.prepare('SELECT id FROM previous WHERE slot=1').get()?.id:null;
 function point(id){
   const last=current();
   if(!last&&previous()===id)db.exec('DELETE FROM previous');
   if(last&&last!==id){
     db.exec('CREATE TABLE IF NOT EXISTS previous(slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL)');
     db.prepare('INSERT OR REPLACE INTO previous VALUES(1,?)').run(last);
   }
   db.prepare('INSERT OR REPLACE INTO current VALUES(1,?)').run(id);
 }
 function rollback(active,prior){
   return transaction(()=>{
     check(sha(active)&&sha(prior)&&active!==prior&&current()===active&&previous()===prior);
     const found=fetch(prior);
     check(found&&fetch(active));
     point(prior);return found.set;
   });
 }
 function fetch(id){
   check(sha(id));
   const row=db.prepare('SELECT bundle,policy FROM packs WHERE id=? AND withdrawn=0').get(id);
   if(!row)return null;
   const bundle=JSON.parse(row.bundle),policy=JSON.parse(row.policy);
   const set=resolve(bundle,policy);
   check(set.digest===id);
   return {bundle,policy,set};
 }
 function load(id){
   if(!connect(false))return null;
   const found=fetch(id);
   return found?{bundle:found.bundle,policy:found.policy}:null;
 }
 // Operator-only path. Pins survive withdrawal. They prevent rebinding a
 // name and revision to new bytes even after several changes of default.
 function approve(bundle,policy){
   check(policy&&policy!==bundle);
   return transaction(()=>{
     const set=resolve(bundle,policy);
     const pin=db.prepare('INSERT OR IGNORE INTO revisions VALUES(?,?)');
     const known=db.prepare('SELECT hash FROM revisions WHERE name=?');
     for(const [name,hash] of Object.entries(set.pins)){
       pin.run(name,hash);
       check(known.get(name).hash===hash);
     }
     db.prepare('INSERT OR IGNORE INTO packs(id,bundle,policy) VALUES(?,?,?)')
       .run(set.digest,JSON.stringify(bundle),JSON.stringify(policy));
     const saved=fetch(set.digest);
     check(saved?.set.indexDigest===set.indexDigest);
     point(set.digest);
     return saved.set;
   },true);
 }
 // Enabling a playable field is separate from approving files for browsing.
 // Past bindings are immutable, including their campaign permission.
 
 function permit(id){
   if(!sha(id)||!connect(false))return null;
   const row=db.prepare('SELECT data FROM permits JOIN packs USING(id) WHERE id=? AND withdrawn=0').get(id);
   return row?JSON.parse(row.data):null;
 }
 function activate(id){
   return transaction(()=>{const found=fetch(id);check(found);point(id);return found.set});
 }
 function withdraw(id){
   return transaction(()=>{
     check(sha(id));
     db.prepare('DELETE FROM current WHERE id=?').run(id);
     if(hasHistory())db.prepare('DELETE FROM previous WHERE id=?').run(id);
     db.prepare('UPDATE packs SET withdrawn=1 WHERE id=?').run(id);
   });
 }
 function handle(peer,q){
   const denied={state:'denied'},stale={state:'stale'};
   if(!sha(peer)||!commands.includes(q?.op)||Array.isArray(q))return denied;
   const index=q.op==='content-index',read=q.op==='content-read';
   if(Object.keys(q).sort().join(',')!==(index?'op':read?'digest,offset,op,set':'indexDigest,op,set')||
      !index&&(!sha(q.set)||!sha(read?q.digest:q.indexDigest)))return denied;
   if(!connect(false))return index?{state:'empty'}:stale;
   return transaction(()=>{
     const active=current();
     if(index&&!active)return {state:'empty'};
     if(read&&active!==q.set)return stale;
     const set=fetch(index?active:q.set)?.set;
     if(!set)return stale;
     const id=set.digest,indexDigest=set.indexDigest;
     if(index)return {state:'offer',ticket:{set:id,indexDigest,campaign:set.index.campaign},index:A.canonical(set.index)};
     if(read){
       const {digest,offset}=q,raw=set.publicObjects[digest];
       if(typeof raw!=='string'||!Number.isSafeInteger(offset)||offset<0)return denied;
       const bytes=Buffer.from(raw,'utf8');
       if(offset>=bytes.length)return denied;
       return {state:'chunk',set:id,digest,offset,data:bytes.subarray(offset,offset+page).toString('base64')};
     }
     if(q.indexDigest!==indexDigest)return stale;
     const ack=db.prepare('SELECT 1 FROM receipts WHERE peer=? AND id=? AND idx=?').get(peer,id,indexDigest);
     if(!ack&&active!==id)return stale;
     const commit=q.op==='content-receipt';
     if(commit&&!ack)db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(peer,id,indexDigest);
     return {state:ack||commit?'installed':'pending',set:id,indexDigest};
   });
 }
 return Object.freeze({approve,activate,rollback,previous(){return connect(false)?previous()??null:null},withdraw,load,handle,permit,current(){return connect(false)?current()??null:null},close(){db?.close();closed=true}});
}
module.exports=Object.freeze({open,commands:Object.freeze(commands)});
