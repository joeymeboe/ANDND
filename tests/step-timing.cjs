'use strict';
// STEP_TIMING=1 node tests/local-first-journey.cjs
// Disposable 390 px client. Measure the selected model at the final WebGL
// canvas blit. Keep only time and distance in the exported observations.
const assert=require('node:assert/strict');
const round=x=>Math.round(x*10)/10;
module.exports=async function run(page){
 const records=[],fixed=[];
 await page.evaluate(()=>{
   const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
   document.querySelector('#session-room .rv-locate').click();
   // One pass supplies identical frame timestamps. A separate pass leaves
   // the browser clock untouched. Worker execution and all I/O stay live.
   const raf=requestAnimationFrame.bind(window),real=performance.now.bind(performance);
   let at=0,stamp,tick;
   const clock=()=>window.stepClock?.controlled&&window.stepClock.armed;
   performance.now=()=>clock()?at:real();
   window.requestAnimationFrame=fn=>raf(t=>{
     if(!clock())return fn(t);
     if(t!==stamp){
       stamp=t;
       // Derive each timestamp from its index. Repeated additions of a
       // third of a millisecond can introduce an artificial late frame.
       at=stepClock.t+(++tick*355)/(16*stepClock.rate);
     }
     fn(at);
   });
   window.edgeProbe={
     list(){
       const v=fixture.view,f=v.frame,here=roomJourney.feet(),points=f.orbit.points;
       const b=document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
       function target(p,door){
         const [x,y]=roomJourney.project(p);
         const d=gap(here,p);
         const clear=document.elementFromPoint(x,y)===b;
         return {x,y,p:p.slice(0,2),d,door,clear};
       }
       const steps=f.walk.routes.filter(r=>r.path.length===1).map(r=>target(points[r.path[0]].map((n,i)=>n+(f.floor.offset[i]||0)),false));
       const doors=(f.floor.waypoints||[]).filter(t=>!t.deck&&t.room!==f.walk.key&&t.path.length<=2)
         .map(t=>target([t.cell[0]+.5,t.cell[1]+.5,0],true));
       return {here,place:v.place,revision:v.revision,steps,doors};
     },
     arm({p,controlled,rate}){
       const origin=roomJourney.feet(),before=fixture.view,rev=before.revision;
       const c=window.stepClock={origin,goal:p,rev,controlled,rate,samples:[],messages:[],frames:[]};
       document.addEventListener('pointerup',()=>{
         at=Math.ceil(real());tick=0;stamp=undefined;c.armed=true;
         c.t=performance.now();
         const board=document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
         c.continuous=true;
         const parents=new Set();
         for(let el=board;el;el=el.parentElement)parents.add(el);
         c.watch=new MutationObserver(records=>{
           for(const row of records)for(const node of row.removedNodes)if(parents.has(node))c.continuous=false;
         });
         c.watch.observe(document.body,{childList:true,subtree:true});
         function sample(){
           if(c!==window.stepClock)return;
           const now=performance.now();
           if(document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board')!==board)c.continuous=false;
           c.frames.push([now,roomJourney.feet()]);
           if(fixture.view.revision>rev&&roomJourney.centered()&&!document.querySelector('.rv-stop:not([hidden])')){
             c.sameRoom=fixture.view.place===before.place;c.hit=gap(roomJourney.feet(),p)<.001;c.done=true;return;
           }
           if(now-c.t>4200){c.fail=true;return}
           requestAnimationFrame(sample);
         }
         requestAnimationFrame(sample);
       },{capture:true,once:true});
     },
     result(){
       const c=window.stepClock;c.watch.disconnect();delete window.stepClock;
       const off=t=>t-c.t;
       return {start:c.t,rate:c.rate,continuous:c.continuous,arrival:c.hit,interior:c.sameRoom,failed:c.fail,events:c.messages.map(([op,t])=>[op,off(t)]),
         origin:c.origin,draws:c.samples.filter(s=>s.t>=c.t).map(s=>[off(s.t),s.p]),
         frames:c.frames.map(([t,d])=>[off(t),d])};
     }
   };
 });
 const list=()=>page.evaluate(()=>edgeProbe.list());
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const status=await list();
 const describe=s=>[s.place,s.steps.map(q=>[q.d,q.clear]),s.doors.map(q=>[q.d,q.clear]).sort((a,b)=>a[0]-b[0]).slice(0,3)];
 console.log('Adjacent candidates',JSON.stringify(describe(status)));
 const pick=rows=>rows.find(r=>r.clear&&Math.abs(r.d-1)<.001);
 const origin=status.here,inside=pick(status.steps),outside=pick(status.doors);
 assert(inside&&outside);
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 // Map each actual draw to distance along the path. A real frame may
 // straddle a square center without landing exactly on it.
 function trace(s,centers){
   const segments=centers.slice(1).map((b,i)=>{
     const a=centers[i],x=b[0]-a[0],y=b[1]-a[1];
     assert.equal(Math.abs(x)+Math.abs(y),1);
     return p=>{
       const part=Math.max(0,Math.min(1,(p[0]-a[0])*x+(p[1]-a[1])*y));
       return [gap(p,[a[0]+part*x,a[1]+part*y]),i+part];
     };
   });
   let last=0;
   const draws=[];
   for(const [t,p] of s.draws){
     const [err,d]=segments.map(fn=>fn(p)).sort((a,b)=>a[0]-b[0])[0];
     assert(err<.0001,'departure from floor path');
     if(d===last)continue;
     assert(d>last,'backwards motion');
     draws.push([t,d]);last=d;
     if(d===segments.length)break;
   }
   assert.equal(last,segments.length,'visual arrival');
   return draws;
 }
 function record(s,kind,path,controlled){
   const draws=trace(s,path);
   for(let i=0;i<path.length-1;i++){
     const tag=kind==='through'&&i===0?'approach':kind;
     const begin=i?draws.find(([,d])=>d>=i)[0]:0;
     const motion=draws.filter(([,d])=>d>i);
     const end=motion.findIndex(([,d])=>d>=i+1);
     const points=motion.slice(0,end+1).map(([t,d])=>[t-begin,d-i]);
     if(controlled){
       const time=n=>s.start+n*355/(16*s.rate);
       const expected=Array.from({length:16},(_,j)=>[time(i*16+j+1)-time(i*16),(j+1)/16]);
       assert.deepEqual(points,expected,tag+' must show each fraction at its exact frame time');
       fixed.push({edge:tag,rate:s.rate,points});
     }else{
       const gaps=points.map(([t],j)=>t-(points[j-1]?.[0]??0));
       const row={edge:tag,total:round(points.at(-1)[0]),firstMotion:round(points[0][0]),
         maxGap:round(Math.max(...gaps)),firstFraction:round(points[0][1]*100),moves:points.length,
         events:s.events.map(([op,t])=>[op,round(t)])};
       records.push({row,points});
     }
   }
 }
 async function tap(kind,p,controlled,rate){
   const at=await list(),door=kind!=='inside',through=kind==='through';
   const to=(door?at.doors:at.steps).find(r=>gap(r.p,p)<.001);
   if(!to?.clear)throw Error('No clear map target for '+kind+' '+JSON.stringify(describe(at)));
   await page.evaluate(args=>edgeProbe.arm(args),{p:to.p,controlled,rate});
   await page.touchscreen.tap(to.x,to.y);
   await page.waitForFunction(()=>stepClock.done||stepClock.fail,null,{timeout:6500});
   const s=await page.evaluate(()=>edgeProbe.result());
   if(!s.arrival||s.interior===door||s.failed)throw Error('Wrong or intercepted tap '+JSON.stringify([kind,s.arrival,s.interior,s.failed,s.events,s.draws.length]));
   assert(s.continuous,'canvas changed during '+kind);
   assert.deepEqual(s.events.map(e=>e[0]),['walk','reply'],kind+' must use one walk');
   record(s,kind,through?[s.origin,origin,p]:[s.origin,p],controlled);
 }
 for(const rate of [1,0,0,0,0,2,3]){
   const controlled=!!rate;
   if(rate>1){
     await page.evaluate(()=>document.getElementById('session-optional-rules').click());
     const field=page.locator('#session-rules-value-fastRun');
     assert.equal(await field.inputValue(),String(rate-1));
     await field.selectOption(String(rate));
     await page.click('#session-rules-apply');
     await page.waitForFunction(()=>fixture.view.rulePreferences?.values.fastRun&&roomJourney.centered()&&
       !document.querySelector('#session-rules-value-fastRun'));
     await page.evaluate(()=>document.querySelector('#session-room .rv-locate').click());
   }
   await tap('inside',inside.p,controlled,rate||1);
   await tap('through',outside.p,controlled,rate||1);
   await tap('reverse',origin,controlled,rate||1);
   if(controlled)console.log('PASS',rate+'x exact canvas displacement at 16 timestamps per square, one uninterrupted walk per tap');
 }
 const summary=summarize(records);
 if(process.env.EDGE_RECORD)require('node:fs').writeFileSync(process.env.EDGE_RECORD,JSON.stringify({fixed,summary,records}));
 console.log(JSON.stringify(summary));
};
function summarize(records){
 const result={};
 for(const edge of ['inside','approach','through','reverse']){
   const sample=records.map(s=>s.row).filter(r=>r.edge===edge);
   assert.equal(sample.length,4);
   const median=key=>{
     const a=sample.map(r=>r[key]).sort((a,b)=>a-b);
     return round((a[1]+a[2])/2);
   };
   result[edge]={samples:sample.length,totalMs:median('total'),firstMotionMs:median('firstMotion'),
     medianMaxGapMs:median('maxGap'),longestGapMs:Math.max(...sample.map(r=>r.maxGap)),
     firstDrawPercent:median('firstFraction')};
 }
 return result;
}
module.exports.summarize=summarize;
