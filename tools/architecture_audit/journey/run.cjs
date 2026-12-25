'use strict';
// Same test harness as tests/world74-play.cjs. No preload, old QA or live saves.
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {launch,pk,open,read,tap,all,after,wait,resume}=require('../../../tests/world74-play-helper.cjs');
const {surface}=require('../../../tests/world74-play.cjs');
const {departure}=require('../../../campaign/offline/departure75.cjs');
const out='private/architecture-audit/3.3/',apk='ANDND-0.155.apk';
const html=cp.execFileSync('unzip',['-p',apk,'assets/ANDND-Play.html'],{maxBuffer:32*1024**2});
assert.equal(hash(html),hash(fs.readFileSync('ANDND-Play.html')));
const report={apk:hash(fs.readFileSync(apk)),html:hash(html),runs:[]};
function threshold(){
 // Challenge the first predicate only. No material from a real House state.
 const s={actor:'hero',members:{hero:{status:'alive',emerged:true},ally:{status:'alive',emerged:true}},ending:null,resolution:null};
 const engine={inspect:()=>({state:{play:s},view:{outcome:null},stamp:'test'})};
 assert.equal(departure({},engine,{},'test'),null);
 report.syntheticUnresolvedRejected=true;
}
async function run(browser,width){
 const p=await open(browser,html,width),r={width,steps:[]};report.runs.push(r);
 async function shot(label){
   const file=width+'-'+label+'.png';
   const image=await p.screenshot({path:out+file});
   const s=JSON.parse(JSON.parse(await read(p)).world.expected);
   const sample=await p.evaluate(()=>{
     const a=stepClock.samples.splice(0);
     return {lens:roomJourney.lens(),blits:a.length,gaps:a.slice(1).map((v,i)=>+(v.t-a[i].t).toFixed(2)),pixels:document.querySelector('.rv-board')?.getBoundingClientRect().toJSON()};
   });
   r.steps.push({label,file,sha256:hash(image),map:s.areaId,party:s.actors.filter(a=>a.team==='party').map(a=>a.at),...sample});
   console.log(width,label,s.areaId,sample.blits);
 }
 try{
   await tap(p,'#session-expedition-ready');await tap(p,'#session-expedition-enter');await wait(p);
   await p.evaluate(()=>{window.stepClock={samples:[]}});
   await shot('start');
   await after(p,'arrival');await shot('street');
   await all(p,'enter-e2');await tap(p,'.oh-walking [data-oh=stop]:enabled');await wait(p);
   assert(!JSON.parse(await read(p)).world.commands.includes('enter-e2'));r.stopped=true;
   await shot('stop');
   p.setDefaultTimeout(90000);
   await after(p,'enter-e2');await shot('inside');
   const old=await read(p);
   await p.reload();await tap(p,'#session-catalog-'+pk.id);await resume(p);
   await p.evaluate(()=>{window.stepClock={samples:[]}});
   assert.equal(old,await read(p));r.resumeIdentical=true;await shot('resume');
   await surface(p,[5.5,8.39,.018],'leave-e2');await shot('outside');
   await after(p,'enter-e2');await shot('return');
   assert.deepEqual(r.steps.at(-1).party,r.steps[3].party);
   assert.equal(r.steps[5].map,r.steps[1].map);
 } catch(e){
   r.failure=String(e.message).slice(0,300);
   await p.screenshot({path:out+width+'-failure.png'});console.error(r.failure);
   process.exitCode=1;
 } finally{await p.close();fs.writeFileSync(out+'journey.json',JSON.stringify(report,null,2))}
}
(async()=>{threshold();const b=await launch();try{for(const w of [390,320])await run(b,w)}finally{await b.close()}})();
