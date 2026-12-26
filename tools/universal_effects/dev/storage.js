// Private development origin only. Append-only command records, a verified
// predecessor, and a second disposable offline replica. No production adapter.
async function Storage74(engine){
 'use strict';
 const check=(ok,why='Checkpoint mismatch. Progress kept.')=>{if(!ok)throw Error(why)};
 const hash=Grant74.mark;
 const db=await new Promise((resolve,reject)=>{
   const open=indexedDB.open('andnd-development-74',1);
   open.onupgradeneeded=()=>{for(const id of ['local','replica','ops','mail','seen'])open.result.createObjectStore(id)};
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>resolve(open.result);
 });
 db.onversionchange=()=>db.close();
 const active='current';
 const stored=s=>({s,h:engine.head(s),choice:s.pending?.recovery.anchor??null});
 const campaign=id=>check(typeof id==='string'&&/^play\.p[a-f0-9]{32}$/.test(id),'Campaign reference unavailable. Progress kept.');
 const verify=(o,id)=>{
   campaign(id);
   check(o?.s?.id===id,'Campaign reference mismatch. Progress kept.');
   check(o?.s&&engine.head(o.s)===o.h&&hash(o.choice)===hash(o.s.pending?.recovery.anchor??null));
   return engine.validate(o.s);
 };
 function tx(names,write,fn){
   return new Promise((resolve,reject)=>{
     const transaction=db.transaction(names,write?'readwrite':'readonly',{durability:'strict'});
     let result,failure;
     function run(f){
       try{f()}catch(e){failure=e;transaction.abort()}
     }
     const box=name=>transaction.objectStore(name);
     const read=(name,key,cb)=>{
       const req=box(name).get(key);
       req.onsuccess=()=>run(()=>cb(req.result));
     };
     transaction.oncomplete=()=>resolve(result);
     transaction.onabort=()=>reject(failure||transaction.error||Error('Write interrupted'));
     run(()=>fn(box,read,v=>{result=v},run));
   });
 }
 const read=(store,key)=>tx([store],false,(_,get,done)=>get(store,key,done));
 // A missing pointer in a populated store is damage, never a first launch.
 function selected(box,get,run,done){
   get('local',active,id=>{
     if(id!==undefined){campaign(id);done(id);return}
     const count=box('local').count();
     count.onsuccess=()=>run(()=>{
       check(!count.result,'Campaign reference missing. Progress kept.');
       done(undefined);
     });
   });
 }
 async function create(setup,previous){
   const s=engine.start(setup);
   engine.validate(s);
   return tx(['local','replica'],true,(box,get,done,run)=>selected(box,get,run,id=>{
     check(id===previous,'Campaign changed. Reopen it before creating another party.');
     box('local').add(stored(s),s.id);
     box('replica').add(stored(s),s.id);
     box('local').put(s.id,active);
     done(s);
   }));
 }
 async function resume(){
   return tx(['local'],false,(box,get,done,run)=>selected(box,get,run,id=>{
     if(id===undefined)done(null);
     else get('local',id,row=>done(verify(row,id)));
   }));
 }
 async function commit(id,req){
   const key=[id,req.id];
   const {saved,seen}=await tx(['local','ops'],false,(_,get,done)=>get('local',id,saved=>
     get('ops',key,seen=>done({saved,seen}))));
   const before=verify(saved,id);
   const retry=(row,state)=>{
     check(hash(row.request)===hash(req),'Command ID already used');
     return {state,duplicate:true,packet:row,route:[]};
   };
   if(seen)return retry(seen,before);
   const {state,packet,route}=engine.reduce(before,req);
   const record=stored(state),ticket=[id,packet.serial];
   // No async boundary after rereading the current head and pending anchor.
   return tx(['local','ops','mail'],true,(box,get,done)=>get('local',id,current=>get('ops',key,prior=>{
     const live=verify(current,id);
     if(prior){done(retry(prior,live));return}
     check(current.h===req.at&&current.h===packet.parent&&record.h===packet.after,'Refresh this decision');
     if(live.pending){
       check(packet.condition&&hash(packet.condition.anchor)===hash(current.choice)&&
         hash(packet.condition.head)===hash(live.pending.stored.base),'Answer expired');
     }else check(packet.condition===null);
     box('local').put(current,[id,'previous']);
     box('local').put(record,id);box('ops').add(packet,key);box('mail').add(packet,ticket);
     done({state,route,packet,duplicate:false});
   })));
 }
 async function pending(id){
   return tx(['mail'],false,(box,_,done)=>{
     const req=box('mail').count(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
     req.onsuccess=()=>done(req.result);
   });
 }
 // Idempotent delivery. The replica recomputes the intent against its own
 // accepted head, comparing outcomes before it stores anything. An interrupted
 // acknowledgement leaves the original envelope queued.
 async function one(id){
   campaign(id);
   const next=await tx(['mail'],false,(box,_,done)=>{
     const req=box('mail').openCursor(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
     req.onsuccess=()=>done(req.result&&{key:req.result.primaryKey,packet:req.result.value});
   });
   if(!next)return false;
   const {key,packet}=next;
   check(key[0]===id&&Number.isSafeInteger(key[1])&&key[1]>0&&key[1]===packet.serial);
   // Keep the selected, compatible local head in each write transaction.
   // A successful send does not by itself authorize clearing an envelope.
   function guarded(stores,write){
     return tx(['local',...stores],true,(box,get,done)=>get('local',active,current=>{
       check(current===id);
       get('local',id,row=>{
         const local=verify(row,id);
         check(local.serial>=packet.serial&&(local.serial!==packet.serial||row.h===packet.after));
         write(box,get,done);
       });
     }));
   }
   const original=await read('ops',[id,packet.id]);
   check(original&&hash(original)===hash(packet),'Queued decision mismatch. Progress kept.');
   let receipt=await read('seen',key);
   if(!receipt){
     const current=await read('replica',id),before=verify(current,id);
     const step=engine.reproduce(before,packet);
     receipt=await guarded(['replica','seen'],(box,get,done)=>get('replica',id,live=>get('seen',key,old=>{
       if(old){done(old);return}
       verify(live,id);
       check(live.h===current.h);
       // Keep the identity of the pre-commit observer. The phone may be many
       // revisions ahead before this exact receipt reaches the outbox.
       const accepted={packet:step.packet,basis:{id,actor:before.actor,rev:before.rev}};
       box('replica').put(stored(step.state),id);
       box('seen').add(accepted,key);done(accepted);
     })));
   }
   check(hash(receipt.packet)===hash(packet),'Unverified response');
   check(receipt.basis.id===id&&(!packet.row||receipt.basis.rev===packet.row.transaction.base.revision));
   engine.accept(receipt.basis,{packet},receipt.packet);
   await guarded(['mail','seen','replica'],(box,get,done)=>get('mail',key,queued=>get('seen',key,proof=>get('replica',id,remote=>{
     const copy=verify(remote,id);
     check(copy.serial>=packet.serial&&(copy.serial!==packet.serial||remote.h===packet.after));
     check(hash(proof)===hash(receipt));
     if(queued){check(hash(queued)===hash(packet));box('mail').delete(key)}
     done(true);
   }))));
   return true;
 }
 async function status(id){
   const count=await pending(id);
   const [phone,remote]=await Promise.all([read('local',id),read('replica',id)]);
   verify(phone,id);verify(remote,id);
   return {count,matched:phone.h===remote.h};
 }
 return {create,resume,commit,one,status};
}
