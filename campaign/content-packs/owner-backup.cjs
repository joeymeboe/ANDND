'use strict';
// Offline, owner-only companion for the separate field host. The caller
// retains the returned receipt independently of the unencrypted generation.
// No enrollment keys, House journals, service switching or pack eviction.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {isDeepStrictEqual:equal}=require('node:util');
const journal=require('../session-journal40.cjs'),copy=require('../session-backup40.cjs');
const field=require('./field.cjs'),transfer=require('./transfer.cjs'),R=require('./retention.cjs');
const {resolve}=require('./compat.cjs');
const {ownerOnly}=journal;
const book='content-play-v1',plays=path.join(book,'sessions.sqlite3'),offers='offers.sqlite';
const check=ok=>{if(!ok)throw Error('Field recovery unavailable.')};
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const hash=x=>createHash('sha256').update(x).digest('hex');
const flush=file=>{const fd=fs.openSync(file,'r');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}};
const root=dir=>{
 const full=path.resolve(dir);
 ownerOnly(full,true);check(fs.realpathSync(full)===full);return full;
};
function file(dir,rel){
 const name=path.join(dir,rel);
 check(ownerOnly(name).size>0n);
 return name;
}
function fingerprint(name){
 const fd=fs.openSync(name,'r'),digest=createHash('sha256'),buf=Buffer.alloc(65536);
 try{for(let n;(n=fs.readSync(fd,buf,0,buf.length))>0;)digest.update(buf.subarray(0,n))}
 finally{fs.closeSync(fd)}
 return digest.digest('hex');
}
// Verify the current, independent approvals before exposing the desk. Never
// reconstruct a missing acknowledgment from a pin, menu or matching save.
function inspect(dir,refs,approvals){
 const store=journal.open(path.join(dir,book)),desk=transfer.open(dir),host=field.open(dir,desk);
 let db;
 try{
   db=new DatabaseSync(file(dir,offers),{readOnly:true});
   db.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON');
   check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok');
   const packs=new Map(),objects=new Set(),manifests=new Set(),readers=new Map();
   const revision=db.prepare('SELECT hash FROM revisions WHERE name=?');
   for(const {id,withdrawn} of db.prepare('SELECT id,withdrawn FROM packs ORDER BY id').all()){
     check(sha(id)&&(withdrawn===0||withdrawn===1));
     if(withdrawn)continue;
     const {bundle,policy}=desk.load(id),permit=desk.permit(id);
     if(approvals){
       const approved=approvals.get(id);
       check(approved&&equal(approved.policy,policy)&&equal(approved.permit??null,permit));
     }
     const set=resolve(bundle,policy);
     check(set.digest===id);
     for(const [name,digest] of Object.entries(set.pins))check(revision.get(name)?.hash===digest);
     Object.keys(bundle.objects).forEach(k=>objects.add(k));
     Object.keys(bundle.manifests).forEach(k=>manifests.add(k));
     packs.set(id,set);
     if(permit)readers.set(id,R.binding(set,field.configure(set,permit).rules));
   }
   const active=desk.current(),previous=desk.previous();
   check((active===null||packs.has(active))&&(previous===null||packs.has(previous)&&previous!==active));
   const receipts=new Map();
   for(const {peer,id,idx} of db.prepare('SELECT peer,id,idx FROM receipts').all()){
     if(!packs.has(id))continue;
     check(sha(peer)&&idx===packs.get(id).indexDigest);
     receipts.set(id+hash(JSON.stringify([book,peer])),peer);
   }
   const pins=new Map();
   function keep(pin){
     check(sha(pin?.set)&&equal(pin,readers.get(pin.set)));
     pins.set(pin.set,pin);
   }
   for(const pin of [...refs.drafts,...refs.backups])keep(pin);
   const recovered=[];
   let legacy=0;
   for(const {id:play} of store.bookmarks()){
     const {snapshot}=store.read(play);
     if(!Object.hasOwn(snapshot,'content')){
       check(!Object.hasOwn(snapshot,'pilot'));legacy++;continue;
     }
     keep(snapshot.content);
     const peer=receipts.get(snapshot.content.set+snapshot.pilot?.owner);
     check(peer);
     const reply=host.handle(peer,{op:'content-play',task:'resume',play});
     check(reply.state==='ok'&&reply.set===snapshot.content.set);
     recovered.push(hash(JSON.stringify(reply.view)));
   }
   return {active,previous,sets:[...packs.keys()],objects:objects.size,manifests:manifests.size,
     pins:[...pins.values()],receipts:receipts.size,legacy,recovered};
 }finally{db?.close();host.close();store.close();desk.close()}
}
async function generation(source,destination,refs,receipt,approvals){
 const restoring=receipt!==null;
 const from=root(source),target=path.resolve(destination),parent=root(path.dirname(target));
 check(!fs.existsSync(target)&&parent!==from&&!parent.startsWith(from+path.sep));
 root(path.join(from,book));
 check(fs.readdirSync(path.join(from,book)).every(n=>/^sessions\.sqlite3(?:-journal|-wal|-shm)?$/.test(n)));
 const names=[plays,offers],locks=[],stage=fs.mkdtempSync(path.join(parent,'.field-copy-'));
 try{
   fs.mkdirSync(path.join(stage,book),{mode:0o700});
   if(!restoring){
     // Host creation takes the journal lock before consulting the desk.
     for(const rel of names){
       const db=new DatabaseSync(file(from,rel));
       locks.push(db);
       db.exec('PRAGMA trusted_schema=OFF;PRAGMA busy_timeout=2000;BEGIN IMMEDIATE');
     }
     for(const rel of names)await copy.snapshot(file(from,rel),path.join(stage,rel));
     for(const db of locks.splice(0))db.close();
     fs.writeFileSync(path.join(stage,'refs.json'),JSON.stringify(refs),{flag:'wx',mode:0o600});
   }else{
     // Copy only pinned files. Require every input and load no SQLite
     // sidecars from an archive. Authenticate bytes before parsing anything.
     for(const rel of [...names,'refs.json']){
       const dest=path.join(stage,rel);
       fs.copyFileSync(file(from,rel),dest,fs.constants.COPYFILE_EXCL);
       fs.chmodSync(dest,0o600);
     }
   }
   const files=[...names,'refs.json'];
   const hashes=()=>Object.fromEntries(files.map(n=>[n,fingerprint(file(stage,n))]));
   const digests=hashes();
   if(restoring)check(equal(receipt.digests,digests));
   const pins=JSON.parse(fs.readFileSync(file(stage,'refs.json'),'utf8'));
   check(Array.isArray(pins.drafts)&&Array.isArray(pins.backups));
   const summary=copy.inspect(file(stage,plays));
   const result={v:1,digests,refs:pins,plays:summary.plays,...inspect(stage,pins,approvals)};
   check(equal(digests,hashes())&&(!restoring||equal(result,receipt)));
   if(restoring)files.pop(); // drafts and backup pins remain in the owner receipt
   for(const rel of files)flush(path.join(stage,rel));
   // Reserve a fresh directory without replacing even an empty destination.
   // Link the offer last. This path is never used to activate a service.
   fs.mkdirSync(target,{mode:0o700});
   fs.mkdirSync(path.join(target,book),{mode:0o700});
   for(const rel of [...files.filter(n=>n!==offers),offers])
     fs.linkSync(path.join(stage,rel),path.join(target,rel));
   flush(path.join(target,book));flush(target);flush(parent);
   return result;
 }finally{
   for(const db of locks)db.close();
   fs.rmSync(stage,{recursive:true,force:true});
 }
}
async function backup(source,target,refs){
 check(Array.isArray(refs?.drafts)&&Array.isArray(refs?.backups));
 return generation(source,target,structuredClone({drafts:refs.drafts,backups:refs.backups}),null,null);
}
async function restore(source,target,receipt,approvals){
 check(receipt?.v===1&&receipt.digests&&approvals instanceof Map);
 return generation(source,target,null,structuredClone(receipt),structuredClone(approvals));
}
module.exports={backup,restore};

