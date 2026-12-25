'use strict';
// Explicit, local operations for the owner of the paired desktop.
//   node campaign/session-backup40.cjs backup private/phone-campaigns after-visit
//   node campaign/session-backup40.cjs restore after-visit private/recovered-visit
// A backup holds all plays in this one journal, including undisclosed state.
// Keep the unencrypted snapshot and its checksum under private/session-backups40.
// Restore creates an independent journal. It never starts a host, switches an
// active play, replaces a previous generation or restores separate source files.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {DatabaseSync,backup:copyDatabase}=require('node:sqlite');
const {verify,ownerOnly}=require('./session-journal40.cjs');
const root=path.resolve(__dirname,'..'),privateRoot=path.join(root,'private');
const library=path.join(privateRoot,'session-backups40');
const failure=()=>new Error('Campaign copy unavailable.');
function check(valid){if(!valid)throw failure()}

function location(name,existing){
  check(typeof name==='string'&&name.length>0&&!name.split(path.sep).includes('..'));
  const full=path.resolve(root,name),parts=path.relative(privateRoot,full).split(path.sep);
  check(parts[0]&&parts[0]!=='..'&&parts[0]!==path.basename(library));
  let parent=privateRoot;
  ownerOnly(parent,true);
  for(const part of existing?parts:parts.slice(0,-1)){
    parent=path.join(parent,part);
    ownerOnly(parent,true);
  }
  return full;
}
function generation(label,existing){
  check(typeof label==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(label));
  ownerOnly(privateRoot,true);
  if(!existing)fs.mkdirSync(library,{mode:0o700,recursive:true});
  ownerOnly(library,true);
  const dir=path.join(library,label);
  if(existing)ownerOnly(dir,true);
  return dir;
}
function flush(name){
  const fd=fs.openSync(name,'r');
  try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
}
function fingerprint(file){
  const info=ownerOnly(file);
  check(info.size>0n);
  const fd=fs.openSync(file,'r'),hash=createHash('sha256'),buf=Buffer.alloc(65536);
  try{
    for(let count;(count=fs.readSync(fd,buf,0,buf.length))>0;)hash.update(buf.subarray(0,count));
  }finally{fs.closeSync(fd)}
  return {bytes:Number(info.size),sha256:hash.digest('hex')};
}
function inspect(file){
  const digest=fingerprint(file);
  const db=new DatabaseSync(file,{readOnly:true});
  let plays;
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA query_only=ON;');
    plays=verify(db);
    check(plays>0);
  }finally{db.close()}
  return {plays,...digest};
}
const marker='rule-preferences.expected', markerText='andnd.optional-rules.1\n';
function exists(file){
  try{fs.lstatSync(file);return true}catch(error){if(error.code==='ENOENT')return false;throw error}
}
function inspectPreferences(file){
  const summary=fingerprint(file),db=new DatabaseSync(file,{readOnly:true});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA query_only=ON;');
    // Older installations and standalone journal tools need no optional code.
    require('./session-rule-preferences.cjs').verify(db);
  }finally{db.close()}
  return summary;
}
async function snapshot(source,dest){
  ownerOnly(source);
  fs.closeSync(fs.openSync(dest,'wx',0o600));
  const db=new DatabaseSync(source,{readOnly:true});
  try{
    db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY;');
    await copyDatabase(db,dest);
  }finally{db.close()}
}

