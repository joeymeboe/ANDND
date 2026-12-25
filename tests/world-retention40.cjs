// Signed display modules in a disposable offline viewport, hosted projections
// in memory. No phone transfer, real journal, screenshots, audio or network.
'use strict';
const {readFileSync:read}=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {model}=require('./world-session40.cjs');
const root=path.join(__dirname,'..'),hash=x=>createHash('sha256').update(x).digest('hex');
const check=v=>{if(!v)throw Error('Unverified surface')};
const round=x=>Math.round(x*10)/10;
const p95=v=>round(v.sort((x,y)=>x-y)[Math.ceil(.95*v.length)-1]);
let stage='source';
function inputs(){
 const file=path.join(root,'ANDND-0.40.apk'),proof=read(path.join(root,'evidence/production/31/signed40.log'),'utf8');
 const apk=hash(read(file));check(proof.includes('Signed APK SHA-256 '+apk));
 const page=execFileSync('unzip',['-p',file,'assets/ANDND-Play.html'],{maxBuffer:20e6});
 check(hash(page)==='38d5a3c7fcf65c0a518cc5d04dac926a6584a5ba2e59291049eb85687a8a6cdd');
 const files=['minimap.js','minimap.css'].map(f=>read(path.join(root,'game',f),'utf8').trim());
 check(files.every(v=>page.includes(v)));
 return files;
}
function workload(width){
 const {dm,world,start,choose}=model();
 const pending=[start()],seen=new Set(),samples=[];
 for(const s of pending){
   const loc=s.play.at.hero;
   if(seen.has(loc))continue;
   seen.add(loc);
   const {frame,chart}=world.present(s,{width});
   const scene=dm.scene(s);
   for(const {choice,steps} of frame.portals){
     const offer=scene.actions.find(x=>x.id===choice);
     const to=choose(s,x=>x.id===choice);
     pending.push(to);
     if(!chart.trail.byFloor||!steps.length)continue;
     const inverse=dm.scene(to).actions.find(x=>x.target===offer.target&&x.destination===loc);
     check(inverse);
     const there=world.present(to,{width});
     const back=choose(to,x=>x.id===inverse.id);
     check(back.play.at.hero===loc);
     const pair=[{frame,chart,choice},{frame:there.frame,chart:there.chart,choice:inverse.id}];
     samples.push({pair,n:frame.portals.length,m:steps.length});
   }
 }
 check(seen.size===15&&samples.length>0);
 // Re-present an identical approved round trip without reissuing the move.
 // This isolates detached surfaces from growth of the host journal.
 return samples.sort((a,b)=>b.n-a.n||b.m-a.m)[0];
}
async function profile(browser,[script,css],width,height,still){
 const {pair,n,m}=workload(width),errors=[];
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,offline:true});
 p.on('pageerror',()=>errors.push(1));
 p.on('request',r=>{if(!r.url().startsWith('data:'))errors.push(2)});
 const dev=await p.context().newCDPSession(p);
 stage='surface';
 try{
   await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><div id="trail"></div><main></main>');
   await p.addStyleTag({content:css});
   await p.addScriptTag({content:script});
   await p.evaluate(()=>{
     const main=document.querySelector('main'),trail=document.querySelector('#trail');
     let room,map,submitted,resume,last;
     const metrics={decode:[],touch:[],frame:[],observations:0,peak:0,drift:0};
     const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
     const size=()=>{
       const {x,y,width,height}=room.board.getBoundingClientRect();
       return [x,y,width,height];
     };
     window.loadTrial=async({packet:{frame,chart,choice},still})=>{
       const t=performance.now();
       const active=ContextMap.mount(trail);map=active;map.update(chart);
       trail.querySelector('.cm-trigger').click();
       if(!map.back())throw Error();
       const receipt=[];
       submitted=new Promise(resolve=>resume=resolve);
       room=RoomView.mount(main,frame,id=>{receipt.push(id);resume()},{still});
       if(!await room.ready||main.scrollWidth>innerWidth)throw Error();
       await tick();metrics.decode.push(performance.now()-t);
       const origin=size();
       metrics.peak=Math.max(metrics.peak,performance.memory.usedJSHeapSize);
       const button=room.buttons.children[frame.portals.findIndex(t=>t.choice===choice)];
       button.scrollIntoView({block:'nearest'});
       const fixed=size();
       const {x,y,width,height}=button.getBoundingClientRect();
       if(y<0||y+height>innerHeight+1||width<44||height<44||!origin[2])throw Error();
       button.addEventListener('click',e=>{
         const begin=e.timeStamp;
         last=0;
         function measure(){
           const time=performance.now();
           if(!last)metrics.touch.push(time-begin);
           else metrics.frame.push(time-last);
           last=time;
           metrics.observations++;
           metrics.drift=Math.max(metrics.drift,...size().map((v,i)=>Math.abs(v-fixed[i])));
           if(room.sample().busy)requestAnimationFrame(measure);
         }
         requestAnimationFrame(measure);
       },{once:true});
       window.finishTrial=async()=>{
         await submitted;await tick();await tick();
         if(receipt.length!==1||receipt[0]!==choice||!room.sample().done)throw Error();
         room.dispose();map.destroy();room=map=submitted=resume=null;
         window.finishTrial=null;
         await tick();
         if(main.childElementCount||trail.childElementCount)throw Error();
       };
       return [x+width/2,y+height/2];
     };
     window.numbers=()=>metrics;
   });
   const retention=[];
   async function snap(i){
     await dev.send('HeapProfiler.collectGarbage');
     const {nodes,jsEventListeners}=await dev.send('Memory.getDOMCounters');
     const {usedSize}=await dev.send('Runtime.getHeapUsage');
     const collected=await p.evaluate(()=>document.querySelectorAll('.rv-room,.cm-root,canvas,dialog').length);
     check(!collected);
     retention.push([i,nodes,jsEventListeners,usedSize]);
   }
   for(let i=1;i<=6;i++){
     for(const packet of pair){
       stage='touch';
       const point=await p.evaluate(input=>loadTrial(input),{packet,still});
       await p.touchscreen.tap(...point);
       stage='receive';
       await p.evaluate(()=>finishTrial());
     }
     if(i===2||i===4||i===6)await snap(i);
   }
   stage='retention';
   const r=await p.evaluate(()=>numbers());
   check(!errors.length&&r.drift===0&&r.touch.length===12&&r.frame.length&&r.decode.length===12);
   console.log('SAMPLE',JSON.stringify({width,height,still,exits:n,steps:m,deliveries:r.touch.length,
     frames:r.observations,drift:r.drift,readyMs:p95(r.decode),inputMs:p95(r.touch),frameMs:p95(r.frame),
     sampledHeap:r.peak,detached:retention}));
   check(retention.every(x=>x[2]===retention[0][2]&&x[1]===retention[0][1]));
 }finally{await p.close()}
}
async function main(){
 const modules=inputs();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-gpu','--enable-precise-memory-info','--disk-cache-size=1','--mute-audio']});
 try{
   console.log('Signed 0.40 isolated room surfaces. Chromium',browser.version());
   await profile(browser,modules,320,568,false);
   await profile(browser,modules,390,844,true);
   console.log('PASS identical ordered dispatch in both modes, no retained room surfaces, stable post-warmup nodes and listeners. No displacement or external requests.');
 }finally{await browser.close()}
}
main().catch(e=>{
 console.log('HOLD',stage,e.name,[...e.stack.matchAll(/world-retention40.cjs:(\d+)/g)].map(x=>x[1]).slice(0,4));
 process.exitCode=1;
});