// Local command line. Receipts contain pins and are kept separately by the
// owner. Both commands need a new destination in an existing private parent.
async function run([mode,source,target,input,receipt,...extra]){
 check(!extra.length&&receipt&&['backup','restore'].includes(mode));
 const anchor=path.resolve(receipt);
 const parent=root(path.dirname(anchor));
 for(const name of [source,target]){
   const dir=path.resolve(name);
   check(parent!==dir&&!parent.startsWith(dir+path.sep));
 }
 const read=name=>{
   const file=path.resolve(name);
   root(path.dirname(file));ownerOnly(file);
   return JSON.parse(fs.readFileSync(file,'utf8'));
 };
 const data=read(input);
 if(mode==='restore'){
   const approved=new Map(Object.entries(data));
   return restore(source,target,read(receipt),approved);
 }
 check(!fs.existsSync(anchor));
 const result=await backup(source,target,data);
 fs.writeFileSync(anchor,JSON.stringify(result),{flag:'wx',mode:0o600});
 flush(anchor);flush(parent);
 return result;
}
module.exports.run=run;
if(require.main===module){
 process.umask(0o077);
 run(process.argv.slice(2)).then(r=>console.log('Verified',r.plays,'plays and',r.sets.length,'sets.'))
   .catch(()=>{console.error('Field copy unavailable. Use backup SOURCE NEW_GENERATION REFS NEW_RECEIPT or restore GENERATION NEW_TARGET APPROVALS RECEIPT.');process.exitCode=1});
}
