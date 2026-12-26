'use strict';
// Exercise the actual mobile HTML, worker and HUD against isolated generated
// saves. Photos stay private. The observer reads only painted or public data.
process.env.ANDND_AUDIT_53='1';
const A=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const route=require('./interaction-markers.cjs'),journey=require('./room-journey.cjs');
const prepare=require('../tools/architecture_audit/journey/fixture53.cjs').prepare;
function observe(){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const post=Worker.prototype.postMessage,seen=new WeakSet();
 window.selected=[];
 const ctx=CanvasRenderingContext2D.prototype,fill=ctx.fillText;
 window.hints=[];
 ctx.fillText=function(text,...rest){
   if(this.canvas.matches('.rv-board')&&/^[0-9]+$/.test(text))hints.push(Number(text));
   return fill.call(this,text,...rest);
 };
 Worker.prototype.postMessage=function(m,...args){
   if(m.op==='play'&&m.command?.choice)selected.push(m.command.choice);
   if(!seen.has(this)){
     seen.add(this);
     this.addEventListener('message',({data})=>{
       if(data?.value?.actions)window.observed=data.value;
     });
   }
   return post.call(this,m,...args);
 };
}
// Repeat only the selected command on a fresh copy of the same checkpoint.
// The full menu does not rely on a successful hit or a visible marker.
async function allActions(browser,kit,raw,id){
 const {context,page}=await kit.install(browser,{raw,width:320,height:700,setup:c=>c.addInitScript(observe)});
 try{
   await page.locator('#session-resume-0').tap();
   await page.locator('[data-oh="all"]').tap();
   const {index,revision}=await page.evaluate(key=>({
     index:observed.actions.findIndex(a=>a.id===key),revision:observed.revision
   }),id);
   A(index>=0);
   await page.locator('.oh-panel [data-offer="'+index+'"]').tap();
   await page.waitForFunction(n=>observed.revision>n,revision);
   A.deepEqual(await page.evaluate(()=>selected),[id]);
 }finally{await context.close()}
}
async function check(browser,kit,raw,width,baseline,shots){
 const {context,page}=await kit.install(browser,{width,height:width===320?700:844,raw,setup:async c=>{
   await c.addInitScript(journey.install);
   await c.addInitScript(observe);
 }});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 const tap=s=>page.locator(s).tap(),hud=key=>tap('[data-oh="'+key+'"]');
 const shot=key=>shots&&page.screenshot({path:path.join(shots,key+'-'+width+'.png')});
 const panel=page.locator('.oh-panel');
 const offerIDs=()=>panel.locator('[data-offer]').evaluateAll(rows=>rows.map(row=>observed.actions[+row.dataset.offer].id));
 const paint=()=>page.evaluate(()=>roomJourney.markerCenters());
 try{
   await tap('#session-resume-0');
   await page.waitForFunction(()=>window.observed?.frame?.orbit&&document.querySelector('.oh-hud')&&roomJourney.lens());
   page.setDefaultTimeout(5000);
   const initial=await page.evaluate(()=>{
     const v=observed,f=v.frame,links=f.portals.filter(p=>p.at===null&&p.available);
     return {floor:document.querySelector('.oh-floor')?.textContent,revision:v.revision,
       links:links.length,groups:f.picks?.length??0,actions:v.actions.length,lens:roomJourney.lens()};
   });
   A.match(initial.floor,/Level E/);A.equal((await paint()).length,0);
   await hud('eye');
   const marks=await paint();
   await shot(baseline?'before':'after');
   await hud('all');
   const all=await offerIDs();await shot(baseline?'before-all':'all');
   const report={width,revision:initial.revision,links:initial.links,markers:marks.length,groups:initial.groups,menu:all.length};
   if(baseline){
     A.equal(initial.links,0);A(all.length>=8);A.equal(marks.length,1);
     return report;
   }
   await hud('close');
   A.equal(initial.links,11);A.equal(initial.groups,3);A.equal(all.length,11);
   A.equal(marks.length,4);
   A.deepEqual(await page.evaluate(()=>hints.slice(-4)),[1,2,3,4]);
   const targets=await page.evaluate(()=>{
     const f=observed.frame,{xyz,tri}=f.orbit;
     const world=p=>p.map((n,i)=>n+(f.floor.offset[i]||0));
     // Use the actual top of the mesh, not the marker origin on its front.
     return f.picks.map(g=>{
       const vertices=g.ranges.flatMap(([i,n])=>tri.slice(i,i+n).flatMap(t=>t.slice(0,3).map(k=>xyz[k])));
       const p=[0,1,2].map(i=>{
         const vs=vertices.map(v=>v[i]);
         return i===2?Math.max(...vs):(Math.min(...vs)+Math.max(...vs))/2;
       });
       return {index:g.portals[0],at:roomJourney.project(world(p)),label:g.label,
         ids:g.portals.map(i=>f.portals[i].choice)};
     }).sort((a,b)=>a.index-b.index);
   });
   A.deepEqual(targets.flatMap(t=>t.ids).sort(),all.slice().sort());
   const locker=targets.find(t=>t.ids.length===8);
   A(locker);
   async function open(t,xy){
     await page.touchscreen.tap(...xy);
     await panel.waitFor();A.equal(await panel.getAttribute('aria-label'),t.label);
     A.deepEqual(await offerIDs(),t.ids);
   }
   // One exit precedes the three current subjects. Its marker is not an
   // alternate way to select the first object.
   for(const [i,t] of targets.entries()){
     await open(t,marks[i+1]);
     if(t===locker)await shot('locker');
     await hud('close');
   }
   await hud('eye');A.equal((await paint()).length,0);
   await open(locker,locker.at);
   A.deepEqual(await page.evaluate(()=>roomJourney.lens()),initial.lens);
   A.deepEqual(await page.evaluate(()=>selected),[]);
   if(width===390){
     await hud('close');await hud('eye');await open(locker,marks[1]);
   }
   await panel.locator('[data-offer]').first().tap();
   await page.waitForFunction(()=>selected.length);
   A.deepEqual(await page.evaluate(()=>selected),[locker.ids[0]]);
   await page.waitForFunction(n=>observed.revision>n,initial.revision);
   if(width===320)await allActions(browser,kit,raw,locker.ids[0]);
   return {...report,physical:true,command:width===320?'surface and full menu':'marker',camera:'steady'};
 }finally{await context.close();A.deepEqual(errors,[])}
}
async function main(){
 const kit=await prepare();
 const a=route.bedroom();a.action('locker');
 const raw=route.bootstrap(a,kit.pack.manifest.generation);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const width of [320,390])console.log(JSON.stringify(await check(browser,kit,raw,width,false,process.env.MARKER_SHOTS)));
 }finally{await browser.close()}
}
module.exports={check};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
