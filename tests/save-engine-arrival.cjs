'use strict';
// Synthetic Android fixture. Hold the real writer just before strict CAS.
// Only the disposable browser sees this worker wrapper or the test gate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {install}=require('./room-journey.cjs');
const evidence=process.env.ANDND_ARRIVAL_SHOTS;
const shot=(p,name)=>evidence?p.screenshot({path:path.join(evidence,name+'.png')}):undefined;
function observe({play,mode,long}){
 if(long)localStorage.setItem('andnd.exploration.pace.1.'+play,'3');
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 localStorage.setItem('andnd.camera.mode.1',mode);
 const post=Worker.prototype.postMessage;
 window.results={events:[],draws:[]};
 const {events,draws}=results;
 window.journeyTrace={blit({p,stride,t}){draws.push({p,stride,t})}};
 Worker.prototype.postMessage=function(m,...args){
   if(m.op==='retrySave')events.push('drain');
   if(m.command){
     events.push(m.command.op);
     if(!this.watched){
       this.watched=true;window.writer=this;
       this.addEventListener('message',e=>{
         const d=e.data;
         if(d.held){events.push('held');return}
         if(d.saveState&&e.isTrusted){window.lastNotice=d;events.push(d.status.saveError?'error':d.status.saving?'saving':'saved')}
         if(d.value?.actions){window.last=d.value;roomJourney.received({proof:true,value:last});events.push(d.accepted?'accepted':'reply')}
       });
     }
   }
   return post.call(this,m,...args);
 };
 window.info=()=>{
   const preview=document.querySelector('.cm-preview');
   const {q,r}=last.chart.chart.active;
   return {label:document.querySelector('.cm-trigger').getAttribute('aria-description'),expect:'Square '+q+', '+r,
     feet:roomJourney.feet(),landmark:roomJourney.project(window.point),lens:roomJourney.lens(),
     pixels:preview.toDataURL(),rev:last.revision};
 };
 window.start=()=>{
   const f=last.frame,p=f.orbit.points;
   window.point=p[f.actors[0]];
   window.xy=roomJourney.project(p[f.walk.routes.find(r=>r.path.length===1&&!f.portals.some(c=>String(p[c.at])===String(p[r.path[0]]))).path[0]]);
   return [xy,last.revision];
 };
 window.threshold=()=>{
   const f=last.frame,door=last.actions.find(a=>a.verb==='go'&&a.passageKey&&a.atSite===false);
   const portal=f.portals.find(p=>p.choice===door?.id);
   return portal&&roomJourney.project(f.orbit.points[portal.point]);
 };
 window.logRows=revision=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('andnd.game-log.1');
   req.onsuccess=()=>{
     const db=req.result,tx=db.transaction('rows','readonly');
     const query=tx.objectStore('rows').count(IDBKeyRange.bound([play,revision],[play,Infinity]));
     tx.oncomplete=()=>{db.close();resolve(query.result)};
     tx.onabort=reject;
   };
   req.onerror=reject;
 });
 window.saved=()=>!DMConnect.local.writing(play);
 window.ready=()=>window.last&&roomJourney.lens()&&!document.querySelector('.oh-walking');
}
// Use the release journey’s two-finger pan without changing that gate.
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

