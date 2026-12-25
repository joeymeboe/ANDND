'use strict';
// Node reference store for disposable phone runs and desktop sync metadata.
// Native adapters must provide the same atomic compare/exchange semantics.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {ownerOnly}=require('../../session-journal40.cjs');
const {hash,check}=require('./common.cjs');
function open(directory){
 fs.mkdirSync(directory,{recursive:true,mode:0o700});ownerOnly(directory,true);
 const file=path.join(directory,'offline-v2.sqlite3');
 try{fs.closeSync(fs.openSync(file,'wx',0o600))}catch(e){if(e.code!=='EEXIST')throw e}
 ownerOnly(file);
 const db=new DatabaseSync(file);
 db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY');
 const version=db.prepare('PRAGMA user_version').get().user_version;
 if(version!==0&&version!==2){db.close();throw Error('Unsupported offline store.')}
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS copies(id TEXT, slot INTEGER, body TEXT, seal TEXT, PRIMARY KEY(id,slot)) STRICT;
 PRAGMA user_version=2; COMMIT;`);
 const select=db.prepare('SELECT * FROM copies WHERE id=? ORDER BY slot');
 const put=db.prepare('INSERT OR REPLACE INTO copies VALUES(?,?,?,?)');
 const seal=(id,slot,text)=>hash(id+'|'+slot+'|'+text);
 function read(id){
   const rows=select.all(id);if(!rows.length)return null;
   const valid=rows.filter(r=>r.seal===seal(id,r.slot,r.body));
   const latest=valid.find(r=>r.slot===0||r.slot===1);
   check(latest&&valid.every(r=>r.slot>1||r.body===latest.body));return latest.body;
 }
 function write(id,expected,text){
   check(typeof text==='string');db.exec('BEGIN IMMEDIATE');
   try{
     const old=read(id);check(old===expected);
     if(old!==null)put.run(id,2,old,seal(id,2,old));
     for(const n of [0,1])put.run(id,n,text,seal(id,n,text));
     db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {read,write,close:()=>db.close()};
}
module.exports={open};
