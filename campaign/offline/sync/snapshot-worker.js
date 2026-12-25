// Runs inside the signed save worker, including its read-only gameplay helper.
// Only framed bytes and bounded progress cross the page. Transfer state has
// separate keys, so a post-save upload cannot block a strict gameplay commit.
function SnapshotOutbox(transaction,scope){
 const {generation,revision:reader,rules}=scope;
 const page=40960,enc=new TextEncoder(),key='snapshot-1',pin='rescue-146';
 const ensure=(ok,code='backup-record')=>{if(!ok)throw Error(code)};
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),
   b=>b.toString(16).padStart(2,'0')).join('');
 const digest=value=>hash(JSON.stringify(value));
 const read=(play,name)=>transaction(false,(s,done)=>{
   const q=s.get(Array.isArray(name)?name:[play,name]);q.onsuccess=()=>done(q.result);
 });
 // The existing flight key now holds a small cursor. The transfer digest
 // names immutable pages. All page changes and cursor changes commit together.
 const part=(play,job,i)=>[play,'snapshot-page',job.transfer,i];
 const same=(a,b)=>a===undefined||b===undefined?a===b:
   a.transfer===b.transfer&&a.kind===b.kind&&a.offset===b.offset&&a.total===b.total&&
   a.after===b.after&&a.proof===b.proof&&a.parent===b.parent;
 async function update(play,expected,apply){
   const changed=await transaction(true,(s,done)=>{
     const live=s.get([play,key]);
     live.onsuccess=()=>{
       if(!same(live.result,expected)){done(false);return}
       apply(s);done(true);
     };
   });
   ensure(changed,'backup-receipt');
 }
 async function stage(play,flight,expected){
   const {text,...metadata}=flight;
   ensure(text.length>0&&text.length<=64*1024*1024&&metadata.offset%page===0&&
     metadata.offset>=0&&metadata.offset<text.length);
   if(expected)ensure(await hash(text)===metadata.transfer);
   const job={...metadata,total:text.length};
   const pages=await Promise.all(Array.from({length:Math.ceil(text.length/page)},async(_,n)=>{
     const data=text.slice(n*page,(n+1)*page);
     return {data,partHash:await hash(data)};
   }));
   await update(play,expected,s=>{
     if(expected&&!expected.text)remove(s,play,expected);
     pages.forEach((record,n)=>s.put(record,part(play,job,n*page)));
     s.put(job,[play,key]);
   });
   return job;
 }
 function remove(s,play,job){
   if(!job.text){
     ensure(Number.isSafeInteger(job.total)&&job.total>0&&job.total<=64*1024*1024);
     for(let i=0;i<job.total;i+=page)s.delete(part(play,job,i));
   }
   s.delete([play,key]);
 }
 // Called inside the journal compare/exchange, so a failed or superseded
 // receipt never consumes the immutable flight. No auxiliary journal writer.
 function complete(s,play,job){
   const live=s.get([play,key]);
   live.onsuccess=()=>{
     if(!same(live.result,job)){s.transaction.abort();return}
     remove(s,play,job);s.delete([play,'full-146']);
   };
 }
 // Freeze the original keys once, before conversion or any journal write.
 // Never interpret a damaged record or pick a winner while copying it.
 function preserve(play){
   return transaction(true,(s,done)=>{
     const held=s.getKey([play,pin]);
     held.onsuccess=()=>{
       if(held.result!==undefined){done(true);return}
       const names=[play,[play,1],[play,2],[play,'before-144']];
       const reads=names.map(k=>s.get(k));
       reads.at(-1).onsuccess=()=>{
         const records=reads.map(r=>r.result??null);
         if(records.some(v=>v!==null))s.put({v:1,play,records},[play,pin]);
         done(true);
       };
     };
   });
 }
 async function encode(value){
   let bytes=enc.encode(JSON.stringify(value)),codec='json';
   ensure(bytes.length<=64*1024*1024,'backup-size');
   if(typeof CompressionStream==='function'&&bytes.length>2048){
     const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
     const smaller=new Uint8Array(await new Response(stream).arrayBuffer());
     if(smaller.length<bytes.length){bytes=smaller;codec='gzip'}
   }
   ensure(bytes.length<=48*1024*1024,'backup-size');
   let str='';
   for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384));
   const text=btoa(str);
   return {text,codec,transfer:await hash(text),offset:0};
 }
 async function source(raw,play){
   const {seal,data}=JSON.parse(typeof raw==='function'?await raw():raw);
   ensure(data.play===play&&data.local?.play===play&&seal===await digest(data)&&!data.conflict);
   return data;
 }
 const parent=s=>s.confirmed?.at(-1)?.after??s.base?.digest??null;
 async function snapshot(play,s,full=false){
   const cp=s.local;
   // The checkpoint contains the whole history. Only reuse a prefix
   // already verified by this protocol and held by both peers.
   const base=parent(s);
   let skip=0;
   if(!full&&base&&base===s.lastBackup&&base===s.base?.digest&&!await read(play,'full-146')){
     const prior=s.base.snapshot.state.play.history,history=cp.snapshot.state.play.history;
     if(prior.length&&JSON.stringify(prior)===JSON.stringify(history.slice(0,prior.length))){
       skip=prior.length;cp.snapshot.state.play.history=history.slice(skip);
     }
   }
   const proof=await digest(s.queue);
   return {kind:'snapshot',after:cp.digest,revision:cp.revision,ruleRevision:cp.prefs.revision,
     parent:base,count:s.queue.length,proof,
     ...await encode({v:1,play,cp,parent:base,rows:s.queue,skip})};
 }
 function matchesPrefix(s,job,proof){
   return parent(s)===job.parent&&s.queue.length>=job.count&&proof===job.proof&&
     (s.queue[job.count]?.base??s.local.digest)===job.after;
 }
 async function repair(play,job,raw){
   // Never splice the authoritative queue to repair derived bytes. If a
   // receipt was lost, the desktop can recognize its exact committed prefix
   // in the full replacement, including any newer locally sealed decisions.
   let flight;
   if(job.kind==='rescue'){
     const rescue=await read(play,pin);
     ensure(rescue?.play===play&&rescue.v===1);
     flight={kind:'rescue',...await encode(rescue)};
   }else{
     const s=await source(raw,play);
     ensure(matchesPrefix(s,job,await digest(s.queue.slice(0,job.count))));
     flight=await snapshot(play,s,s.local.digest!==job.after);
   }
   if(flight.transfer===job.transfer)flight.offset=job.offset;
   return stage(play,flight,job);
 }
 async function request(play,raw,rescueOnly=false){
   let job=await read(play,key);
   if(!job&&!await read(play,'rescued-146')){
     const rescue=await read(play,pin);
     if(rescue){
       job=await stage(play,{kind:'rescue',...await encode(rescue)});
     }
   }
   if(job?.kind!=='rescue'){
     if(rescueOnly)return null;
     // Old workers cleared a completed flight on the next request. Check
     // only during migration or for callers without atomic journal cleanup.
     let s;
     if(job&&(job.text!==undefined||typeof raw!=='function')){
       s=await source(raw,play);
       if(s.lastBackup===job.after){
         await update(play,job,store=>remove(store,play,job));job=null;
       }
     }
     if(!job){
       s??=await source(raw,play);
       const cp=s.local;
       if(!s.queue.length&&s.lastBackup===cp.digest)return null;
       job=await stage(play,await snapshot(play,s));
     }
   }
   if(job.text!==undefined)job=await stage(play,job,job);
   for(let attempt=0;attempt<2;attempt++){
     const {kind,offset,transfer,codec,total}=job;
     const record=await read(play,part(play,job,offset));
     if(typeof record?.data==='string'&&record.data.length===Math.min(page,total-offset)&&
       record.partHash===await hash(record.data)){
       return {op:'sync',v:2,generation,reader,rules,kind,play,page,offset,transfer,codec,
         total,data:record.data,partHash:record.partHash};
     }
     ensure(!attempt);
     job=await repair(play,job,raw);
   }
 }
 async function receive(q,r,raw){
   const {play,transfer,kind}=q,job=await read(play,key);
   ensure(job?.transfer===transfer&&job.kind===kind&&q.offset===job.offset&&
     r.play===play&&r.transfer===transfer,'backup-receipt');
   if(r.state==='more'){
     ensure(Number.isSafeInteger(r.offset)&&r.offset>=0&&r.offset<(job.text?.length??job.total)&&
       r.offset%page===0&&r.offset!==job.offset,'backup-receipt');
     if(job.text!==undefined)await stage(play,{...job,offset:r.offset},job);
     else await update(play,job,s=>s.put({...job,offset:r.offset},[play,key]));
     return {more:true};
   }
   if(kind==='rescue'){
     ensure(r.state==='rescued','backup-receipt');
     await update(play,job,s=>{s.put(transfer,[play,'rescued-146']);remove(s,play,job)});
     return {more:true};
   }
   if(r.state==='full'){
     await update(play,job,s=>{s.put(true,[play,'full-146']);remove(s,play,job)});
     return {more:true};
   }
   ensure(r.state==='backed'&&['parent','after','revision','ruleRevision','count','proof'].every(k=>r[k]===job[k]),
     'backup-receipt');
   const s=await source(raw,play);
   const rows=s.queue.slice(0,r.count);
   ensure(matchesPrefix(s,job,await digest(rows)),'backup-receipt');
   s.queue.splice(0,r.count);
   s.synced=!s.queue.length;s.incompatible=false;s.part=null;s.offset=0;
   if(s.synced){s.base=s.local;delete s.confirmed}
   else (s.confirmed??=[]).push(...rows);
   s.lastBackup=r.after;
   // Keep the exact flight until the journal CAS wins. A concurrent move
   // may win it instead. In that case re-fetch the same durable receipt.
   return {more:!s.synced,flight:job,after:JSON.stringify({data:s,seal:await digest(s)})};
 }
 // A verified download can extend an inactive campaign. Once its local
 // view is in use even a valid extension must go through branch selection.
 // Preserve the original local state and all pending reports verbatim.
 async function activeCheckpoint(before,after){
   const prior=JSON.parse(before).data,next=JSON.parse(after).data;
   if(next.conflict||next.local.digest===prior.local.digest)return after;
   ensure(prior.play===next.play&&next.local.play===prior.play&&!prior.conflict);
   const data={...prior,part:null,offset:0,conflict:next.local,keepLocal:false};
   return JSON.stringify({data,seal:await digest(data)});
 }
 return {preserve,request,receive,complete,activeCheckpoint};
}
