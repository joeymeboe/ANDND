// Recover existing obligations on the enrolled foreground connection. The
// installer owns its verified bytes and receipt. AskDM47 owns the current
// recovery handle. Neither a question nor a returned action is stored here.
function HouseReports(hooks){
 'use strict';
 const {online,packs,canAsk,exchange,done,storage,area}=hooks;
 const bookmarks='andnd.campaign.bookmarks.1';
 const review=id=>'andnd.ask.47.'+id;
 const reports=id=>'andnd.house.reports.2.'+id;
 const db=()=>storage||globalThis.localStorage;
 const token=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
 const valid=r=>r&&['hero','ally'].includes(r.actor)&&token(r.operation,32)&&token(r.review,64)&&token(r.stamp,64);
 const marker=r=>valid(r)&&Object.keys(r).length===4;
 const ref=({actor,stamp,operation,review})=>({actor,stamp,operation,review});
 const same=(a,b)=>a&&b&&a.operation===b.operation&&a.review===b.review&&a.actor===b.actor&&a.stamp===b.stamp;
 const terminal=['complete','expired','cancelled','unknown','stale','refused','invalid',
   'rejected','incomplete','stream-error','signed-out','sign-in-required','limit','play-limit'];
 let running=null;
 function read(key){
   const raw=db().getItem(key);
   return raw===null?null:JSON.parse(raw);
 }
 function held(play){
   const row=read(reports(play));
   if(!row)return {checked:null,cancel:[]};
   if(!Array.isArray(row.cancel)||!row.cancel.every(marker)||row.checked!==null&&!token(row.checked,32))
     throw Error('Report unavailable');
   return {checked:row.checked,cancel:row.cancel.map(ref)};
 }
 function save(play,row){
   if(!row.checked&&!row.cancel.length)db().removeItem(reports(play));
   else db().setItem(reports(play),JSON.stringify(row));
 }
 function before(q){
   // The normal UI saves a handle before dm-send, including on old installs.
   // Cancellation deliberately removes it, so preserve just that intent
   // even when the connection went away before the foreground request.
   if(q?.op!=='dm-cancel'||!token(q.play,32)||!valid(q))return;
   try{
     const row=held(q.play);
     if(!row.cancel.some(r=>same(r,q)))row.cancel.push(ref(q));
     if(row.checked===q.operation)row.checked=null;
     save(q.play,row);
   }catch{/* A storage failure must not suppress a live cancellation. */}
 }
 function after(q,result){
   if(!['dm-send','dm-status','dm-cancel'].includes(q?.op)||!token(q.play,32)||!valid(q)||
      typeof result?.used!=='boolean'||!terminal.includes(result.state))return;
   try{
     const row=held(q.play);
     if(q.op==='dm-cancel'){
       if(!['cancelled','expired','unknown','stale'].includes(result.state))return;
       if(same(q,read(review(q.play))))db().removeItem(review(q.play));
       row.cancel=row.cancel.filter(r=>!same(q,r));
     }else{
       // Never restore an answer, undo a cancel or settle a later request.
       if(!same(q,read(review(q.play)))||row.cancel.some(r=>same(q,r)))return;
       row.checked=q.operation;
     }
     save(q.play,row);
   }catch{/* The next connection can repeat a status read or cancellation. */}
 }
 async function recover(play){
   const allowed=()=>online()&&canAsk(play);
   async function send(op,marker){
     const request={op,play,...ref(marker)};
     const reply=await exchange(request);
     if(reply?.status==='dm')after(request,reply.dm);
   }
   // A delayed status response may never override a queued cancellation.
   for(const marker of held(play).cancel){
     if(!allowed())return;
     await send('dm-cancel',marker);
   }
   if(!allowed())return;
   const current=read(review(play)),row=held(play);
   if(marker(current)&&current.operation!==row.checked&&!row.cancel.some(r=>same(r,current)))
     await send('dm-status',current);
 }
 async function run(){
   let ids;
   try{ids=read(bookmarks)}catch{}
   if(Array.isArray(ids))for(const play of new Set(ids)){
     if(!online())return;
     if(token(play,32)&&canAsk(play))try{await recover(play)}catch{/* Keep this campaign independent. */}
   }
   if(!online()||!packs())return;
   // A committed intent can outlive both Web Storage markers on Android.
   if(!db().getItem('andnd.content.v1')&&!db().getItem('andnd.content.v1.stage')){
     if(!globalThis.indexedDB)return;
     if(indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name==='andnd.content.installs.1'))return;
   }
   const install=typeof ContentPackInstaller==='function'?ContentPackInstaller:require('./content-packs/install.js');
   await install(area||Area,{storage:db(),exchange:async q=>{
     if(!online()||!packs()||!['content-status','content-receipt','content-index'].includes(q.op))throw Error();
     const reply=await exchange(q);
     if(reply?.status!=='content')throw Error();
     return reply.content;
   }}).reconcile();
 }
 function kick(){
   if(!running&&online())running=Promise.resolve().then(run).catch(()=>{}).finally(()=>{
     running=null;done?.();
   });
   return running;
 }
 return Object.freeze({before,after,kick});
}
if(typeof module!=='undefined')module.exports=HouseReports;
