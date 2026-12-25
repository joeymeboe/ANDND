'use strict';
// Local-only signed worker + app scheduler, real IndexedDB, disposable host.
// Cold reopen an existing envelope and hold its acknowledgement during play.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),A=require('node:assert/strict');
const {chromium}=require('playwright'),{setup}=require('./house42-play.cjs');
const api=require('../campaign/offline/pack/index.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'sync-web-'));
async function main(){
 const dm=require('../campaign/dm-house43.cjs').open(),generation=api.generation;
 const host=require('../campaign/offline/sync/desktop.cjs').open({directory,dm,generation});
 let browser;
 try{
   const worker=require('../campaign/offline/build-worker.cjs').build(),pack=api.compile();
   const exchange=setup(pack,{batches:0,chunks:0,acks:0},host),states=[];
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   const ctx=await browser.newContext({offline:true,viewport:{width:390,height:844},serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url().endsWith('/house-worker.js')?
     r.fulfill({contentType:'text/javascript',body:worker}):r.fulfill({contentType:'text/html',body:'<body></body>'}));
   const page=await ctx.newPage();page.setDefaultTimeout(24000);
   await page.exposeFunction('peer',q=>{
     const result=JSON.parse(exchange('fake',JSON.stringify(q)));
     if(result.sync)states.push(result.sync.state);
     return result;
   });
   const play='d'.repeat(32);
   async function boot(){
     await page.goto('https://appassets.androidplatform.net/ANDND-Play.html');
     await page.addScriptTag({path:path.resolve('game/house-offline.js')});
     await page.evaluate(async({play,manifest})=>{
       window.play=play;window.DMLink={hex:(s,n)=>s.length===n};
       window.canSend=true;
       window.link=HouseOffline({notify(){},online:()=>canSend,connected:()=>canSend,exchange:async q=>{
         const r=await peer(q);
         if(r.sync?.state==='backed'&&!window.sent){
           window.sent=true;await new Promise(resolve=>window.release=resolve);
         }
         return r;
       }});
       await link.loaded();link.refresh(manifest,true,true,true);
     },{play,manifest:pack.manifest});
     await page.waitForFunction(()=>link.ready);
   }
   await boot();
   await page.evaluate(async draft=>{
     window.canSend=false;
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     await link.route({op:'new',play,draft,width:390});
     // This is a deliberate exit. A live reply may precede strict commit.
     if(!await link.retrySave(play))throw Error('Phone save did not drain');
   },K.party(K.defaults('fighter'),K.defaults('wizard')));
   await boot();
   try{
     await page.waitForFunction(()=>window.release!==undefined);
     await page.evaluate(async()=>{
       const v=await link.route({op:'resume',play,width:390});
       await link.route({op:'choose',play,width:390,operation:'c'.repeat(32),stamp:v.stamp,
         choice:v.actions.find(a=>a.verb==='switch').id});
       release();
     });
     await page.waitForFunction(()=>link.dm(play)&&link.label(play).includes('synced'));
   }catch(e){
     console.error(states.slice(-5),await page.evaluate(()=>link.label(play)));throw e;
   }
   A(states.includes('rescued'));A.equal(states.filter(s=>s==='backed').length,2);
   console.log('PASS IndexedDB pin, rescue, cold restart, play during acknowledgement, latest backup, DM ready');
 }finally{await browser?.close();host.close()}
}
main().catch(e=>{console.error(e.stack?.slice(-850));process.exitCode=1})
.finally(()=>fs.rmSync(directory,{recursive:true,force:true}));