async function outdoor(page){
 const {goal,next,rev}=await page.evaluate(()=>{
   const w=WaypointTree.read(last),ps=w.points;
   const r=[...w.targets.values()].find(r=>{
     if(r.path.length!==102)return false;
     const a=ps[r.path[99]],b=ps[r.path[101]];
     return a[0]===w.here[0]+70&&a[1]===w.here[1]-28&&b[0]===a[0]+2&&b[1]===a[1];
   });
   if(!r||!last.rulePreferences.values.fastRun)throw Error('Long fixture changed');
   window.point=ps[r.path[99]];
   return {goal:point,next:ps[r.path[101]],rev:last.revision};
 });
 await pan(page,goal);
 await page.touchscreen.tap(...await page.evaluate(()=>roomJourney.project(point)));
 await page.waitForFunction(()=>results.events.includes('held')&&roomJourney.feet().every((x,i)=>Math.abs(x-point[i])<.001),null,{timeout:30000});
 await page.touchscreen.tap(...await page.evaluate(p=>roomJourney.project(p),next));
 await page.waitForFunction(r=>ready()&&last.revision===r+102,rev);
 assert.equal(await page.evaluate(()=>saved()),false);
 await page.waitForTimeout(600);
 const at=await page.evaluate(()=>info());
 assert.equal(at.label,at.expect);
 await shot(page,'outdoor');
 // A lifecycle drain must not release Save and leave before strict commit.
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
 await page.locator('[data-oh=menu]:visible').tap();
 await page.getByText('Save and leave',{exact:true}).filter({visible:true}).tap();
 await page.waitForSelector('#session-save-warning');
 assert.equal(await page.evaluate(()=>CampaignApp.screen),'sessionPlay');
 await shot(page,'leave');
 await page.evaluate(()=>writer.postMessage({testGate:true}));
 await page.waitForSelector('#session-resume-0');
 await page.locator('#session-resume-0').tap();
 await page.waitForFunction(r=>ready()&&last.revision===r&&CampaignApp.screen==='sessionPlay',at.rev);
 const reopened=await page.evaluate(()=>info());
 assert.deepEqual(reopened.feet,at.feet);
 const {events,draws}=await page.evaluate(()=>results);
 assert(events.indexOf('drain')>events.indexOf('held')&&events.indexOf('drain')<events.indexOf('saved'));
 return {rate:3,n:at.rev-rev,drains:events.filter(x=>x==='drain').length,draws:draws.length};
}
async function check(kit,browser,raw,width,mode,long=false){
 const hold='await journal(play,{...h.disk,after});';
 assert.equal(kit.worker.split(hold).length,2);
 const worker=kit.worker.replace(hold,`if(!self.released){
   postMessage({held:true});
   const fail=await new Promise(done=>{self.release=done});
   if(fail)throw Error("LOCAL_QUOTA");
 } `+hold)+`
 const run=self.onmessage;
 self.onmessage=e=>{
   if(e.data.testGate){self.released=true;self.release(e.data.fail)}
   else run(e)
 };`;
 const {play}=JSON.parse(raw).data;
 const {context,page}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:async c=>{
   await c.route('**/house-worker.js',r=>r.fulfill({contentType:'text/javascript',body:worker}));
   await c.addInitScript(install);await c.addInitScript(observe,{play,mode,long});
 }});
 const errors=[];page.on('pageerror',e=>errors.push(e.name));
 try{
   await page.locator('#session-resume-0').tap();
   await page.waitForFunction(()=>ready());
   if(long){const report=await outdoor(page);assert.deepEqual(errors,[]);return report}
   const [xy,rev]=await page.evaluate(()=>start());
   await page.touchscreen.tap(...xy);
   await page.waitForFunction(r=>ready()&&last.revision===r+1&&results.events.includes('held'),rev);
   const first=await page.evaluate(()=>info());
   assert.equal(first.label,first.expect);
   const door=await page.evaluate(()=>threshold());
   assert(door&&door.every(Number.isFinite));
   await shot(page,width+'-approach');
   await page.touchscreen.tap(...door);
   await page.waitForFunction(r=>ready()&&last.revision===r+4,rev,{timeout:10000}).catch(async e=>{
     console.error('approach',width,await page.evaluate(r=>[last.revision-r,results.events,!!document.querySelector('.oh-card')],rev));throw e;
   });
   await page.waitForTimeout(1100);
   await shot(page,width+'-crossed');
   const before=await page.evaluate(()=>info());
   assert.equal(before.label,before.expect);
   assert.equal(await page.evaluate(()=>saved()),false);
   assert.equal(await page.evaluate(r=>logRows(r+1),rev),0,'unwritten history exposed on disk');
   const fault=mode==='sticky';
   await page.evaluate(fail=>writer.postMessage({testGate:true,fail}),fault);
   if(fault){
     await page.waitForSelector('#session-save-warning');
     await page.evaluate(()=>{
       const status={...lastNotice.status,saving:false,saveError:null};
       writer.dispatchEvent(new MessageEvent('message',{data:{...lastNotice,status}}));
       writer.dispatchEvent(new MessageEvent('message',{data:{...lastNotice,status:{...status,seq:status.seq-1}}}));
     });
     assert.equal(await page.evaluate(()=>saved()),false);
     await shot(page,width+'-fault');
     await page.locator('#session-save-warning').tap();
   }
   await page.waitForFunction(()=>saved());
   await page.waitForTimeout(180);
   await page.waitForFunction(async r=>(await logRows(r+1))>0,rev,{timeout:3000});
   const after=await page.evaluate(()=>info());
   assert.deepEqual(after,before,'late write altered the observer');
   const {events,draws}=await page.evaluate(()=>results);
   assert(events.includes('accepted'));
   assert.equal(events.filter(x=>x==='walk').length,3);
   assert(draws.some(x=>x.stride>0));
   assert.deepEqual(errors,[]);
   return {width,mode,events,delta:after.rev-rev,draws:draws.length};
 }finally{await context.close()}
}
async function main(){
 const raw=fs.readFileSync(path.join(__dirname,'../private/architecture-audit/5.3/code/inside.json'),'utf8');
 assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),'644e8a94343c0ff2103e520268d2fd9ef4dd577a94f4c094edfe6f278f222ce5');
 const kit=await require('../tools/architecture_audit/journey/fixture53.cjs').prepare();
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,mode] of [[320,'free'],[390,'sticky']])console.log(await check(kit,browser,raw,width,mode));
   const run=fs.readFileSync(path.join(__dirname,'../private/release163/view/run.json'),'utf8');
   assert.equal(require('node:crypto').createHash('sha256').update(run).digest('hex'),'186909776788e96824aba8c214ba72940b70e33d0b282224a260bf5285f6e1f7');
   console.log(await check(kit,browser,run,390,'sticky',true));
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.name,e.message.slice(0,150),e.stack.split('\n').filter(x=>x.includes('arrival.cjs')).slice(0,2));process.exitCode=1});
