'use strict';
// Offline synthetic save replay. Browser probes observe the actual game and worker.
const assert=require('node:assert/strict'),fs=require('node:fs');
const driver=require('../../../tests/room-journey.cjs');
function observe({rate,play,mode}){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 localStorage.setItem('andnd.camera.mode.1',mode);
 if(rate===3)localStorage.setItem('andnd.exploration.pace.1.'+play,'3');
 const post=Worker.prototype.postMessage,seen=new WeakMap();
 let serial=0;
 window.logs={frames:[],moves:[],views:[],trace:[],inputs:[],long:[],tasks:[],errors:[]};
 const {frames,moves,views,trace,inputs,holds,errors}=logs;
 new PerformanceObserver(list=>{if(window.active)for(const {startTime,duration} of list.getEntries())logs.long.push({t:startTime,duration})}).observe({type:'longtask'});
 const m=Object.getOwnPropertyDescriptor(Worker.prototype,'onmessage');
 Object.defineProperty(Worker.prototype,'onmessage',{...m,set(fn){
   if(typeof fn!=='function')return m.set.call(this,fn);
   m.set.call(this,function(e){
     const t=now(),wireTerrain=!!e.data?.value?.frame?.orbit?.terrain,wirePack=!!e.data?.waypointPack,decoded=now();try{return fn.call(this,e)}finally{
       if(window.active&&e.data?.value?.actions){
         const r={t,wireTerrain,wirePack,decoded,rev:e.data.value.revision,done:now(),orders:e.data.cellOrders?.map(({order,extra})=>[order.length,extra.length]),reused:e.data.reused,terrainIdentity:e.data.value.frame?.orbit?.terrain===window.last?.frame?.orbit?.terrain};logs.tasks.push(r);
         requestAnimationFrame(()=>r.frame=now());queueMicrotask(()=>r.micro=now());setTimeout(()=>{
           r.next=now();
           const hud=document.querySelector('.oh-play .oh-hud');
           r.controls={camera:hud?.querySelector('[data-oh=camera]')?.dataset.mode,
             actions:hud?.querySelector('[data-oh=all] b')?.textContent, walking:hud?.classList.contains('oh-walking'),
             board:active.isConnected,stop:button.isConnected};
         },0);
       }
     }
   })
 }});
 const now=()=>performance.now();
 const stop=()=>!!document.querySelector('[data-oh=stop]:not([hidden])')?.getClientRects().length;
 addEventListener('error',e=>errors.push(e.message));
 for(const type of ['pointerdown','pointerup'])addEventListener(type,e=>{
   if(!window.active)return;
   const row={type,t:now(),event:e.timeStamp,target:e.target.className,board:e.target===active,trusted:e.isTrusted,xy:[e.clientX,e.clientY]};
   inputs.push(row);requestAnimationFrame(ts=>row.raf=ts);
 },true);
 function tick(raf){if(window.active)frames.push({raf,t:now()});requestAnimationFrame(tick)}
 requestAnimationFrame(tick);
 window.journeyTrace={blit({p,t,stride,phase,board},{target,right,up,scale}){
   if(!window.active)return;
   const row={cam:[target,right,up,scale],p,t,stride,phase,raf:document.timeline.currentTime,mounted:active===board&&board.isConnected};
   trace.push(row);
   queueMicrotask(()=>{
     row.stop=stop();
     if(stride)return;
     if(logs.landing==null&&Math.hypot(p[0]-goal[0],p[1]-goal[1])<.0001){
       logs.landing=trace.indexOf(row);
       const xy=roomJourney.project(next);
       window.landed(JSON.stringify({t,origin:performance.timeOrigin,xy,board:document.elementFromPoint(...xy)===active}));
     }
   });
   row.xy=roomJourney.project(p);
 }};
 Worker.prototype.postMessage=function(m,...args){
   if(!seen.has(this)){
     const worker=++serial;
     seen.set(this,worker);
     this.addEventListener('message',({data})=>{
       if(data?.value?.actions){(window.floors??=[]).push(data.value.chart?.chart?.floors?.[0]);window.last=data.value;roomJourney.received({proof:true,value:last})}
       if(window.active)views.push({t:now(),worker,id:data.id,play:data.play,rev:data.value?.revision,
         durable:data.durable,accepted:data.accepted,saveState:data.saveState,status:data.status,
         version:data.version,arrival:data.arrival,limit:data.limit,rows:data.rows?.length,ok:data.ok});
     });
   }
   if(window.active)moves.push({op:m.command?.op||m.op,t:now(),worker:seen.get(this),play:m.play,version:m.version,
     at:m.at,count:m.count,end:m.end,id:m.id,target:m.target??m.command?.target});
   return post.call(this,m,...args);
 };
 window.ready=()=>!!window.last?.frame?.walk&&roomJourney.lens()&&roomJourney.centered()&&!document.querySelector('.oh-walking');
 window.info=()=>({at:last.frame.orbit.points[last.frame.actors[0]],rev:last.revision,stamp:last.stamp,fast:!!last.rulePreferences?.values.fastRun,pace:localStorage.getItem('andnd.exploration.pace.1.'+play),stop:stop()});
 window.arm=n=>{
   const w=WaypointTree.read(last),ps=w.points;
   // Choose a straight final two steps for the follow-up tap.
   const onward=[...w.targets.values()].find(r=>{
     if(r.path.length!==n+2)return false;
     const end=ps[r.path.at(-1)],goal=ps[r.path[n-1]];
     return goal[0]===w.here[0]+(n===100?70:n)&&goal[1]===w.here[1]-(n===100?28:0)
       &&end[0]===goal[0]+2&&end[1]===goal[1];
   });
   if(!onward)throw Error('Reference journey no longer available');
   const path=[w.here,...onward.path.map(i=>ps[i])];
   window.goal=path[n];window.next=path[n+2];
   return {path,targets:w.targets.size,start:info()};
 };
}
const sha=value=>require('crypto').createHash('sha256').update(value).digest('hex');
async function pan(page,target){
 const cdp=await page.context().newCDPSession(page);
 const {width:w,height:h}=page.viewportSize(),cx=w/2,cy=h*.46;
 const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y:y-45},{id:2,x,y:y+45}]});
 for(let i=0;i<55;i++){
   const [x,y]=await page.evaluate(p=>roomJourney.project(p),target);
   const dx=Math.max(-w*.50,Math.min(w*.50,cx-x)),dy=Math.max(-h*.44,Math.min(h*.44,cy-y));
   
   if(Math.hypot(dx,dy)<30)return i;
   const start=[w*.39-dx*.5,cy-dy*.5];
   await send('touchStart',...start);
   for(let n=1;n<=3;n++)await send("touchMove",start[0]+dx*n/3,start[1]+dy*n/3);
   await send('touchEnd');await page.waitForTimeout(16);
 }
 throw Error('Pan failed');
}
module.exports=async function replay(kit,out,cases,inputs){
 const pin={client:sha(kit.html),worker:sha(kit.worker)};
 const {chromium}=require('playwright');
 let executablePath=process.env.CHROME;
 if(!executablePath&&!fs.existsSync(chromium.executablePath())){
   executablePath='/tmp/andnd157/browser';
   for(const file of ['/tmp/andnd157',executablePath]){
     const st=fs.lstatSync(file);
     assert(!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o022));
   }
   assert.equal(sha(fs.readFileSync(executablePath)),'f06ec3478dea3e803728d3a59a92c1eef9d190f5667aec7b7d76dcd29abb1468');
 }
 const browser=await chromium.launch({executablePath,args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 async function check(kind){
   const [leg,mode,wait,cpu=1]=kind.split('-'),[n,rate,width]=leg.split('x').map(Number);
   const body=inputs[rate];
   const {play,queue}=JSON.parse(body).data; const turn=mode==='free';
   const row={...pin,play,initialPending:queue.length,kind,n,rate,width,mode,cpu:+cpu,source:sha(body),shots:[]};
   const {context,page}=await kit.install(browser,{raw:body,width,height:width===320?700:844,setup:async c=>{
     await c.addInitScript(driver.install);await c.addInitScript(observe,{rate,play,mode});
   }});
   const resume=async p=>{
     await p.locator('#session-resume-0').tap({timeout:9000});
     await p.waitForFunction(()=>ready(),null,{timeout:30000});
     await p.waitForTimeout(250);return p.evaluate(()=>info());
   };
   const shot=async (p,name)=>{
     const file=kind+'-'+name+'.png';
     row.shots.push({file,sha:sha(await p.screenshot({path:out+file}))});
   };
   const save=()=>fs.writeFileSync(out+kind+'.json',JSON.stringify(row),{flag:'wx',mode:0o600});
   try{
     row.initial=await resume(page);
     Object.assign(row,await page.evaluate(n=>arm(n),n));
     row.pans=await pan(page,row.path[n]);

     const xy=await page.evaluate(turn=>{
       window.active=document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
       window.button=document.querySelector('[data-oh=stop]');
       return roomJourney.project(turn?next:goal);
     },turn);
     const link=await context.newCDPSession(page);
     await link.send('Runtime.enable');
     await link.send('Runtime.addBinding',{name:'landed'});
     const epoch=()=>performance.timeOrigin+performance.now();
     const sent=new Promise((resolve,reject)=>link.on('Runtime.bindingCalled',async e=>{
       if(e.name!=='landed')return;
       try{
         const {origin,t,xy:[x,y],board}=JSON.parse(e.payload);
         const now=()=>epoch()-origin;
         const scheduled=t+Number(wait);
         const timing=row.dispatch={t,x,y,board,scheduled,bound:now()};
         const throttle=cpu>1?link.send('Emulation.setCPUThrottlingRate',{rate:+cpu}).then(()=>timing.throttled=now()):null;
         await new Promise(done=>setTimeout(done,Math.max(0,scheduled-now())));
         timing.down=now();
         const d=link.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]}).then(()=>timing.downAck=now());
         await new Promise(done=>setTimeout(done,32));
         timing.up=now();
         await link.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
         timing.upAck=now();await d;await throttle;resolve();
       }catch(e){reject(e)}
     }));
     await page.touchscreen.tap(...xy);
     if(turn){
       await page.waitForFunction(()=>logs.trace.at(-1)?.stride&&logs.trace.at(-1).p[0]>goal[0]-2.7,null,{timeout:6000});
       await shot(page,'walking');
       await page.touchscreen.tap(...await page.evaluate(()=>roomJourney.project(goal)));
     }
     let timeout;
     try{await Promise.race([sent,new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error('No landing')),10000+355*n/rate))])}finally{clearTimeout(timeout)}
     await page.waitForTimeout(3300);
     row.end=await page.evaluate(()=>({...info(),retained:active.isConnected&&button===document.querySelector('[data-oh=stop]'),mode:RoomView.cameraMode,project:roomJourney.project(next)}));
     row.logs=await page.evaluate(()=>logs);
     await shot(page,'rest');
     const all=page.locator('.oh-play .oh-hud [data-oh=all]');
     row.count=Number(await all.locator('b').textContent({timeout:2000}));
     if(!row.count)row.noActionsHidden=await all.isHidden();
     if(row.count){
       await all.tap({timeout:2000});
       await page.locator('.oh-panel [data-offer]').first().waitFor({timeout:2000});
       row.checks=await page.evaluate(()=>Array.from(document.querySelectorAll('.oh-panel [data-offer]'),
         node=>node.textContent.includes(last.actions[node.dataset.offer]?.label)));
       await page.locator('.oh-panel [data-oh=close]').tap({timeout:2000});
     }
     if(turn){
       await page.touchscreen.tap(...await page.evaluate(()=>roomJourney.project([goal[0]-2,goal[1],goal[2]])));
       await page.waitForFunction(()=>logs.trace.at(-1).stride&&logs.trace.at(-1).p[0]<goal[0]+.8,null,{timeout:3000});
       await page.locator('[data-oh=stop]:visible').tap({timeout:1000});
       await page.waitForFunction(rev=>ready()&&last.revision>rev,row.end.rev,{timeout:6000});
       row.stopped=await page.evaluate(()=>info());
       row.stopLog=await page.evaluate(({frames,trace,inputs,views,moves})=>Object.fromEntries(Object.entries({frames,trace,inputs,views,moves}).map(([k,v])=>[k,logs[k].slice(v.length)])),row.logs);
       await shot(page,'stopped');
       // Include notices delivered during the existing screenshot. Never
       // request a flush, wait for a save or delay a player input.
       row.stopLog.views=await page.evaluate(n=>logs.views.slice(n),row.logs.views.length);
     }
     if(turn||+cpu===1){
       const url=page.url();await page.close();
       const cold=await context.newPage();await cold.goto(url);
       await cold.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
       row.cold=await resume(cold);await shot(cold,'cold');
     }
   }finally{save();await context.close()}
 }
 for(const kind of cases)await check(kind);
 }finally{await browser.close()}
}
