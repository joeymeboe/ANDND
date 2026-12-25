'use strict';
// Owner-operated, never callable from the network. Prepare on a private
// copy first. Applying checks the exact source again under the journal lock.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
const {isDeepStrictEqual:equal}=require('node:util');
const {requireMatch:check}=require('./replay.cjs');
const {hash,digest}=require('../sync/common.cjs');
const journal=require('../../session-journal40.cjs');
// No dynamic release imports, enrollment lookup or implicit owner journal.
// The isolated copy rehearsal below takes no directory from its caller.
const current=part=>require('../../'+part+'.cjs');
const files=['sessions.sqlite3','rule-preferences.sqlite3','offline-v2.sqlite3','rule-preferences.expected'];
function verified(record,dm){
 const s=record.snapshot;
 check(s.adapter===dm.revision,'Original edition unavailable. Keep the original and both backups.');
 const {bind}=require('../sync/engine.cjs');
 const engine=bind(dm,require('../pack/read.cjs').generation);
 const pref=s.initialRules??require('../../../game/optional-rules.js').defaults();
 const cp=engine.wrap(s.play,record,{v:1,revision:0,values:pref.values});
 // A digest alone cannot authenticate old progress. Require the canonical
 // reader to rebuild the head, party, creation choices and effects exactly.
 try{engine.inspect(cp)}catch{check(false,'History or character proof unavailable. No conversion made.')}
 return structuredClone(record);
}
const ensure=journal.ownerOnly;
function inventory(dir){
 ensure(dir,true);
 return files.map(f=>{
   const p=path.join(dir,f);ensure(p);
   check(fs.realpathSync(p)===p&&!['-wal','-journal'].some(x=>fs.existsSync(p+x)),'unstable files');
   return hash(fs.readFileSync(p));
 });
}
function copy(from,to){
 fs.mkdirSync(to,{mode:0o700});
 for(const name of files)fs.writeFileSync(path.join(to,name),fs.readFileSync(path.join(from,name)),{flag:'wx',mode:0o600,flush:true});
 const fd=fs.openSync(to,'r');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 check(equal(inventory(to),inventory(from)),'recovery copy');
}
function locked(dir,run){
 inventory(dir);
 const db=new DatabaseSync(path.join(dir,files[0]));
 try{
   db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=2000; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY');
   db.prepare('ATTACH DATABASE ? AS pref').run(path.join(dir,files[1]));
   db.prepare('ATTACH DATABASE ? AS side').run(path.join(dir,files[2]));
   for(const schema of ['main','pref','side'])check(db.prepare('PRAGMA '+schema+'.journal_mode').get().journal_mode==='delete','storage mode');
   db.exec('BEGIN IMMEDIATE');
   check(journal.verify(db)===1,'requires single source');
   const result=run(db);
   db.exec('COMMIT');return result;
 }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
 finally{db.close()}
}
// This is a representation change, never an extra turn. Keep every receipt
// ID, operation and revision. Bind the latest receipt to the new snapshot.
function rewrite(db,old,next){
 const play=old.snapshot.play,n=old.revision;
 const actual=db.prepare('SELECT * FROM plays WHERE id=?').get(play);
 check(actual?.revision===n&&actual.body===JSON.stringify(old.snapshot)&&
   next.snapshot.play===play&&next.revision===n,'stale source');
 check(!db.prepare("SELECT 1 FROM side.copies WHERE instr(id,?)>0 LIMIT 1").get(play),'existing sync lineage');
 const body=JSON.stringify(next.snapshot);
 check(db.prepare('UPDATE receipts SET digest=? WHERE id=? AND revision=? AND digest=?')
   .run(hash(body),play,n,hash(actual.body)).changes===1,'receipt');
 let seal='';
 for(const row of db.prepare('SELECT revision,operation,digest FROM receipts WHERE id=? ORDER BY revision').iterate(play))
   seal=digest(['andnd.session.1',play,row.revision,row.operation,row.digest,seal]);
 check(db.prepare('UPDATE plays SET body=?,seal=? WHERE id=? AND revision=? AND seal=?')
   .run(body,seal,play,n,actual.seal).changes===1,'journal');
 check(journal.verify(db)===1,'integrity');
}
function read(dir){
 const db=journal.open(dir);
 try{
   const all=db.bookmarks();check(all.length===1,'bookmark count');
   return db.read(all[0].id);
 }finally{db.close()}
}
function rendered(dir,record){
 const session=current('session-desktop40').openPlaytest(dir);
 try{
   const q={op:'resume',play:record.snapshot.play,width:390,orbit:1,floor:1};
   const v=JSON.parse(current('session-zero44').playReply(session,'b'.repeat(32),q)).view;
   check(v&&v.revision===record.revision&&v.stamp,'desktop restore');return v;
 }finally{session.close()}
}
async function cold(dir,record,sourceCode){
 const prior=rendered(dir,record),play=record.snapshot.play;
 const pack=current('offline/pack/index').compile(),generation=pack.manifest.generation;
 const sync=current('offline/sync/desktop').open({directory:dir,dm:current('dm-house43').open(),generation});
 // Run the exact offline module graph. Discard the in-memory phone after
 // reading. Never put a real checkpoint in a fixture or release asset.
 const shell={};let app;
 try{
   vm.compileFunction(sourceCode,['globalThis'])(shell);
   app=shell.HouseRuntime.install(pack.bytes,pack.manifest);
   const values=new Map();
   const phone=app.sync({generation,store:{read:k=>values.get(k)??null,write(k,prev,v){
     check((values.get(k)??null)===prev,'store compare');values.set(k,v);
   }}});
   await phone.sync(play,async q=>{check(q.kind==='get','read only');return sync.handle(q)});
   check(phone.status(play).state==='synced'&&equal(phone.checkpoint(play).snapshot,record.snapshot),'phone copy');
   const v=phone.play({op:'resume',play,width:390},{graphics:true,orbit:2,routine:true,rolls:true});
   check(v.stamp===prior.stamp&&v.revision===record.revision&&v.actor===prior.actor,'phone restore');
   // Full resume includes fallback pictures. Only fast passage responses
   // are vector-only. Verify the same geometry the tap controller consumes.
   check(v.frame?.orbit?.points?.length&&v.frame.floor,'phone map');
   if(v.actions.some(a=>a.verb==='step')&&!v.pending&&!v.encounter)
     check(require('../../../game/room-travel.js').read(v)?.targets.size,'phone routes');
 }finally{app?.close();sync.close()}
}
function verifySource(dir,expected){
 const actual=inventory(dir);
 check(equal(actual,expected),'source changed');
}
async function prepare(live,vault,slot){
 fs.mkdirSync(vault,{mode:0o700,recursive:true});ensure(vault,true);
 if(slot)check(/^migration-[a-z0-9]{6}$/i.test(slot),'slot');
 const dir=slot?path.join(vault,slot):fs.mkdtempSync(path.join(vault,'migration-'));
 ensure(dir,true);
 const backup=path.join(dir,'original'),stage=path.join(dir,'staged');
 const hashes=locked(live,()=>{
   if(!slot)copy(live,backup);
   const hashes=inventory(backup);verifySource(live,hashes);return hashes;
 });
 const original=read(backup),next=verified(original,current('dm-house43').open());
 if(!slot)copy(backup,stage);
 else inventory(stage);
 // Exercise refusal without writing to either the original or the live journal.
 let refused=false;
 try{locked(stage,db=>rewrite(db,{...original,revision:original.revision+1},next))}
 catch(e){refused=e.stage==='stale source'}
 check(refused,'stale guard');
 if(!slot&&!equal(original,next))locked(stage,db=>rewrite(db,original,next));
 const result=read(stage);
 check(equal(result,next),'staged read');
 const code=require('../runtime/bundle.cjs').build();
 await cold(stage,result,code);
 check(equal(read(backup),original),'backup readability');
 verifySource(backup,hashes);
 const prepared={hashes,worker:hash(code),target:digest(result)};
 fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(prepared),{flag:'wx',mode:0o600,flush:true});
 for(const folder of [dir,vault]){
   const fd=fs.openSync(folder,'r');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 }
 return {slot:path.basename(dir),replayed:true,staleRejected:true,backup:true,desktopResume:true,phoneResume:true,map:true,worker:prepared.worker};
}
function recheck(live,vault,slot){
 check(/^migration-[a-z0-9]{6}$/i.test(slot),'slot');
 ensure(vault,true);
 const dir=path.join(vault,slot),backup=path.join(dir,'original'),stage=path.join(dir,'staged');
 ensure(dir,true);
 const receipt=path.join(dir,'receipt.json');ensure(receipt);
 const {hashes,target,worker}=JSON.parse(fs.readFileSync(receipt,'utf8'));
 verifySource(backup,hashes);
 const prior=read(backup),next=read(stage);
 check(worker===hash(require('../runtime/bundle.cjs').build())&&target===digest(next),'verified worker and stage');
 check(equal(verified(prior,current('dm-house43').open()),next),'verified replay');
 verifySource(live,hashes);
 const state=locked(live,db=>{
   if(db.prepare('SELECT body FROM plays WHERE id=?').get(prior.snapshot.play)?.body===JSON.stringify(next.snapshot))
     return 'already applied';
   verifySource(live,hashes);
   rewrite(db,prior,next);
   return 'applied';
 });
 verifySource(backup,hashes);
 return {state,recovery:true,reader:41};
}
async function rehearse(seed){
 require('../../../tools/architecture_audit/guidance/gate.cjs').requireGate('worker');
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-recovery-'));
 const live=path.join(root,'source'),vault=path.join(root,'recovery');
 try{
   fs.mkdirSync(live,{mode:0o700});
   await seed(live);
   check(fs.realpathSync(live)===live&&fs.realpathSync(root)===root,'source path');
   for(const name of files)check(fs.lstatSync(path.join(live,name)).nlink===1,'source alias');
   const before=inventory(live);
   const result=await prepare(live,vault);
   const verifiedStage=recheck(live,vault,result.slot);
   verifySource(live,before);
   return {...result,verifiedStage};
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
module.exports=Object.freeze({verified,rehearse});
if(require.main===module)throw Error('Use isolated recovery review. No owner journal selected.');
