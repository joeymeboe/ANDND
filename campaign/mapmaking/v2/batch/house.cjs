'use strict';
// Room queue for the current playtest. Authority and bindings are independent
// of visible geometry. Only a separate reviewer can move a trial into a batch.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const R=require('../release/rehearse.cjs'),P=require('../review/reconcile/proof.cjs');
const {sameAuthority}=require('../../index.cjs');
const root=path.join(P.base,'finish'),file=(...p)=>path.join(root,...p);
const get=(...p)=>fs.existsSync(file(...p))?C.read(file(...p)):null;
const save=(v,...p)=>{const f=file(...p);fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});C.atomic(f,v)};
function load(filter=[],target=process.env.ROOM_STAGE||M.liveName()){
 const roster=get('roster.json'),original=M.release(M.liveName()),stage=M.release(target);
 const source=path.join(P.base,'../v1/root/inputs.json');
 assert.equal(P.sum(source),roster.source);assert.equal(P.sum(path.join(P.base,'build/assessment.json')),roster.assessment);
 const {register}=C.read(source),current=C.current(),host=P.host(stage);
 assert.deepEqual(current,C.current(M.catalog(original)));
 for(const [id,pin] of Object.entries(roster.prior))assert.equal(current.rooms[id],pin);
 const rows=[];
 for(const r of roster.rows){
   const {id,owner,ordinal}=r,key=owner+'.'+ordinal;
   if(filter.length&&!filter.some(x=>[id,key,String(owner)].includes(x)))continue;
   const dir=get('edits',id,'ready.json')?'edits/'+id:'chat'+owner+'/'+id,ready=get(dir,'ready.json'),hold=get(dir,'hold.json');
   const supersedes=ready?.supersedes;
   const revise=current.rooms[id]&&supersedes===current.rooms[id]&&ready.digest!==supersedes;
   const row={id,key,dir,task:r.task,supersedes,status:current.rooms[id]&&!revise?'live':ready?'ready':hold?'held':'pending'};
   rows.push(row);if(!ready||row.status==='live')continue;
   try{
     const {digest,record}=C.describe(get(dir,'candidate.json'));
     assert.equal(ready.id,id);assert.equal(record.scene.room,id);assert.equal(digest,ready.digest);
     assert(!record.review.preview&&!record.registered.outline.preview,'preview');
     assert(sameAuthority(register.rooms[id],record.registered,register),'authority mismatch');
     if(dir.startsWith('edits/'))assert.equal(ready.original,get('chat'+owner,id,'ready.json').digest);
     const notes=P.sum(file(dir,'notes.md'));
     const out='trials/'+digest+'/'+host,visit=get(out,'visit.json'),visual=get(out,'visual.json');
     Object.assign(row,{digest,record,out,visit,visual,notes});
     if(visit)row.status=!visit.ok?'failed':visual?'review':'render';
   }catch(e){row.status='invalid';row.reason=e.message.slice(0,130)}
 }
 return {roster,original,stage,target,host,current,rows};
}
function visit(q,pin){
 const rows=q.rows.filter(r=>r.status==='ready');
 if(!rows.length)return;
 const records={},pins={};
 for(const r of rows){records[r.id]=r.record;pins[r.id]=r.digest}
 R.isolate(q.stage,(snapshot,store)=>{
   C.publish(store,records,pins,C.current(store).head);
   const runner=require('./explore.cjs').open({previous:q.original,snapshot,pin});
   try{
     for(const r of rows){
       const start=Date.now(),a=runner.visit(r.id);
       const v={id:r.id,digest:r.digest,ok:a.ok,host:q.host,stage:a.stage,reason:a.reason,metrics:a.metrics,ms:Date.now()-start};
       if(a.ok){
         const folder=fs.mkdtempSync(path.join(P.base,'render-'));
         C.atomic(path.join(folder,'frames.json'),[a.entry,a.after]);
         v.capture=path.basename(folder);v.frame=P.frames(folder);
       }
       save(v,r.out,'visit.json');console.log(r.key,v.capture||[v.stage,v.reason],v.ms);
     }
   }finally{runner.close()}
 });
}
async function render(q){
 for(const r of q.rows.filter(r=>r.status==='render')){
   const v=r.visit,dir=path.join(P.base,v.capture);
   try{
     assert.deepEqual(v.frame,P.frames(dir));
     // Consuming the sole inspection can also leave an empty tray. The
     // return marker then requires walking back to its witnessed landing.
     const [entry,after]=C.read(path.join(dir,'frames.json'));
     const consumed=entry.portals.length===1&&!after.portals.length&&v.metrics.inspections>0&&v.metrics.returnSteps>0;
     await require('../release/render.cjs').render(v.capture,q.target,
       (v.metrics.returnControl==='named-action'||consumed)&&v.metrics.returnVerified&&v.metrics.reentryVerified);
     save({host:q.host,frame:v.frame,images:P.images(dir)},r.out,'visual.json');console.log(r.key,v.capture);
   }catch(e){console.log(r.key,e.message.slice(0,190));process.exitCode=1}
 }
}
function status(q){
 const groups={};
 for(const r of q.rows){
   const msg=[r.status,r.reason||r.visit?.reason].filter(Boolean).join(' ');
   (groups[msg]??=[]).push(r.key);
 }
 console.log(Object.keys(q.current.rooms).length,'live');
 for(const [state,keys] of Object.entries(groups))console.log(state,keys.length,keys.join(' '));
}
module.exports={load,save,file,get,visit,render,status};
if(require.main===module){
 process.umask(0o077);
 const [action,...args]=process.argv.slice(2),q=load(args);
 assert(['status','visit','render'].includes(action));
 ({visit,render,status})[action](q);
}
