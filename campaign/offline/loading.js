// Disposable, device-local acceleration only. Nothing in this database is a
// bookmark, a save, a sync obligation or a source for the desktop receiver.
function LoadingCheckpoints(runtimeStamp,generation){
 'use strict';
 const {build,legacy,v2}=(/*build policy*/null)??{build:runtimeStamp};
 const allowed=id=>id===build||!!legacy&&id===legacy||!!v2&&id===v2;
 const schema='andnd.house.loading.1',table='points',encoder=new TextEncoder();
 const sessions=new WeakMap(),scheduled=new Map();
 let opening,keyPromise;
 function connect(){
   return opening??=new Promise((resolve,reject)=>{
     const req=indexedDB.open(schema,1);
     req.onupgradeneeded=()=>req.result.createObjectStore(table);
     req.onblocked=req.onerror=()=>reject(Error());
     req.onsuccess=()=>{
       const db=req.result;
       db.onversionchange=db.onclose=()=>{opening=null;keyPromise=null;db.close()};
       resolve(db);
     };
   }).catch(e=>{opening=null;throw e});
 }
 async function access(write,fn){
   const db=await connect();
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(table,write?'readwrite':'readonly');
     const result=fn(tx.objectStore(table));
     tx.oncomplete=()=>resolve(result?.result);
     tx.onabort=()=>reject(Error());
   });
 }
 function key(){
   return keyPromise??=(async()=>{
     const existing=await access(false,s=>s.get('signing'));
     if(existing)return existing;
     const fresh=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
     const prior=await access(true,s=>{
       const request=s.get('signing');
       request.onsuccess=()=>{if(!request.result)s.add(fresh,'signing')};
       return request;
     });
     return prior||fresh;
   })().catch(e=>{keyPromise=null;throw e});
 }
 function session(runtime){
   if(!sessions.has(runtime))sessions.set(runtime,new Map());
   return sessions.get(runtime);
 }
 // Never rely on an unsigned outer build tag, or on a signature alone
 // without matching the embedded reader, pack generation and owner.
 async function verify(record,play){
   if(!record||!allowed(record.build))return null;
   if(!await crypto.subtle.verify('HMAC',await key(),record.mac,encoder.encode(record.text)))return null;
   const [format,source,pack,owner,value]=JSON.parse(record.text);
   if(format!==schema||source!==record.build||pack!==generation||owner!==play)return null;
   if(source!==legacy?!(value?.ledger&&value.dice):!value||Object.hasOwn(value,"ledger")||Object.hasOwn(value,"dice"))return null;
   return value;
 }
 async function load(runtime,play,stage,options){
   const current=session(runtime),head=current.get(play);
   if(head&&runtime.hasHead(play,head)){stage?.(6,2);return}
   current.delete(play);
   stage?.(6,1);
   let timer,open=true,reason=0;
   try{
     // Try a retained generation after a damaged or incompatible replacement.
     // A late read never primes an evicted, failed or replaced runtime.
     await Promise.race([
       (async()=>{
         for(const slot of [play,[play,'previous']]){
           try{
             const record=await access(false,s=>s.get(slot));
             if(!open)return;
             if(!record){reason||=3;continue}
             if(!allowed(record.build)){reason=4;continue}
             reason=5;stage?.(7);
             const value=await verify(record,play);
             if(!open)return;
             if(!value)continue;
             const loaded=runtime.prime(play,value,options);
             // Re-issue legacy and fallback evidence after journal validation.
             if(slot===play&&record.build===build)current.set(play,loaded);
             reason=7;return;
           }catch{if(!open)return;reason=5}
         }
       })(),
       new Promise(resolve=>{timer=setTimeout(()=>{reason=6;resolve()},1000)})
     ]);
   }catch{/* Normal replay still adjudicates the save. */}
   finally{open=false;clearTimeout(timer);stage?.(7,reason||5)}
 }
 // Only rotate a verified prior generation. Commit the pair together and
 // abandon a stale replacement if another worker changed the slot meanwhile.
 async function publish(play,record,task){
   const old=await access(false,s=>s.get(play));
   const valid=await verify(old,play).catch(()=>null);
   if(scheduled.get(play)!==task)return false;
   let written=false;
   await access(true,s=>{
     const request=s.get(play);
     request.onsuccess=()=>{
       const latest=request.result;
       if(scheduled.get(play)!==task||old?.text!==latest?.text||old?.build!==latest?.build)return;
       if(valid)s.put(old,[play,'previous']);
       s.put(record,play);written=true;
     };
   });
   return written;
 }
 function save(runtime,play,raw,immediate){
   const current=session(runtime);
   const prior=scheduled.get(play);
   if(prior)clearTimeout(prior.timer);
   const task={};
   scheduled.set(play,task);
   task.timer=setTimeout(async()=>{
     try{
       if(scheduled.get(play)!==task||!raw)return;
       const head=runtime.captureHead(play,raw);
       if(!head||current.get(play)===head)return;
       const point=runtime.capture(play,raw);
       if(!point||point.links.at(-1)[0]!==head)return;
       const text=JSON.stringify([schema,build,generation,play,point]);
       // Reserve room for continued play before using spare quota for a cache.
       const space=await globalThis.navigator?.storage?.estimate?.();
       if(space&&space.quota-space.usage<2*(text.length+4*raw.length))return;
       const mac=await crypto.subtle.sign('HMAC',await key(),encoder.encode(text));
       if(scheduled.get(play)!==task)return;
       if(await publish(play,{build,text,mac},task))current.set(play,head);
     }catch{/* The journal was already committed. Cache failure cannot fail a move. */}
     finally{if(scheduled.get(play)===task)scheduled.delete(play)}
   },immediate?0:400);
 }
 return {load,save};
}
