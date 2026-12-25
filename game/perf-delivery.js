// Diagnostic outbox only. Never read a game key, a player identifier or text.
;globalThis.PerfDelivery=(()=>{
 'use strict';
 const key='andnd.performance.v2',legacy='andnd.performance.v1',limit=6;
 const errors=['offline','paused','failed','retrying','incompatible'];
 let total=0,delivered=0,dropped=0,losses=0,error='',temporary=false,migrate=false;
 let backup,connection,version=2,flight=null;
 const listeners=new Set();
 let active=false,queue=[],last=0,timer,send,cancel,retry=4000;
function validPerformance(r){
  const integer=n=>Number.isInteger(n)&&n>=-1&&n<=2147483647;
  if(!Array.isArray(r)||!Number.isInteger(r[1])||r[1]<1||!Array.isArray(r[2])||
     !r[2].length||r[2].length>23||!r[2].every(row=>
       Array.isArray(row)&&row.length===80&&row.every(integer)))return false;
  if(r[0]===1)return r.length===3&&r[1]<=4;
  return r[0]===2&&r.length===4&&r[1]<=8&&Array.isArray(r[3])&&r[3].length<=96&&
    r[3].every(e=>Array.isArray(e)&&e.length===9&&e.every(integer)&&
      e[0]>0&&e[1]>=0&&e[2]>0&&e[2]<=96&&e[3]>=0&&(e[4]===-1||e[4]>=e[3])&&
      e[5]>=0&&e[5]<=8&&e[6]>=0&&e[6]<=63);
}
 // The first total-delivered-dropped entries form the frozen batch. A new
 // arrival cannot increase its denominator or count as an acknowledgement.
 function remaining(){return total-delivered-dropped}
 function resetBatch(){total=delivered=dropped=0}
 function status(){
   const pending=queue.length,phase=connection?.();
   const state=!active||document.hidden?'paused':!pending?last?'delivered':'idle':
     phase==='denied'?'failed':phase==='paused'?'paused':!send||phase&&phase!=='online'?'offline':
     flight?'sending':error||'queued';
   return {pending,last,losses,temporary,state,retry,total:total||pending,delivered,dropped,
     remaining:total?remaining():pending};
 }
 function notify(){for(const fn of listeners)try{fn()}catch{}}
 function persist(){
   try{
     localStorage.setItem(key,JSON.stringify({queue,total,delivered,dropped,last,losses,error,retry}));
     if(migrate){localStorage.removeItem(legacy);migrate=false}
     temporary=false;
   }catch{temporary=true}
 }
 function restore(){
   try{
     const raw=localStorage.getItem(key),old=localStorage.getItem(legacy);
     migrate=old!=null;
     const value=raw??old;
     if(value==null)return;
     if(value.length>192000)throw Error();
     const saved=raw!=null?JSON.parse(raw):{queue:JSON.parse(old)};
     if(!Array.isArray(saved.queue))throw Error();
     const count=x=>Number.isSafeInteger(x)&&x>=0?x:0;
     queue=saved.queue.slice(-limit).filter(validPerformance);
     losses=count(saved.losses)+saved.queue.length-queue.length;
     last=Math.min(count(saved.last),8640000000000000);
     if(queue.length===saved.queue.length&&count(saved.total)<=limit){
       total=count(saved.total);delivered=count(saved.delivered);dropped=count(saved.dropped);
       if(remaining()<0||remaining()>queue.length||queue.length&&!remaining())resetBatch();
     }
     if(errors.includes(saved.error))error=saved.error;
     retry=Math.max(4000,Math.min(60000,count(saved.retry)));
     if(migrate||queue.length!==saved.queue.length)persist();
   }catch{losses++;temporary=true}
 }
 function kick(delay=2000){
   if(!active||!send||!queue.length||timer||flight||document.hidden)return;
   timer=setTimeout(drain,delay);
 }
 function stopTimer(){clearTimeout(timer);timer=null}
 async function drain(){
   timer=null;
   if(!active||!send||!queue.length||flight||document.hidden)return;
   // No transfer has started while disconnected. Freeze the batch only
   // once it can actually go on the wire. A fresh hello restarts delivery.
   const phase=connection?.();
   if(phase&&phase!=='online'){
     const reason=phase==='paused'?'paused':phase==='denied'?'failed':'offline';
     if(error!==reason){error=reason;persist()}
     notify();return;
   }
   // After a downgrade drain legacy traces even if v2 was queued first.
   const report=queue.find(r=>r[0]<=version);
   if(!report){if(error!=='incompatible'){error='incompatible';persist();notify()}return}
   if(!total||queue.indexOf(report)>=remaining()){
     resetBatch();
     queue.sort((a,b)=>Number(a[0]>version)-Number(b[0]>version));
     total=queue.filter(r=>r[0]<=version).length;
   }
   flight=report;notify();
   let answer;
   try{answer=await send(report)}catch{answer='retrying'}
   if(flight!==report)return;
   flight=null;
   if(answer===true){
     queue.splice(queue.indexOf(report),1);delivered++;last=Date.now();retry=4000;error='';
     if(!remaining()&&queue.length)resetBatch();
     persist();
   }else{
     const reason=errors.includes(answer)?answer:'retrying',delay=Math.min(60000,retry*2);
     if(error!==reason||retry!==delay||temporary){error=reason;retry=delay;persist()}
   }
   notify();kick(retry);
 }
 function enabled(on){
   if(on!==true){
     active=false;stopTimer();flight=null;cancel?.();
     queue=[];last=losses=0;resetBatch();retry=4000;error='';temporary=migrate=false;
     for(const k of [key,legacy])try{localStorage.removeItem(k)}catch{temporary=true}
     notify();return;
   }
   if(active)return;
   active=true;restore();notify();kick(error?retry:2000);
 }
 function enqueue(report){
   if(!active||!validPerformance(report))return false;
   // Detach the rolling buffer. Validate again after serialization (holes, toJSON).
   let copy;
   try{copy=JSON.parse(JSON.stringify(report))}catch{return false}
   if(!validPerformance(copy))return false;
   if(!queue.length)resetBatch();
   queue.push(copy);
   if(queue.length>limit){
     // Preserve manual evidence and never evict the in-flight request.
     let i=queue.findIndex(r=>r!==flight&&r[1]!==5);
     if(i<0)i=queue.findIndex(r=>r!==flight);
     if(i<remaining())dropped++;
     queue.splice(i,1);losses++;
     if(!remaining())resetBatch();
   }
   persist();notify();kick();
   return queue.includes(copy);
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){stopTimer();cancel?.()}else kick();
   notify();
 });
 return {enabled,enqueue,status,refresh:notify,
   subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
   backup:()=>backup?.()||'Unavailable',
   attach(fn,stop,readBackup,phase){send=fn;cancel=stop;backup=readBackup;connection=phase;kick()},
   connected(schema=2){
     version=schema;
     if(error==='offline'||error==='incompatible'||error==='paused'){
       error='';stopTimer();retry=4000;
     }
     kick();notify();
   },
   upload(){if(active&&!flight){stopTimer();kick(0)}}};
})();
