'use strict';
// Exercise the actual client, worker and an immutable disposable campaign
// recorded before these loading controls. No enrolled phone or desktop.
process.env.ANDND_AUDIT_53='1';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const hash=value=>require('node:crypto').createHash('sha256').update(value).digest('hex');
const output=path.resolve(__dirname,'../private/windfall/resume62');
fs.mkdirSync(output,{recursive:true,mode:0o700});
async function kit(){
 const result=await require('../tools/architecture_audit/journey/fixture53.cjs').prepare();
 console.log(JSON.stringify({html:hash(result.html),worker:hash(result.worker)}));
 return result;
}
// Hold only *delivery* of real worker events after a chosen phase. Each
// staged message is dispatched in arrival order and at most once. No clocks,
// data, game actions or checkpoint/replay outcomes are synthesized.
function observe(){
 if(location.protocol!=='https:')return;
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const cold=!sessionStorage.getItem('checkpoint');
 sessionStorage.setItem('checkpoint','1');
 localStorage.setItem('andnd.performance.1',cold?'0':'1');
 localStorage.setItem('andnd.display.1',JSON.stringify({still:!cold}));
 const queues=window.reviews=[];
 window.Worker=class extends Worker {
     constructor(...args){
       super(...args);
       const jobs=new Map();
       this.jobs=jobs;
       this.addEventListener('message',e=>{
         const d=e.data,q=jobs.get(d?.id);
         if(!q)return;
         if(q.paused){q.buffer.push(d);e.stopImmediatePropagation();return}
         if(d.resumeStage){
           const [stage,reason,n,total]=d.resumeStage;
           q.sequence.push([stage,reason,n,total]);
           if(!q.released&&(q.retry?stage===23:cold?stage===11&&n>total/3&&n<total:stage===7))q.paused=true;
         }
         if(d.ok||d.retry||d.ok===false){
           const v=d.value;
           q.result={ok:d.ok,revision:v?.revision,stamp:v?.stamp,actor:v?.actor};
           jobs.delete(d.id);
         }
       },true);
     }
   postMessage(m,...args){
    if(m?.op==='play'&&m.command?.op==='resume'){
     const q={retry:queues.length>0,sequence:[],buffer:[],paused:false,released:false,flag:m.resumeTiming,
       release:()=>{
         q.released=true;q.paused=false;
         for(const data of q.buffer.splice(0))this.dispatchEvent(new MessageEvent('message',{data}));
       }};
     queues.push(q);this.jobs.set(m.id,q);
   }
   return super.postMessage(m,...args);
  }
 };
}
function readScreen(){
 const meter=document.querySelector('#session-load-meter'),next=document.querySelector('#areaBack');
 const art=document.querySelector('.cp-resume .ca-sky svg');
 const track=document.querySelector('.cp-track');
 const wrap=document.querySelector('.ar-page');
 const rect=node=>node.getBoundingClientRect();
 const inside=node=>node&&rect(node).top>=-1&&rect(node).bottom<=innerHeight+1&&rect(node).left>=-1&&rect(node).right<=innerWidth+1;
 return {
   active:WalkDebug.active,screen:CampaignApp.screen,one:document.querySelectorAll('#session-load-meter').length,
   bounds:!!(inside(next)&&inside(meter)&&inside(art)&&rect(art).height>100&&rect(next).height>=44&&wrap.scrollWidth<=innerWidth+1),
   step:document.querySelector('#session-load-step')?.innerText,label:meter?.getAttribute('aria-valuetext'),
   count:meter?.getAttribute('value'),max:meter?.max,
   debug:document.querySelector('#resume-debug')?.textContent?.split(' · ')[0],
   motion:track&&getComputedStyle(track,'::after').animationName
 };
}
async function verify(){
 const file=path.resolve(__dirname,'../private/windfall/chat2/pack.synthetic');
 assert.equal(fs.realpathSync(file),file);
 const raw=fs.readFileSync(file,'utf8');
 assert.equal(hash(raw),'f2e9697f89d0a2765b0f56b1be876c6a4eb70f5ac86e9f66b38a44f18acf3d7a');
 const expected=JSON.parse(raw).data.local.revision;
 const game=await kit();
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let page;
 const errors=[];
 try{
   const {page:p,context}=await game.install(browser,{raw,width:320,height:640,setup:async ctx=>{
     await ctx.addInitScript(observe);
     ctx.on('page',t=>t.on('pageerror',err=>errors.push(err.name)));
   }});
   page=p;
   const state=()=>p.evaluate(readScreen);
   const hold=async i=>{
     await p.locator('#session-resume-0').tap();
     await p.waitForFunction(i=>reviews[i]?.result||reviews[i]?.paused&&reviews[i].buffer.some(d=>d.ok!==undefined||d.retry),i);
     const q=await p.evaluate(i=>({paused:reviews[i].paused,flag:reviews[i].flag,stages:reviews[i].sequence.map(a=>a[0])}),i);
     assert(q.paused&&q.flag,JSON.stringify(q));
     const s=await state();
     assert(s.screen==='sessionWait'&&s.one===1&&s.bounds,JSON.stringify(s));
     return s;
   };
   const release=i=>p.evaluate(i=>reviews[i].release(),i);
   const play=async i=>{
     await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay'||CampaignApp.screen==='sessionRetry');
     assert.equal(await p.evaluate(()=>CampaignApp.screen),'sessionPlay');
     assert.equal(await p.locator('.cp-resume').count(),0);
     const result=await p.evaluate(i=>reviews[i].result,i);
     assert(result.ok&&result.stamp&&result.actor&&result.revision===expected);
     return result;
   };
   let s=await hold(0);
   assert(!s.active&&s.max===expected&&Number(s.count)>0&&Number(s.count)<expected);
   assert.equal(s.label,s.count+' of '+expected+' decisions');
   assert.equal(s.step,'Replaying decisions…');
   await p.screenshot({path:path.join(output,'replay-320.png')});
   await release(0);
   const loaded=await play(0);
   const counts=await p.evaluate(()=>reviews[0].sequence.filter(a=>a[0]===11&&a[1]===1).map(a=>a[2]));
   assert(counts[0]===0&&counts.at(-1)===expected&&counts.every((v,i)=>!i||v>counts[i-1])&&counts.length<=49,JSON.stringify(counts));
   console.log(JSON.stringify({width:320,recording:s.active,step:s.label,updates:counts.length,restored:loaded.revision}));
   await p.waitForFunction(()=>new Promise(resolve=>{
     const open=indexedDB.open('andnd.house.loading.1');
     open.onerror=()=>resolve(false);
     open.onsuccess=()=>{
       const db=open.result,read=db.transaction('points').objectStore('points').count();
       read.onsuccess=()=>{db.close();resolve(read.result>0)};
       read.onerror=()=>{db.close();resolve(false)};
     };
   }),null,{polling:100});
   await p.setViewportSize({width:390,height:844});
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.reload();
   await p.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
   s=await hold(0);
   assert(s.active&&s.count===null&&s.label===null&&s.motion==='none',JSON.stringify(s));
   assert.equal(s.step,'Checking the current decision…');
   assert.equal(s.debug,'Validating checkpoint');
   await p.screenshot({path:path.join(output,'checkpoint-390.png')});
   await p.locator('#areaBack').tap();
   await p.waitForFunction(()=>CampaignApp.screen==='sessionHome');
   const current=await hold(1);
   await release(0);
   assert.deepEqual(await state(),current);
   assert(await p.evaluate(()=>reviews[0].sequence.some(([stage,reason])=>stage===7&&reason===7)));
   await release(1);
   const retry=await play(1);
   assert.equal(retry.actor,loaded.actor);
   assert.equal(retry.stamp,loaded.stamp);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({width:390,recording:s.active,checkpoint:true,backAndRetry:true,staleIgnored:true,sameDecision:true,errors:errors.length}));
   await context.close();
 }catch(error){
   if(page)console.error(JSON.stringify(await page.evaluate(()=>({
     screen:CampaignApp.screen,stages:reviews.map(q=>[q.sequence.map(a=>a[0]),q.paused,q.buffer.length,q.result?.ok,
       q.buffer.at(-1)?.ok,q.buffer.at(-1)?.reason,localStorage.getItem('andnd.performance.1')])
   })).catch(()=>null)),errors);
   throw error;
 }finally{await browser.close()}
}
verify().catch(e=>{console.error(e.name,e.message.slice(0,350),e.stack?.split('\n').filter(x=>x.includes('resume62.cjs:')).slice(0,4));process.exitCode=1});
