// One durable receipt or pending marker per run. The run itself is the
// outbox payload. Never duplicate a growing command history in localStorage.
const Party73Sync=(()=>{
 'use strict';
 const prefix='andnd.backup.73.',size=21*1024;
 const target=/^(andnd\.expedition65|andnd\.adventure\.1\.[a-z][a-z0-9_-]{0,63})\.([a-f0-9]{32})$/;
 let connected,send,timer,running=false,cursor=0;
 function kick(delay=300){
   if(!connected?.()||running||timer!=null)return;
   timer=setTimeout(()=>{timer=null;drain()},delay);
 }
 function observe({storage,id,raw}){
   const name=storage+'.'+id;
   if(!target.test(name)||typeof raw!=='string')return;
   const digest=/,"digest":"([a-f0-9]{64})"}$/.exec(raw.slice(-80))?.[1];
   if(!digest)return;
   const k=prefix+name;
   if(localStorage.getItem(k)?.slice(2)!==digest)localStorage.setItem(k,'p:'+digest);
   kick();
 }
 function pending(){
   const rows=[];
   for(let i=0;i<localStorage.length;i++){
     const key=localStorage.key(i);
     if(!key?.startsWith(prefix))continue;
     const match=target.exec(key.slice(prefix.length)),mark=localStorage.getItem(key);
     if(match&&/^p:[a-f0-9]{64}$/.test(mark))rows.push({key,mark,storage:match[1],run:match[2]});
   }
   return rows;
 }
 async function upload({key,mark,storage,run}){
   const source=storage+'.run.1.'+run,raw=localStorage.getItem(source);
   const current=()=>localStorage.getItem(key)===mark&&localStorage.getItem(source)===raw;
   if(!raw)return false; // Keep the only remaining lookup for explicit desktop recovery.
   const {world,looks,digest}=JSON.parse(raw);
   if(mark!=='p:'+digest||Area.hash(JSON.stringify({world,looks}))!==digest||
      raw!==JSON.stringify({world,looks,digest})||
      (storage==='andnd.expedition65'?world.revision!=='mine-2014-v1':storage!=='andnd.adventure.1.'+world.pack)){
     if(current())localStorage.setItem(key,'c:'+mark.slice(2));
     return true;
   }
   const bytes=new TextEncoder().encode(raw),total=bytes.length;
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
     b=>b.toString(16).padStart(2,'0')).join('');
   for(let offset=0;offset<total;offset+=size){
     if(!current())return true;
     if(!connected())return false;
     const next=Math.min(total,offset+size);
     const chunk=btoa(String.fromCharCode(...bytes.subarray(offset,next)));
     const r=await send({op:'expedition-backup',v:1,storage,run,sha,total,offset,chunk});
     if(!current())return true;
     if(r?.status!=='expedition-backup'||r.v!==1||r.run!==run||r.sha!==sha||r.total!==total)return false;
     if(r.state==='conflict'&&next===total){
       localStorage.setItem(key,'c:'+digest);
       return true;
     }
     if(r.next!==next||r.state!==(next===total?'stored':'continue'))return false;
   }
   if(current())localStorage.setItem(key,'s:'+digest);
   return true;
 }
 async function drain(){
   if(running||!connected?.())return;
   running=true;
   let delay=0;
   try{
     const rows=pending();
     if(!rows.length)return;
     delay=15000;
     if(await upload(rows[cursor++%rows.length]))delay=400;
   }catch{/* Stay pending while offline, interrupted or out of storage. */}
   finally{running=false;if(delay)kick(delay)}
 }
 function attach(online,exchange){
   connected=online;send=exchange;
   return {kick};
 }
 return Object.freeze({observe,attach});
})();