// Use SQLite's online snapshot operation for a running journal. A restore
// copies immutable bytes, so the exact generation checksum must match.
async function copy(source,target,label,restoring){
  const sourceFile=path.join(source,restoring?'snapshot.sqlite3':'sessions.sqlite3');
  check(ownerOnly(sourceFile).size>0n);
  const parent=path.dirname(target);
  const temp=fs.mkdtempSync(path.join(parent,'.session-copy-'));
  const stage=path.join(temp,'staged.sqlite3');
  const prefSource=path.join(source,restoring?'preferences.sqlite3':'rule-preferences.sqlite3');
  const prefStage=path.join(temp,'preferences.sqlite3');
  const markerSource=path.join(source,marker), markerStage=path.join(temp,marker);
  const receiptStage=path.join(temp,'receipt.json'),linked=[];
  let lock=null,reserved=false,complete=false;
  function add(sourceFile,name){
    const destination=path.join(target,name);
    fs.linkSync(sourceFile,destination);
    linked.push([sourceFile,destination]);
  }
  try{
    // Settings updates acquire the game journal write lock before their own
    // transaction. Hold it across both online snapshots for one generation.
    if(!restoring){
      lock=new DatabaseSync(sourceFile);
      lock.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; BEGIN IMMEDIATE;');
    }
    if(restoring)fs.copyFileSync(sourceFile,stage,fs.constants.COPYFILE_EXCL);
    else await snapshot(sourceFile,stage);
    const summary=inspect(stage);
    const hasMarker=exists(markerSource),hasPreferences=exists(prefSource);
    check(hasMarker===hasPreferences);
    let prefSummary=null;
    if(hasMarker){
      ownerOnly(markerSource);
      check(fs.readFileSync(markerSource,'utf8')===markerText);
      ownerOnly(prefSource);
      fs.writeFileSync(markerStage,markerText,{flag:'wx',mode:0o600,flush:true});
      if(restoring)fs.copyFileSync(prefSource,prefStage,fs.constants.COPYFILE_EXCL);
      else await snapshot(prefSource,prefStage);
      prefSummary=inspectPreferences(prefStage);
    }
    const receipt=JSON.stringify(prefSummary?
      {format:2,label,...summary,preferences:prefSummary}:
      {format:1,label,...summary})+'\n';
    if(restoring){
      const proof=path.join(source,'receipt.json');
      check(ownerOnly(proof).size===BigInt(Buffer.byteLength(receipt)));
      check(fs.readFileSync(proof,'utf8')===receipt);
    }else fs.writeFileSync(receiptStage,receipt,{flag:'wx',mode:0o600,flush:true});
    flush(stage);
    if(prefSummary)flush(prefStage);
    // Reserve a new directory only after validation. Use a no-replace link
    // so even a concurrent host creating its own database cannot be displaced.
    fs.mkdirSync(target,{mode:0o700});
    reserved=true;
    if(!restoring)add(receiptStage,'receipt.json');
    add(stage,restoring?'sessions.sqlite3':'snapshot.sqlite3');
    if(prefSummary){
      add(prefStage,restoring?'rule-preferences.sqlite3':'preferences.sqlite3');
      add(markerStage,marker);
    }
    flush(target);
    flush(parent);
    complete=true;
    return prefSummary?{...summary,preferences:prefSummary}:summary;
  }finally{
    try{if(lock){try{lock.exec('ROLLBACK')}finally{lock.close()}}}
    finally{
      if(reserved&&!complete){
        // Remove only links created by this call and still pointing at the
        // staged files. Never replace or delete another writer's file.
        for(const [from,to] of linked.reverse()){
          try{
            const a=fs.lstatSync(from),b=fs.lstatSync(to);
            if(a.dev===b.dev&&a.ino===b.ino)fs.unlinkSync(to);
          }catch{}
        }
        try{fs.rmdirSync(target)}catch{}
      }
      fs.rmSync(temp,{recursive:true,force:true});
    }
  }
}
async function backup(source,label){
  try{return await copy(location(source,true),generation(label,false),label,false)}
  catch{throw failure()}
}
async function restore(label,destination){
  try{return await copy(generation(label,true),location(destination,false),label,true)}
  catch{throw failure()}
}
module.exports={backup,restore,snapshot,inspect};

if(require.main===module){
  const [mode,a,b]=process.argv.slice(2);
  const action=mode==='backup'?backup:mode==='restore'?restore:null;
  if(!action||process.argv.length!==5){
    console.error('Use backup <private journal directory> <label> or restore <label> <new private directory>.');
    process.exitCode=2;
  }else action(a,b).then(({plays,bytes})=>{
    console.log('Verified',mode,'of',plays,'plays and',bytes,'bytes.');
  }).catch(()=>{console.error('Campaign copy unavailable.');process.exitCode=1});
}
