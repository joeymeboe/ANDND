'use strict';
// Playwright transfers these two self-contained observers only into the
// disposable WebView and its first-party worker. Never return payloads.
function pageObserver(){
 if(globalThis.__qa42Window)return;
 const now=()=>performance.now(),rows=[],calls=[],active=new Map(),notices=new Map(),seen=new WeakSet();
 let ready=null,attached=false;
 const state=()=>typeof DMConnect==='undefined'?null:DMConnect;
 function install(){
   const api=state();
   if(!attached&&api&&typeof api.play==='function'){
     const original=api.play;
     function observed(...args){
       const cmd=args[0],c={op:cmd?.op,play:cmd?.play,start:now()};
       calls.push(c);
       function end(success){
         const i=calls.indexOf(c);if(i!==-1)calls.splice(i,1);
         if(c.row){c.row.returned=now();c.row.accepted=success}
       }
       try{
         const result=Reflect.apply(original,this,args);
         result.then(()=>end(true),()=>end(false));return result;
       }catch(e){end(false);throw e}
     }
     try{api.play=observed;attached=api.play===observed}catch{}
   }
   if(api?.local?.ready&&!api.local.loading){ready=now();return}
   if(now()<120000)setTimeout(install,35);
 }
 const listen=({data:x})=>{
   if(!x||typeof x!=='object')return;
   if(x.saveState===true){
     const row=notices.get(x.play);if(!row)return;
     if(x.status?.saveError){row.failed=true;notices.delete(x.play);return}
     if(x.status?.saving===false&&x.status.seq>row.seq&&x.status.saveError===null){
       row.clean=now();notices.delete(x.play);
     }
     return;
   }
   const req=active.get(x.id);
   if(!req||typeof x.ok!=='boolean'||Object.hasOwn(x,'rows'))return;
   const {row,play}=req;
   active.delete(x.id);row.replied=now();row.ok=x.ok;
   if(!x.ok||row.op==='resume')return;
   row.failed=!!x.status?.saveError;
   row.dirty=x.status?.saving===true;
   if(row.dirty&&!row.failed){
     row.seq=x.status.seq;
     const prev=notices.get(play);
     if(prev){prev.overlap=row.overlap=true}
     notices.set(play,row);
   }
 };
 const send=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(...args){
   const q=args[0];
   if(q?.op==='play'&&['resume','new','choose','rules','walk'].includes(q.command?.op)){
     if(!seen.has(this)){this.addEventListener('message',listen);seen.add(this)}
     const api=state(),op=q.command.op,play=q.play;
     const row={op,sent:now(),phase:api?.phase==='offline'?'offline':api?.phase==='online'?'online':'other'};
     const c=calls.filter(k=>k.op===op&&k.play===play&&!k.row);
     if(c.length===1){c[0].row=row;row.begin=c[0].start}
     const prior=notices.get(play);if(prior&&op!=='resume')prior.overlap=row.overlap=true;
     rows.push(row);active.set(q.id,{row,play});
   }
   return Reflect.apply(send,this,args);
 };
 globalThis.__qa42Window=()=>({ready,attached,origin:performance.timeOrigin,rows});
 if(document.readyState==='loading')addEventListener('DOMContentLoaded',install,{once:true});else install();
}
function workerObserver(){
 if(globalThis.__qa42Store)return;
 const rows=[],pending=new WeakMap(),db=IDBDatabase.prototype,obj=IDBObjectStore.prototype;
 const oldTx=db.transaction,oldPut=obj.put;
 const now=()=>performance.timeOrigin+performance.now();
 db.transaction=function(...args){
   const begin=now(),tx=Reflect.apply(oldTx,this,args);
   if(this.name==='andnd.house.saves.2'&&tx.mode==='readwrite'&&tx.durability==='strict'){
     const r={begin};pending.set(tx,r);
     tx.addEventListener('complete',()=>{r.end=now();r.complete=true},{once:true});
     tx.addEventListener('abort',()=>{r.end=now();r.complete=false},{once:true});
   }
   return tx;
 };
 obj.put=function(...args){
   const result=Reflect.apply(oldPut,this,args),row=pending.get(this.transaction);
   if(row&&this.name==='plays'&&typeof args[1]==='string'&&/^[a-f0-9]{32}$/.test(args[1])&&!row.primary){
     // Only a write of a play's primary key qualifies. Ignore probes,
     // pack installs, journal mirrors, loading cache and read transactions.
     row.primary=true;rows.push(row);
   }
   return result;
 };
 globalThis.__qa42Store=()=>rows;
}
module.exports={pageObserver,workerObserver};
