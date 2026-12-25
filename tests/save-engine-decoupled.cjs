'use strict';
// Offline release check. Block IndexedDB from the outside. No worker patches,
// mock acknowledgments, installed profiles or network requests.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const fixture=require('../tools/architecture_audit/journey/fixture53.cjs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const url='https://appassets.androidplatform.net';
async function check(){
 const long=process.argv.includes('--long');
 const raw=long?fs.readFileSync('private/save-engine-v2/synthetic-4788.json','utf8'):fixture.makeSave();
 if(long)assert.equal(hash(raw),'d56c86c6253710f09779ac6d6dd8cdeafebfe5b9b3f61b14c84abb2cee20c0f3');
 const kit=await fixture.prepare();
 const old=execFileSync('unzip',['-p','ANDND-0.169.apk','assets/house-worker.js'],{encoding:'utf8',maxBuffer:16<<20});
 assert.equal(hash(old),'13f344252bf1d7cd1e285444303b718f41615cc620523d5fbae1a587825902dc');
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking']});
 try{
   const {context,page,play}=await kit.install(browser,{raw,setup:async c=>{
     await c.route(url+'/house-worker.js?prior',r=>r.fulfill({contentType:'text/javascript',body:old}));
     await c.addInitScript(()=>{window.ZeroLink={ready:()=>true,cancel(){},send(){return false}}});
   }});
   await page.goto(url+'/fixture');
   const result=await page.evaluate(async play=>{
     const ok=(condition,reason)=>{if(!condition)throw Error(reason)};
     const wait=ms=>new Promise(r=>setTimeout(r,ms));
     const open=name=>new Promise((resolve,reject)=>{
       const req=indexedDB.open('andnd.house.'+name);
       req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
     });
     const get=(db,store,key)=>new Promise((resolve,reject)=>{
       const req=db.transaction(store).objectStore(store).get(key);
       req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
     });
     const db=await open('saves.2'),read=key=>get(db,'plays',key);
     let w,id=0,view,checkpoints;
     const stages=[],marks=[];
     const call=(op,cmd)=>new Promise((resolve,reject)=>{
       const number=++id;
       const fail=msg=>reject(Error(op+' '+(cmd?.op??'')+' '+msg));
       const timer=setTimeout(()=>fail('timeout'),cmd?.op==='resume'?120000:10000);
       w.onerror=e=>fail(e.message);
       w.onmessage=({data:d})=>{
         if(d.id!==number)return;
         if(d.resumeStage){stages.push(d.resumeStage[0]);return}
         clearTimeout(timer);
         if(!d.ok)return fail(d.reason);
         if(d.value)view=d.value;
         resolve(d);
       };
       w.postMessage({id:number,op,...(cmd?{play,resumeTiming:cmd.op==='resume',command:{...cmd,play,width:390}}:{})});
     });
     const cold=async(prior=false)=>{
       w?.terminate();w=new Worker('/house-worker.js'+(prior?'?prior':''));
       await call('load');stages.length=0;
       await call('play',{op:'resume'});
       if(!prior)ok(!stages.includes(11),'unexpected replay');
       return JSON.stringify([view.actor,view.revision,view.stamp,view.rulePreferences,view.actions,view.gameLog,view.frame?.actors]);
     };
     const point=async revision=>{
       checkpoints??=await open('loading.1');
       for(let i=0;i<240;i++){
         const p=await get(checkpoints,'points',play);
         if(p?.text&&JSON.parse(p.text)[4].state.play.revision===revision)return;
         await wait(40);
       }
       throw Error('missing cold checkpoint '+revision);
     };
     const before=await read(play),original=await cold(true),start=view.revision;
     await point(start);
     ok(await cold()===original,'upgrade mismatch');
     ok(await read(play)===before&&await read([play,1])===before,'unexpected changes during upgrade');
     const tx=db.transaction('plays','readwrite'),store=tx.objectStore('plays');
     let held=true,done=false;
     const ended=new Promise((resolve,reject)=>{
       tx.oncomplete=()=>{done=true;resolve()};tx.onabort=()=>reject(tx.error);
     });
     await new Promise(resolve=>{
       function keep(){
         const req=store.getKey('probe');
         req.onsuccess=()=>{if(held)keep();resolve()};
       }
       keep();
     });
     const began=performance.now(),elapsed=()=>Math.round(performance.now()-began);
     const order=[];
     try{
       for(const op of ['choose','rules','choose']){
         const operation=(++id).toString(16).padStart(32,'c');
         const {stamp,revision,actor,rulePreferences}=view;
         const extra=op==='choose'?{choice:view.actions.find(a=>a.verb==='switch').id}:
           {revision:rulePreferences.revision,values:{...rulePreferences.values,fastRun:true}};
         const d=await call('play',{op,operation,stamp,...extra});
         ok(!done&&view.stamp!==stamp,'reply after release or stale');
         ok(d.status?.saving&&d.status.state!=='synced','false saved status');
         if(op==='choose')ok(actor!==view.actor&&view.revision===revision+1,'switch rejected');
         else ok(view.rulePreferences.values.fastRun&&view.rulePreferences.revision===rulePreferences.revision+1,'rules rejected');
         order.push(operation);marks.push(elapsed());
       }
       await wait(Math.max(0,1200-elapsed()));
       ok(!done,'lock ended early');
     }finally{held=false}
     await ended;
     const released=elapsed(),head=view.stamp;
     await point(start+2);
     const final=await read(play);
     ok(final===await read([play,1]),'mirror mismatch');
     const data=JSON.parse(final).data;
     ok(data.local.revision===start+2&&data.local.prefs.values.fastRun,'head mismatch');
     ok(data.queue.slice(-3).every((r,i)=>r.q.operation===order[i])&&data.queue.length===JSON.parse(before).data.queue.length+3,'outbox mismatch');
     await cold();
     ok(head===view.stamp&&view.revision===start+2&&view.rulePreferences.values.fastRun,'cold mismatch');
     w.terminate();db.close();checkpoints.close();
     return {start,acceptedMs:marks,releasedMs:released,final:view.revision,upgradeReplay:0,restartReplay:0,mirrors:true,ordered:true};
   },play);
   console.log(JSON.stringify({...result,worker:hash(kit.worker)}));
   await context.close();
 }finally{await browser.close()}
}
check().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1});
