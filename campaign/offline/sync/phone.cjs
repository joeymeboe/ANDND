'use strict';
// Worker-private. A single compare/exchange publishes both save and outbox.
// Live stores retain an immutable value until their ordered writer encodes it.
const {randomBytes}=require('node:crypto');
const {check,token,sha,digest,hash,keys,integer,encode,decode,packet,slice,requestSize,batchLimit}=require('./common.cjs');
const obligations=require('./reports.cjs');
const {bind}=require('./engine.cjs');
// Opaque handles cannot be supplied by a message or cloned to another worker.
// The map belongs to the installed runtime and retains no superseded handles.
const liveValues=new WeakMap();
function localData(play,value){
 const data=typeof value==='string'?JSON.parse(value).data:liveValues.get(value);
 check(data?.play===play);
 return data;
}
function snapshot(data){
 const value=Object.freeze(()=>{});
 liveValues.set(value,require('../../game-runtime.cjs').Area.freeze(data));
 return value;
}
async function encodeLocal(play,value){
 if(typeof value==='string')return value;
 const body=JSON.stringify(localData(play,value));
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
 const seal=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 return '{"data":'+body+',"seal":"'+seal+'"}';
}
// Clone only mutable containers. State, proofs and individual operation
// records are immutable. A route can continue appending after each publish.
function fork(data){
 const result={...data};
 for(const k of ['queue','seen','backups','reports','confirmed'])if(data[k])result[k]=data[k].slice();
 return result;
}
function open({dm,generation,store,page=40960}){
 check(integer(page)&&page>=1024&&page<=40960&&page%4===0);
 const engine=bind(dm,generation);
 // A route has one writer. Preserve the original per-choice replay format,
 // but stage immutable checkpoints privately and seal only reached prefixes.
 // Queue entries beyond the cursor are never visible to request() or sync.
 let flight=null;
 // Retain only the last immutable read. Writers always parse their own
 // copy and still compare/exchange against the bytes they actually read.
 let verified;
 function load(play,readonly=false){
   check(token(play));
   const raw=store.read(play),live=store.live===true;
   if(raw===null)return {raw,local:null,base:null,queue:[],offset:0,part:null,seen:[],reports:[],backups:[],conflict:null};
   if((readonly||live)&&verified?.play===play&&verified.raw===raw)return readonly?verified:fork(verified);
   if(live&&typeof raw!=='string'){
     const data=localData(play,raw);
     verified=Object.freeze({...data,raw});
     return readonly?verified:fork(verified);
   }
   const {data,seal}=JSON.parse(raw);
   check(data.play===play&&seal===digest(data));
   if(readonly||live){
     verified=require('../../game-runtime.cjs').Area.freeze({...data,raw});
     return readonly?verified:fork(verified);
   }
   return {...data,raw};
 }
 function save(play,s){
   const {raw,...data}=s;data.play=play;
   const text=store.live===true?snapshot(flight?.s===s?fork(data):data):JSON.stringify({data,seal:digest(data)});
   store.write(play,raw,text);
   s.raw=text;
 }
 function begin(play){
   check(!flight);
   const s=load(play);
   check(s.local&&compatible(s)&&(!s.conflict||s.keepLocal));
   flight={play,s,rows:[],current:s.local,last:null,seen:new Set(s.seen.map(x=>x.operation))};
   function advance(n){
     check(flight?.s===s&&Number.isInteger(n)&&n>0&&n<=flight.rows.length);
     for(const {row,next,key} of flight.rows.splice(0,n)){
       check(row.base===s.local.digest);
       flight.last={prior:s.local,q:row.q,next};
       s.local=next;s.queue.push(row);s.seen.push({operation:row.q.operation,key});
     }
     s.synced=false;s.part=null;
   }
   function publish(n){advance(n);save(play,s)}
   // Freeze the reached prefix synchronously. The worker runs the returned
   // closure in its ordered write chain, so s.raw is the preceding CAS even
   // when more steps have already advanced the in-memory reducer.
   function prepare(n){
     check(store.live!==true);
     advance(n);
     const {raw,...data}=s;
     const body=JSON.stringify(data);
     return async()=>{
       const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
       const seal=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
       const text='{"data":'+body+',"seal":"'+seal+'"}';
       store.write(play,s.raw,text);
       s.raw=text;
       return text;
     };
   }
   function edge(n){
     // Stop exactly on the last published group can reuse its final
     // transition even while a longer route is staged privately.
     if(n===0&&flight?.s===s&&flight.last)return flight.last;
     check(flight?.s===s&&Number.isInteger(n)&&n>0&&n<=flight.rows.length);
     const {row,next}=flight.rows[n-1];
     return {prior:n===1?s.local:flight.rows[n-2].next,q:row.q,next};
   }
   function trim(n){
     check(flight?.s===s&&Number.isInteger(n)&&n>=0&&n<=flight.rows.length);
     for(const {row} of flight.rows.splice(n))flight.seen.delete(row.q.operation);
     flight.current=flight.rows.at(-1)?.next??s.local;
   }
   return {publish,prepare,edge,trim,close(){if(flight?.s===s)flight=null}};
 }
 function compatible(s){return !s.local||engine.matches(s.local)}
 function status(play){
   const s=load(play,true),pending=s.queue.length;
   const state=!compatible(s)||s.incompatible?'incompatible':s.conflict?'conflict':
     !s.local?'unprepared':pending?'pending':s.synced?'synced':'ready';
   return {state,pending,ready:!!s.local&&compatible(s),reports:s.reports.length};
 }
 function checkpoint(play,onVerified){
   const saved=load(play,true),{local}=saved;
   if(!local)return null;
   const proof=engine.inspect(local);
   if(onVerified)onVerified(proof,saved);
   return local;
 }
 function linkedSource(play,source){
   const s=load(play,true),cp=s.local;
   if(!cp||!compatible(s)||s.conflict||s.incompatible||cp.snapshot.state.play.campaign||
      source?.version!==1||source.play!==play||cp.play!==play||source.digest!==cp.digest||
      source.revision!==cp.revision||source.head!==cp.snapshot.head)return false;
   // Only the verified original may be opened. A linked projection has
   // neither a complete event log nor authority to change the local copy.
   const {state,stamp}=engine.inspect(cp);
   return !!state.play.ending&&state.play.ending===source.ending&&stamp===source.stamp;
 }
 function commit(input,onChoice){
   if(store.live===true)input=structuredClone(input);
   const {play,operation}=input;
   if(flight)check(flight.play===play&&input.op==='choose');
   const s=flight?.s??load(play);
   check(compatible(s)&&(!s.conflict||s.keepLocal)&&token(operation));
   const key=digest(input),prior=!flight&&s.seen.find(x=>x.operation===operation);
   if(flight)check(!flight.seen.has(operation));
   if(prior){check(prior.key===key);return checkpoint(play)}
   const q=input.op==='new'&&!Object.hasOwn(input,'seed')?{...input,seed:randomBytes(4).readUInt32BE()}:input;
   const current=flight?.current??s.local;
   const {row,next}=engine.entry(current,q);
   if(onChoice&&q.op==='choose')onChoice(current);
   encode(row); // do not accept a change that cannot be transported
   if(flight){flight.seen.add(operation);flight.rows.push({row,next,key});flight.current=next;return next}
   s.local=next;s.queue.push(row);s.seen.push({operation,key});
   s.synced=false;s.part=null;save(play,s);return next;
 }
 function outgoing(play,s,limit=0){
   check(compatible(s)&&!s.conflict);
   const base={op:'sync',...engine.scope,play,page};
   if(s.queue.length&&!s.part){
     // Never split a batch or abandon a partially transferred put. UTF-8
     // byte counts include the array brackets, commas and base64 expansion.
     if(!s.offset&&limit>=2&&s.queue.length>=2){
       let count=0,bytes=2;
       for(const row of s.queue){
         if(count===limit)break;
         bytes+=Buffer.byteLength(JSON.stringify(row),'utf8')+(count?1:0);
         if(bytes>page/4*3)break;
         count++;
       }
       if(count>=2)return {...base,kind:'batch',count,...slice(encode(s.queue.slice(0,count)),0,page)};
     }
     const row=s.queue[0],text=encode(row);
     return {...base,kind:'put',operation:row.q.operation,...slice(text,s.offset%page?0:s.offset,page)};
   }
   return {...base,kind:'get',have:s.queue.length?null:s.local?.digest??null,
     offset:s.part?.page===page?s.part.text.length:0,transfer:s.part?.page===page?s.part.transfer:null};
 }
 function request(play,batch=false){
   const q=outgoing(play,load(play),batch===true?batchLimit:0);requestSize(q);return q;
 }
 function follows(local,remote){
   if(!local)return true;
   const a=local.snapshot.state.play,b=remote.snapshot.state.play;
   return a.campaign===b.campaign&&a.seed===b.seed&&digest(local.snapshot.draft)===digest(remote.snapshot.draft)&&
     digest(local.snapshot.initialRules??null)===digest(remote.snapshot.initialRules??null)&&
     local.revision<=remote.revision&&digest(a.history)===digest(b.history.slice(0,a.history.length))&&
     (local.prefs.revision<remote.prefs.revision||digest(local.prefs)===digest(remote.prefs));
 }
 function acknowledge(play,s,receipts){
   // Keep the proof of the last common checkpoint plus confirmed rows.
   // Replaying the whole campaign in a cold worker for every acknowledgement
   // used to outlast the worker watchdog on long saves.
   let cursor=s.confirmed?.at(-1)?.after??s.base?.digest??null;
   for(let i=0;i<receipts.length;i++){
     const ack=receipts[i],row=s.queue[i];
     check(row.base===cursor&&ack.state==='ack'&&ack.play===play&&ack.operation===row.q.operation&&
       ack.transfer===hash(encode(row))&&ack.after===row.after&&
       ack.revision===row.revision&&ack.ruleRevision===row.ruleRevision);
     cursor=row.after;
   }
   check(cursor===(s.queue[receipts.length]?.base??s.local.digest));
   const accepted=s.queue.splice(0,receipts.length);
   s.offset=0;s.synced=!s.queue.length;
   if(s.synced){s.base=s.local;delete s.confirmed}
   else (s.confirmed??=[]).push(...accepted);
 }
 function common(s){
   let cp=s.base;
   for(const row of s.confirmed??[]){
     check((cp?.digest??null)===row.base);
     cp=engine.entry(cp,row.q,row.after).next;
     check(cp.digest===row.after);
   }
   return cp;
 }
 function receive(q,result){
   const play=q.play,s=load(play);
   // A delayed response cannot replace a newer local decision or a resolved fork.
   if(s.conflict||!compatible(s))return false;
   // Local progress can have extended the queue during the exchange.
   // Compare exactly the sent prefix without including newer operations.
   const count=q.kind==='batch'?q.count:0;
   check(integer(count)&&count<=batchLimit);
   if(digest(outgoing(play,s,count))!==digest(q))return true;
   let more=true;s.incompatible=false;
   if(result.state==='incompatible'||result.state==='missing'){
     s.incompatible=true;more=false;
   }else if(result.state==='current'){
     check(q.kind==='get'&&sha(q.have)&&q.have===result.digest&&!s.queue.length);
     s.synced=true;s.part=null;more=false;
   }else if(result.state==='more'){
     check(q.kind==='put'&&result.transfer===q.transfer&&integer(result.offset)&&
       result.offset<q.total&&result.offset%q.page===0&&(result.offset<q.offset||result.offset===q.offset+q.data.length));
     s.offset=result.offset;
   }else if(result.state==='ack'){
     check(q.kind==='put');acknowledge(play,s,[result]);
   }else if(result.state==='batch'){
     check(q.kind==='batch'&&result.play===play&&result.transfer===q.transfer&&
       Array.isArray(result.receipts)&&result.receipts.length>0&&result.receipts.length<=count);
     acknowledge(play,s,result.receipts);
   }else{
     check(result.state==='checkpoint');packet(result,page);
     const part=result.offset===0?'':s.part?.text;
     check(result.offset===0||q.kind==='get'&&q.transfer===result.transfer&&result.offset===part?.length&&
       s.part.total===result.total);
     const text=part+result.data;
     if(text.length<result.total)s.part={page,transfer:result.transfer,total:result.total,text};
     else{
       if(hash(text)!==result.transfer){
         // Discard only the incomplete download. Retry from offset zero.
         const reset=load(play);reset.part=null;save(play,reset);
         // The worker stages writes until its outer durable compare/exchange.
         // Signal exactly this reset so it survives the transport error.
         throw Object.assign(Error('Offline transfer mismatch.'),{resetPartial:true});
       }
       const remote=decode(text);check(remote.play===play);engine.inspect(remote);
       s.part=null;s.offset=0;more=false;
       if(s.queue.length||!follows(s.local,remote))s.conflict=remote;
       else{s.local=remote;s.base=remote;s.synced=true}
     }
   }
   save(play,s);return more;
 }
 async function sync(play,send,batch=false){
   const state=load(play);
   if(state.conflict||!compatible(state))return status(play);
   let more=true;
   while(more){
     const q=request(play,batch);more=receive(q,await send(q));
   }
   return status(play);
 }
 function branches(play){
   const s=load(play);
   return {local:s.local,common:common(s),remote:s.conflict,backups:s.backups};
 }
 function resolve(play,selected,remoteDigest){
   const s=load(play);check(s.conflict&&s.conflict.digest===remoteDigest&&compatible(s));
   check(selected==='desktop'||selected==='phone');
   s.backups.push({local:s.local,remote:s.conflict,common:common(s),queue:s.queue,seen:s.seen});
   if(selected==='desktop'){
     delete s.confirmed;
     s.local=s.base=s.conflict;s.queue=[];s.seen=[];s.conflict=null;s.keepLocal=false;s.synced=false;
   }else{
     // Continue the selected local history without authorizing any overwrite.
     s.keepLocal=true;
   }
   save(play,s);return s.local;
 }
 function report(play,q){
   const s=load(play);
   if(obligations.queue(play,s.reports,q))save(play,s);
 }
 function confirmReport(play,q,reply){
   const s=load(play),i=s.reports.findIndex(v=>digest(v)===digest(q));
   if(i<0||!obligations.confirmed(play,q,reply))return false;
   s.reports.splice(i,1);save(play,s);return true;
 }
 // The writer supplies a validated durable receipt. A flight that began
 // during its CAS continues on the original working token. Prepare the
 // merge once on the receipt lane, never parse envelopes on each publish.
 function prepareReceipt(play,beforeRaw,receiptRaw){
   const before=localData(play,beforeRaw),receipt=localData(play,receiptRaw);
   const n=before.queue.length-receipt.queue.length;
   const parent=s=>s.confirmed?.at(-1)?.after??s.base?.digest??null;
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   check(n>=0&&!before.conflict&&!receipt.conflict&&before.local.digest===receipt.local.digest&&
     same(receipt.queue,before.queue.slice(n))&&
     (before.queue[n]?.base??before.local.digest)===parent(receipt));
   // Compare imported prefixes exactly once. Later reached groups retain
   // the same immutable rows by identity, even after a stop or trim.
   let checked;
   return value=>{
     const current=localData(play,value);
     check(compatible(current)&&!current.conflict&&before.base?.digest===current.base?.digest&&
       (current.queue[before.queue.length]?.base??current.local.digest)===before.local.digest);
     if(!checked){
       check(same(before.confirmed,current.confirmed)&&same(before.queue,current.queue.slice(0,before.queue.length)));
       checked={queue:current.queue.slice(0,before.queue.length),confirmed:current.confirmed??[]};
     }else{
       check(checked.queue.every((row,i)=>row===current.queue[i])&&
         checked.confirmed.length===(current.confirmed?.length??0)&&
         checked.confirmed.every((row,i)=>row===current.confirmed[i]));
     }
     const queue=current.queue.slice(n);
     const data={...current,queue,base:receipt.base,synced:!queue.length&&receipt.synced,
       incompatible:receipt.incompatible,part:null,offset:receipt.offset,lastBackup:receipt.lastBackup};
     if(receipt.confirmed)data.confirmed=receipt.confirmed;
     else delete data.confirmed;
     return snapshot(data);
   };
 }
 function rebaseLocal(play,value,beforeRaw,receiptRaw){
   return prepareReceipt(play,beforeRaw,receiptRaw)(value);
 }
 return {status,checkpoint,linkedSource,commit,begin,request,receive,sync,branches,resolve,report,confirmReport,
   encodeLocal,prepareReceipt,rebaseLocal,needsContent:play=>!!load(play,true).local?.snapshot?.state?.play?.journey,
   reports:play=>load(play).reports};
}
module.exports={open,localData};
