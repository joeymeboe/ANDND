'use strict';
// Instrument actual canvas poses, lens and worker sends. Use short sealed
// entry prefixes only. Controlled frames follow tests/step-timing.cjs.
const fs=require('node:fs'),A=require('node:assert/strict'),{chromium}=require('playwright');
const driver=require('../journey/fixture53.cjs'),{install}=require('../../../tests/room-journey.cjs');
const {fixture}=require('./journey53.cjs'),hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const dir='private/architecture-audit/5.3/code/';
function observe(play){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 localStorage.setItem('andnd.appearance.1.'+play,JSON.stringify({hero:{base:'monk',pick:'wizard'},ally:{base:'monk',pick:'warrior'}}));
 const post=Worker.prototype.postMessage,seen=new WeakSet();
 const raf=requestAnimationFrame.bind(window),real=performance.now.bind(performance);
 window.journeyTrace={blit({p,stride,phase,board},c){
   if(!window.log)return;
   log.samples.push({ms:performance.now()-log.start,real:real()-log.begin,p,stride,phase,target:c.target,right:c.right,up:c.up,scale:c.scale,rev:last.revision,board:board===window.surface});
 }};
 let at,tick,t0;
 window.arm=fixed=>{
   window.surface=document.querySelector('.rv-board');
   addEventListener('pointerup',()=>{
     at=Math.ceil(real());tick=0;t0=null;
     window.log={start:fixed?at:real(),begin:real(),samples:[],ops:[],fixed};
   },{once:true,capture:true});
 };
 performance.now=()=>window.log?.fixed?at:real();
 window.requestAnimationFrame=fn=>raf(t=>{
   if(!window.log?.fixed)return fn(t);
   if(t!==t0){t0=t;at=log.start+(++tick*355)/32}
   fn(at);
 });
 Worker.prototype.postMessage=function(m,...args){
   if(window.log&&m?.command)log.ops.push([m.command.op,performance.now()-log.start,real()-log.begin]);
   if(!seen.has(this)){
     seen.add(this);
     this.addEventListener('message',({data:d})=>{
       if(d?.value?.actions){window.last=d.value;roomJourney.received({proof:true,value:last})}
     });
   }
   return post.call(this,m,...args);
 };
}
async function run(kit,browser,width,raw,kind,fixed){
 const out=dir+'clock-'+width+'-'+kind+(fixed?'-fixed':'');
 const {context,page:p}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:async ctx=>{
   await ctx.addInitScript(install);await ctx.addInitScript(observe,JSON.parse(raw).data.play);
 }});
 const result={width,kind,fixed,client:hash(kit.html),worker:hash(kit.worker),records:[],errors:[]};
 p.on('pageerror',e=>result.errors.push(e.message.slice(0,120)));
 const save=()=>fs.writeFileSync(out+'.json',JSON.stringify(result));
 try{
  await p.locator('#session-resume-0').click();
  await p.waitForFunction(()=>window.last&&roomJourney.lens(),null,{timeout:12000});
  async function probe(id,step=false,stop=false){
   await p.waitForTimeout(500);
   const input=await p.evaluate(step=>{
     const v=last,f=v.frame;
     const a=v.actions.find(x=>x.threshold);
     const portal=f.portals.find(q=>q.choice===a?.id);
     const pts=f.orbit.points,origin=pts[f.actors[0]],offset=f.floor.offset;
     const candidates=f.walk.routes.filter(r=>r.path.length===1&&!f.portals.some(c=>String(pts[c.at])===String(pts[r.path[0]])));
     const at=step?candidates[0]?.path[0]:portal?.point;
     const goal=pts[at]?.map((x,i)=>x+(offset[i]||0));
     const xy=goal&&roomJourney.project(goal);
     return {threshold:a?.threshold,origin,goal,xy,portal,rev:v.revision,feet:roomJourney.feet(),lens:roomJourney.lens(),
       visible:xy&&document.elementFromPoint(...xy)?.className,index:v.actions.indexOf(a)};
   },step);
   A(input.xy,'No direct target for '+id);
   await p.evaluate(f=>arm(f),fixed);await p.touchscreen.tap(...input.xy);
   if(stop){
     await p.waitForFunction(()=>log.samples.length>=3);
     await p.locator('[data-oh=stop]:visible').first().click({timeout:1200});
     await p.waitForTimeout(550);
   }
   const ok=stop?await p.evaluate(r=>last.revision===r&&!last.pending&&document.querySelectorAll('[data-oh=stop]:not([hidden])').length===0,input.rev):await p.waitForFunction(r=>last.revision>r&&!last.pending&&window.log?.samples?.some(a=>a.rev===last.revision),input.rev,{timeout:6500}).then(()=>true,()=>false);
   await p.waitForTimeout(240);
   const obs=await p.evaluate(()=>{
     const value={...window.log,rev:last.revision,feet:roomJourney.feet(),lens:roomJourney.lens(),visible:document.body.innerText.slice(-140),reverse:last.actions.find(a=>a.threshold)?.threshold};
     window.log=null;return value;
   });
   result.records.push({id,input,ok,obs});save();
   console.log(width,id,ok,input.rev,obs.rev,input.visible,obs.samples?.length,obs.ops?.map(a=>a.slice(0,2)),obs.feet);
   if(!ok){console.log(input,obs.visible);await p.screenshot({path:out+'-blocked.png'});throw Error('No landing '+id)}
   A(step||obs.reverse?.key===input.threshold?.key,'Reverse mismatch '+id);
  }
  if(kind==='house'){await probe('out');await probe('back');await probe('out-repeat');await probe('back-repeat');if(fixed)await probe('stop',false,true)}
  else{await probe('leave');await probe('enter');await probe('leave-repeat');await probe('enter-repeat');if(fixed)await probe('stop',false,true);await probe('ordinary',true);await probe('ordinary-repeat',true)}
  A(!result.errors.length);
 }finally{save();await context.close()}
}
(async()=>{
 const kit=await driver.prepare(),f=fixture(undefined,true);
 for(const c of ['follow','go','switch',a=>/Light a torch/.test(a.label),'switch'])f.choose(c);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const name of process.argv.slice(2)){
   const [kind,w,clock]=name.split('-');
   try{await run(kit,browser,+w,kind==='house'?f.raw:fs.readFileSync(dir+'inside.json','utf8'),kind,clock==='fixed')}
   catch(e){console.log(e.message.slice(0,200));process.exitCode=1}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,300));process.exitCode=1});
