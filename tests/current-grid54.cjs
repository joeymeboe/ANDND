'use strict';
// One installed worker and a sealed synthetic arrival. No network, device or live profile.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const input=path.resolve(__dirname,'../private/architecture-audit/5.3/code/inside.json');
const {install}=require('./room-journey.cjs');
function observe(){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 localStorage.setItem('andnd.square.stick','1');
 localStorage.setItem('andnd.camera.mode.1','free');
 const real=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);
 let mark,tick,frame,at;
 performance.now=()=>window.trace?at:real();
 const board=()=>document.querySelector('canvas.rv-board');
 const measure=()=>{
  const b=board(),rect=b?.getBoundingClientRect(),stop=document.querySelector('[data-oh=stop]:not([hidden]):enabled');
  return {box:rect&&[rect.x,rect.y,rect.width,rect.height],surface:b===window.surface,
   feet:roomJourney.feet(),lens:roomJourney.lens(),points:window.landmarks.map(p=>roomJourney.project(p)),stop:!!stop?.getClientRects().length,
   pad:!!document.querySelector('#joystick:not([hidden]),.roomStickSpace,.sq-pad,.dpad,.d-pad,[data-exp=joystick],[data-sq=joystick]'),
   message:/\bwalking\b|joystick|d.pad/i.test(document.querySelector('#session-room')?.innerText??'')};
 };
 window.journeyTrace={blit({p,stride,board}){if(window.trace)trace.draws.push({time:at-mark,move:stride>0,p,revision:last.revision,same:board===surface})}};
 window.requestAnimationFrame=fn=>raf(t=>{
  if(window.trace&&t!==frame){frame=t;at=mark+(++tick*355)/32;trace.frames.push(measure())}
  fn(window.trace?at:t);
 });
 const post=Worker.prototype.postMessage,seen=new WeakSet();
 Worker.prototype.postMessage=function(m,...args){
  if(window.trace&&m.command)trace.ops.push(m.command.op);
  if(!seen.has(this)){
   seen.add(this);this.addEventListener('message',({data})=>{
    if(data?.value?.actions){window.last=data.value;roomJourney.received({proof:true,value:last})}
   });
  }
  return post.call(this,m,...args);
 };
 window.arm=door=>{
  const f=last.frame,pts=f.orbit.points,offset=f.floor.offset;
  const world=i=>pts[i].map((x,k)=>x+(offset[k]||0));
  const a=last.actions.find(x=>x.threshold),portal=f.portals.find(q=>q.choice===a?.id);
  const route=f.walk.routes.find(r=>r.path.length===1&&!f.portals.some(c=>String(pts[c.at])===String(pts[r.path[0]])));
  const dest=door?portal?.point:route?.path[0];
  if(dest==null)throw Error('No valid target');
  const origin=world(f.actors[0]);
  window.surface=board();
  window.landmarks=[origin,world(dest),origin.map((v,i)=>v+(i===0?1:0)),origin.map((v,i)=>v+(i===1?1:0))];
  const base=measure();
  addEventListener('pointerup',()=>{
    at=mark=Math.ceil(real());tick=0;frame=null;
    window.trace={base,frames:[],draws:[],ops:[]};
  },{once:true,capture:true});
  return {origin,delta:a?.threshold?.delta,xy:roomJourney.project(world(dest)),revision:last.revision,stamp:last.stamp,place:last.place,actor:last.actor,key:a?.threshold.key};
 };
 window.done=()=>{const value={...trace,final:measure(),landing:last.frame.orbit.points[last.frame.actors[0]].map((x,i)=>x+(last.frame.floor.offset[i]||0)),revision:last.revision,stamp:last.stamp,place:last.place,actor:last.actor,key:last.actions.find(x=>x.threshold)?.threshold.key};window.trace=null;return value};
}
async function exercise(kit,browser,raw,width,kind){
 const {context,page}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:async c=>{await c.addInitScript(install);await c.addInitScript(observe)}});
 const errors=[];page.on('pageerror',e=>errors.push(e.name));
 try{
  await page.locator('#session-resume-0').tap();
  await page.waitForFunction(()=>window.last&&roomJourney.lens());
  const results=[];
  async function probe(door,cancel){
   await page.waitForTimeout(520);
   const before=await page.evaluate(d=>arm(d),door);
   A(before.xy.every(Number.isFinite));if(door)A(before.key);
   await page.touchscreen.tap(...before.xy);
   if(cancel){
    await page.waitForFunction(()=>window.trace?.draws.length>=3);
    await page.locator('[data-oh=stop]:visible').first().tap({timeout:2500});
    await page.waitForFunction(()=>!document.querySelector('.oh-walking'));
   }else await page.waitForFunction(r=>last.revision>r&&!last.pending&&window.trace?.draws.length>0&&!document.querySelector('.oh-walking')&&roomJourney.centered(),before.revision,{timeout:10000}).catch(async e=>{
    console.warn('Probe facts',width,kind,await page.evaluate(({xy,revision})=>({canvas:document.elementFromPoint(...xy)?.matches('canvas'),stopped:!document.querySelector('.oh-walking'),delta:last.revision-revision,ops:window.trace?.ops,draws:window.trace?.draws.length,pending:!!last.pending}),before),errors);
    throw e;
   });
   await page.waitForTimeout(300);
   const result=await page.evaluate(()=>done());
   A.deepEqual(result.ops,['walk']);A(result.draws.length>=3);
   A(result.frames.some(x=>x.stop));A(!result.final.stop);
   A(result.draws.every(x=>x.same),'board replaced');
   const frames=[result.base,...result.frames,result.final];
   // Rooms can use different grid origins. Transfer a fixed landmark by
   // the reader's two endpoints, never by the observed camera displacement.
   const offset=door&&!cancel?result.landing.map((v,i)=>v-before.origin[i]-before.delta[i]):[0,0,0];
   const flat=x=>{
    const [scale,right,up]=x.lens;
    const arrived=offset.some(Boolean)&&x.feet.every((v,i)=>Math.abs(v-result.landing[i])<1e-5);
    const dot=a=>arrived?a.reduce((n,v,i)=>n+v*offset[i],0):0;
    const dx=x.box[2]*.5*scale[0]*dot(right),dy=-x.box[3]*.5*scale[1]*dot(up);
    return [...x.box,...x.points.flatMap(([u,v])=>[u+dx,v+dy])];
   };
   A(frames.every(x=>x.surface&&!x.message&&!x.pad),'grid controls or surface');
   const start=flat(result.base);
   const drift=Math.max(...frames.flatMap(x=>flat(x).map((v,i)=>Math.abs(v-start[i]))));
   A(drift<=.5,'Scenery drift '+drift+' at '+width+' '+kind+' cancel='+cancel);
   A.equal(result.revision-before.revision,cancel?0:door?2:1);
   A.equal(result.actor,before.actor);
   if(cancel)A.equal(before.stamp,result.stamp);
   if(door){A.equal(result.key,before.key);A.equal(result.place===before.place,cancel)}
   else A.equal(result.place,before.place);
   const moving=result.draws.filter(x=>x.move);
   const arrival=result.draws.find(x=>x.time>moving[0]?.time&&!x.move);
   results.push({door,cancel,width,frames:frames.length,drift,draws:result.draws.length,arrival:arrival?.time,delta:result.revision-before.revision});
   return {before,result};
  }
  const door=kind==='interior';
  await probe(door,true);
  const a=await probe(door,false);
  if(door){
   const b=await probe(true,false);A.equal(b.result.place,a.before.place);A.equal(a.before.key,b.before.key);
   await probe(false,false);
  }
  const arrivals=results.filter(r=>!r.cancel).map(r=>r.arrival);
  A(arrivals.every(ms=>ms===355),"Expected one 355 ms segment for each step and crossing, got "+arrivals.join(","));
  A.deepEqual(errors,[]);
  return results;
 }finally{await context.close()}
}
async function run(kind){
 A(['steady','interior'].includes(kind));
 process.env.ANDND_AUDIT_53='1'; // in-memory diagnostic only
 const {chromium}=require('playwright');
 A.equal(fs.realpathSync(input),input);
 const raw=fs.readFileSync(input,'utf8');A.equal(hash(raw),'644e8a94343c0ff2103e520268d2fd9ef4dd577a94f4c094edfe6f278f222ce5');
 const kit=await require('../tools/architecture_audit/journey/fixture53.cjs').prepare();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const rows=[];
 try{for(const width of [320,390])rows.push(...await exercise(kit,browser,raw,width,kind))}finally{await browser.close()}
 console.log(JSON.stringify({kind,client:hash(kit.html),worker:hash(kit.worker),fixture:hash(raw),rows}));
}
module.exports=kind=>run(kind).catch(e=>{console.error(e.name,e.message.slice(0,130),e.stack.split('\n').filter(s=>s.includes('current-grid54')).slice(0,2));process.exitCode=1});
