'use strict';
// Isolated, offline Chromium. Time belongs to this page only. The offline
// worker still plans, reauthorizes, commits and writes to a real IndexedDB.
const assert=require('node:assert/strict');
const digest=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const fs=require('node:fs'),path=require('node:path');
const {install}=require('../room-journey.cjs');
const {play}=require('./session.cjs');
const {prepare}=require('../../tools/architecture_audit/journey/fixture53.cjs');
const frames=16;
function observe({play,rate,frames,late}){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 localStorage.setItem('andnd.camera.mode.1','free');
 if(rate===3)localStorage.setItem('andnd.exploration.pace.1.'+play,'3');
 const board=()=>document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
 const stop=()=>!!document.querySelector('.rv-stop:not([hidden]):enabled');
 const trace={commands:[],draws:[],taps:[],receipts:[],held:false};
 let last,writer,origin,lens,canvas;
 const relative=p=>origin&&p?.slice(0,2).map((n,i)=>n-origin[i]);
 const post=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(m,...rest){
   if(m.command&&!this.watched){
     this.watched=true;writer=this;
     this.addEventListener('message',({data})=>{
       if(data.testDelayed)trace.held=true;
       if(data.testPending)trace.pending=tick;
       if(!data.value?.actions)return;
       last=data.value;
       roomJourney.received({proof:true,value:last});
       trace.receipts.push({revision:last.revision,frame:tick,actors:last.frame?.walk?.party.length});
     });
   }
   const op=m.command?.op??m.op;
   if(['walk','choose','land','redirect','extend','reach'].includes(op))
     trace.commands.push({op,at:m.at,frame:tick,end:m.end});
   return post.call(this,m,...rest);
 };
 // Deliver one simulated display interval per native animation frame,
 // freezing between batches for real touchscreen input and worker replies.
 const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
 const real=performance.now.bind(performance),pending=new Map();
 let now=0,tick=0,serial=0,active=false,start;
 performance.now=()=>active?now:real();
 window.requestAnimationFrame=fn=>{
   if(!active)return raf(fn);
   pending.set(--serial,fn);return serial;
 };
 window.cancelAnimationFrame=id=>id<0?pending.delete(id):cancel(id);
 function advance(){
   tick++;now=start+(tick*355)/(frames*rate);
   for(const [id,fn] of [...pending])if(pending.delete(id))fn(now);
 }
 window.journeyTrace={
   blit({p,t,board:b},cam,drawn){
     if(!active)return;
     trace.draws.push({frame:tick,ms:t-start,hero:relative(p),buddy:relative(drawn.find(q=>q!==p)),
       camera:JSON.stringify([cam.scale,cam.right,cam.up,cam.target])===lens,mounted:b===canvas&&b===board()});
   }
 };
 document.addEventListener('pointerup',e=>{
   if(active)trace.taps.push({frame:tick,board:e.target===canvas,trusted:e.isTrusted,x:e.clientX,y:e.clientY});
 },true);
 window.probe={
   get ready(){return !!last?.frame?.walk&&roomJourney.centered()&&!stop()},
   get settled(){return this.ready&&last.revision>trace.receipts[0].revision},
   get saved(){return !DMConnect.local.writing(play)},
   get events(){return trace},
   get state(){
     const f=last.frame;
     return {stamp:last.stamp,revision:last.revision,room:f.walk.key,
       party:f.walk.party.map(({point,slot})=>({slot,at:relative(
         f.orbit.points[point].map((n,i)=>n+(f.floor.offset[i]||0)))})),
       feet:relative(roomJourney.feet()),stop:stop(),held:trace.held,saved:this.saved};
   },
   begin(){
     origin=roomJourney.feet();
     if(late){
       const source=window.AppTrace;
       trace.queue=[];
       // Observe the kind of queued input only. Do not retain the key or
       // action, intercept the gesture, or alter revalidation.
       const wrapped=Object.create(source);
       for(const method of ['defer','settle'])Object.defineProperty(wrapped,method,{value:(input,...args)=>{
         if(input)trace.queue.push({method,kind:input.hits?'hit':input.world?'world':'other',frame:tick});
         return source[method](input,...args);
       }});
       window.AppTrace=wrapped;
     }
     canvas=board();lens=JSON.stringify(roomJourney.lens());
     now=start=Math.ceil(real());active=true;
     return this.state;
   },
   async advance(count){
     for(let i=0;i<count;i++)await new Promise(resolve=>raf(()=>{advance();resolve()}));
     return this.state;
   },
   target([dx,dy]){
     const x=origin[0]+dx,y=origin[1]+dy;
     const xy=roomJourney.project([x,y,0]);
     if(document.elementFromPoint(...xy)!==canvas)throw Error('Projected target has no exposed board');
     return xy;
   },
   suppress(){
     // Remove only the next canvas gesture, never the action or the route.
     canvas.addEventListener('pointerup',e=>{e.stopImmediatePropagation();trace.suppressed=true},
       {capture:true,once:true});
   },
   release(){writer.postMessage({testContinue:true})},
   deliver(){writer.postMessage({testDeliver:true})},
   async disk(){
     return new Promise((resolve,reject)=>{
       const req=indexedDB.open('andnd.house.saves.2');
       req.onsuccess=()=>{
         const db=req.result,tx=db.transaction('plays','readonly');
         const value=tx.objectStore('plays').get(play);
         tx.oncomplete=()=>{db.close();resolve(JSON.parse(value.result).data.local.revision)};
         tx.onabort=()=>reject(Error('Missing test save'));
       };
       req.onerror=()=>reject(Error('Missing test database'));
     });
   }
 };
}
// Same diagnostic pause point as tests/save-engine-arrival.cjs. Keep the
// production journal function intact and hold its first write on this worker.
function delayed(source,late){
 const mark='await journal(play,{...h.disk,after});';
 assert.equal(source.split(mark).length,2,'Review delayed save probe');
 return source.replace(mark,`if(!self.testReleased){
   postMessage({testDelayed:true});
   await new Promise(done=>{self.testRelease=done});
 } `+mark)+`
 const testHandler=self.onmessage;
 if(${!!late}){
   const submit=self.postMessage.bind(self);
   self.postMessage=(m,...args)=>{
     if(m.accepted===2&&!self.testDelivered){
       self.testDelivery=()=>submit(m,...args);
       return submit({testPending:true});
     }
     return submit(m,...args);
   };
 }
 self.onmessage=e=>{
   if(e.data.testContinue){self.testReleased=true;self.testRelease()}
   else if(e.data.testDeliver){self.testDelivered=true;self.testDelivery()}
   else testHandler(e)
 };`;
}
async function journey(kit,browser,dir,width,fixture,check){
 const {rate=1,raw,path:route,late=false}=fixture;
 const stem='door-'+width+'-'+(route?rate+'x'+(late?'-late':''):'locked');
 const worker=route?delayed(kit.worker,late):kit.worker;
 const {context,page}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:async c=>{
   await c.route('**/house-worker.js',r=>r.fulfill({contentType:'text/javascript',body:worker}));
   await c.addInitScript(install);
   await c.addInitScript(observe,{play,rate,frames,late});
 }});
 let recorded;
 const errors=[],images=[];page.on('pageerror',e=>errors.push(e.name));
 const evidence={width,rate,seed:3,clock:'controlled browser',framesPerSquare:frames,
   client:digest(kit.html),worker:digest(worker),content:kit.pack.manifest.generation,
   browser:browser.version(),evidence:stem+'-trace.json',images};
 const shot=async name=>{
   const data=await page.screenshot();
   const file=stem+'-'+name+'.png';
   fs.writeFileSync(path.join(dir,file),data,{mode:0o600});
   images.push(file);
 };
 const state=()=>page.evaluate(()=>probe.state);
 const tap=async target=>page.touchscreen.tap(...await page.evaluate(p=>probe.target(p),target));
 const trace=()=>page.evaluate(()=>probe.events);
 const advance=n=>page.evaluate(n=>probe.advance(n),n);
 const ready=async()=>{
   await page.locator('#session-resume-0').tap();
   await page.waitForFunction(()=>probe.ready);
   await page.evaluate(()=>document.querySelector('#session-room .rv-locate').click());
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   return page.evaluate(()=>probe.begin());
 };
 try{
   const initial=await ready(),rev=initial.revision;
   if(!route){
     await tap(fixture.target);
     const after=await advance(frames*2);
     const log=await trace();
     await shot('refused');
     return {...evidence,observed:{touched:log.taps.length===1&&log.taps[0].trusted&&log.taps[0].board,
       unchanged:after.stamp===initial.stamp,commands:log.commands.length,stopped:!after.stop,errors:errors.length}};
   }
   function requireWalk(log,count){
     if(log.commands.filter(c=>c.op==='walk').length!==count)
       throw Error('Map tap did not start exactly one walk');
   }
   if(rate===1&&!late)await check(stem+'-suppression','controls',['Suppress one board gesture','Tap through the unlocked door'],
     {intercepted:true,detected:true,unchanged:true},async()=>{
       await page.evaluate(()=>probe.suppress());
       await tap(route.away);
       const after=await advance(1),log=await trace();
       let detected=false;
       try{requireWalk(log,1)}catch(error){
         if(error.message!=='Map tap did not start exactly one walk')throw error;
         detected=true;
       }
       return {observed:{intercepted:!!log.suppressed,detected,unchanged:after.stamp===initial.stamp},
         reproducer:{frames:1,tap:log.taps[0],expected:'walk',observed:log.commands.map(c=>c.op)}};
     });
   await tap(route.ordinary);
   requireWalk(await trace(),1);
   await advance(frames);
   await page.waitForFunction(()=>probe.settled&&probe.events.held,null,{polling:30,timeout:5000});
   await tap(route.farther);
   requireWalk(await trace(),2);
   await advance(frames/2);
   await tap(route.away);
   const moving=await advance(frames);
   await shot('crossing');
   await advance(frames/2);
   // Distinguish the two possible orderings at the same rendered landing.
   // The writer stays delayed in both. Never wait a displayed frame for it.
   await page.waitForFunction(({rev,late})=>late?probe.events.pending:
     probe.ready&&probe.state.revision===rev+4,{rev,late},{polling:25,timeout:5000});
   const out=await advance(1);
   await tap(route.home);
   if(late){
     await page.evaluate(()=>probe.deliver());
     await page.waitForFunction(r=>probe.state.revision>=r||probe.events.commands.some(c=>c.op==='extend'),
       rev+4,{polling:25,timeout:5000});
     // Give a deferred command time to run before judging its outcome.
     await advance(frames*2);
     await page.waitForFunction(()=>probe.ready,null,{polling:25,timeout:5000});
     const after=await state(),log=recorded=await trace();
     const tap=log.taps.at(-1),arrival=log.draws.find(d=>d.hero[0]===route.away[0]);
     const observed={delayed:log.pending<tap.frame,framesToReverse:tap.frame-arrival.frame,
       touched:tap.board&&tap.trusted,returned:after.room===initial.room,
       matchesSession:after.stamp===fixture.stamp,decisions:after.revision-rev,errors:errors.length};
     await shot('result');
     await page.evaluate(()=>probe.release());
     await page.waitForFunction(()=>probe.saved,null,{polling:25,timeout:5000});
     return {observed,...evidence,
       ...(observed.returned?{}:{cause:'Return tap lost while outward acknowledgment was in flight'})};
   }
   await advance(frames);
   await page.waitForFunction(r=>probe.ready&&probe.state.revision>=r,rev+6,{polling:30,timeout:5000});
   const back=await state(),log=recorded=await trace();
   const beforeWrite=await page.evaluate(()=>probe.disk());
   await page.evaluate(()=>probe.release());
   await page.waitForFunction(()=>probe.saved,null,{polling:30,timeout:5000});
   const afterWrite=await page.evaluate(()=>probe.disk());
   await page.reload();
   const resume=await ready();
   await shot('reopened');
   const gestures=log.taps.slice(-4);
   const expectedTargets=[route.home,route.ordinary,route.home,route.away,route.home];
   const starts=[gestures[0].frame,gestures[1].frame,gestures[1].frame+frames,gestures[3].frame];
   const times=starts.map((start,i)=>{
     const from=expectedTargets[i],to=expectedTargets[i+1];
     for(let f=1;f<=frames;f++){
       const rendered=log.draws.find(d=>d.frame===start+f);
       const expected=from.map((v,j)=>v+(to[j]-v)*f/frames);
       if(!rendered||!expected.every((n,j)=>n===rendered.hero[j]))return null;
     }
     const last=log.draws.find(d=>d.frame===start+frames);
     return Math.round((last.ms-start*355/(frames*rate))*1e3)/1e3;
   });
   const arrival=log.draws.find(d=>d.frame===starts[2]+frames);
   const observed={times,framesToReverse:gestures[3].frame-(starts[2]+frames),decisions:back.revision-rev,
     input:gestures.every(g=>g.trusted&&g.board),redirects:log.commands.filter(c=>c.op==='redirect').length,
     stop:moving.stop&&!back.stop,rooms:out.room!==initial.room&&back.room===initial.room,
     camera:log.draws.every(d=>d.mounted&&d.camera),party:back.party.map(p=>p.at),out:[out.feet,arrival?.buddy??null],
     delayed:back.held&&!back.saved&&beforeWrite===rev,committed:afterWrite===back.revision,
     matchesSession:back.stamp===fixture.stamp,restored:back.stamp===resume.stamp&&resume.revision===back.revision,
     errors:errors.length};
   return {observed,...evidence};
 }catch(error){
   await shot('failure').catch(()=>{});
   throw error;
 }finally{
   const events=recorded??await trace().catch(()=>null);
   await context.close();
   fs.writeFileSync(path.join(dir,stem+'-trace.json'),JSON.stringify(events),{mode:0o600});
 }
}
async function exercise(dir,fixtures,check){
 const previous=process.env.ANDND_AUDIT_53;
 let kit;
 try{
   process.env.ANDND_AUDIT_53='1';
   kit=await prepare();
 }finally{
   if(previous===undefined)delete process.env.ANDND_AUDIT_53;
   else process.env.ANDND_AUDIT_53=previous;
 }
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const width of [320,390]){
     for(const f of fixtures.rates){
       const {rate,path:p}=f;
       await check('door-'+width+'-'+rate+'x','controls',
         ['Hold the save writer','Tap one ordinary step','Tap beyond the door','Redirect to its first landing',
           'Tap back on the next frame','Release the writer and reload'],
         {times:Array(4).fill(Math.round(355000/rate)/1000),framesToReverse:1,decisions:6,input:true,redirects:1,
           stop:true,rooms:true,camera:true,party:p.seats[1],out:p.seats[0],delayed:true,committed:true,matchesSession:true,restored:true,errors:0},
         ()=>journey(kit,browser,dir,width,f,check));
     }
     const fast=fixtures.rates.find(f=>f.rate===3);
     if(fast)await check('door-'+width+'-3x-late','controls',
       ['Hold the save writer','Take one step away from the door','Tap two squares beyond the threshold',
         'Redirect to the first landing','Hold the outward receipt','Tap the original threshold on the next frame',
         'Deliver the receipt and observe the return'],
       {delayed:true,framesToReverse:1,touched:true,returned:true,matchesSession:true,decisions:6,errors:0},
       ()=>journey(kit,browser,dir,width,{...fast,late:true},check));
     if(fixtures.lock)await check('door-'+width+'-locked','controls',
       ['Stand at the locked threshold','Tap the registered landing beyond it','Wait two step periods'],
       {touched:true,unchanged:true,commands:0,stopped:true,errors:0},()=>journey(kit,browser,dir,width,fixtures.lock,check));
   }
 }finally{await browser.close()}
}
module.exports={exercise,journey};
