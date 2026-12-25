'use strict';
// Actual campaign UI, local playReply only, disposable journal. No network,
// enrollment, provider, existing bookmarks or saved player input.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const base=path.resolve(__dirname,'..'),root=process.env.SNAPSHOT?path.resolve(process.env.SNAPSHOT):base;
const load=name=>require(path.join(root,'campaign',name+'.cjs'));
const play='e'.repeat(32),id='d'.repeat(32),K=load('game-runtime').Characters.house43.creator;
const draft=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
const dir=fs.mkdtempSync(path.join(base,'private/mapmaking/v2/pilot-walk-'));
const saves=path.join(dir,'saves'),file=path.join(dir,'app.html');
const journal=load('session-journal40').open(saves),dm=load('dm-house43').open();
const db=load('session-desktop40').openPlaytest(saves),wire=load('session-zero44').playReply;
let v,n=0,width=320,largest=0;
function run(q){
 const raw=wire(db,id,{play,width,orbit:1,floor:1,magic:1,...q});
 largest=Math.max(largest,Buffer.byteLength(raw));assert(largest<=8388608);
 v=JSON.parse(raw).view;
}
function choose(a){
 assert(a);run({op:'choose',stamp:v.stamp,choice:a.id,operation:(++n).toString(16).padStart(32,'0')});
 if(v.pending)choose(v.actions.find(x=>x.verb==='confirm'));
}
function action(destination){
 const {state,head}=journal.read(play).snapshot;
 return dm.scene(dm.restore(state,head)).actions.find(a=>a.op==='go'&&a.destination===destination);
}
async function check(browser,w,full){
 width=w;
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:w===320?640:844}});
 p.setDefaultTimeout(14000);
 const errors=[],receipts=[];p.on('pageerror',e=>errors.push(String(e).slice(0,160)));
 await p.exposeFunction('paired',async (i,q)=>{
   if(q.op==='hello')return JSON.stringify({id:i,status:'ready',magic:1,orbit:1,floor:1,stride:q.stride});
   assert(q.play===play&&q.floor===1&&q.orbit===1);
   const raw=wire(db,i,q);
   // Hold only walking replies. Exercise ordinary lag and a response that
   // takes longer than one stride, without any real network or player data.
   if(q.op==='choose'&&v?.actions.some(a=>a.verb==='step'&&a.id===q.choice))
     await new Promise(resolve=>setTimeout(resolve,w===320?140:1350));
   largest=Math.max(largest,Buffer.byteLength(raw));assert(largest<=8388608);
   const response=JSON.parse(raw);
   v=response.view;
   if(q.stride===1){
     assert(v.stepReceipt&&!v.frame&&!v.chart);
     receipts.push(Buffer.byteLength(raw));
   }
   return raw;
 });
 await p.addInitScript(play=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
   window.ZeroLink={ready:()=>true,cancel(){},send(i,json){
     paired(i,JSON.parse(json)).then(raw=>{
       const r=JSON.parse(raw);
       if(r.view)window.last=r.view;
       if(window.walkSamples&&r.view?.stepReceipt)window.firstReceipt??=performance.now();
       window.andndZeroReply(i,raw);
     }).catch(e=>{window.bridgeError=e.message});return true;
   }};
   const gl=WebGLRenderingContext.prototype,uni=gl.uniform3fv,get=gl.getUniformLocation;
   const slots=new WeakMap();
   const tint=gl.uniform3f;
   window.dimPasses=0;
   gl.uniform3f=function(k,r,g,b){
     if(slots.get(k)==='uTint'&&r>0&&r<1&&g>0&&g<1&&b>0&&b<1)dimPasses++;
     return tint.call(this,k,r,g,b);
   };
   window.cam={};window.poses=0;window.gaits=0;
   gl.getUniformLocation=function(a,b){const u=get.call(this,a,b);if(u)slots.set(u,b);return u};
   gl.uniform3fv=function(k,a){cam[slots.get(k)]=Array.from(a);return uni.call(this,k,a)};
   const gait=gl.uniform4f;
   let stride;
   gl.uniform4f=function(k,...a){if(slots.get(k)==='gait'){poses++;stride=a[0];if(stride)gaits++}return gait.call(this,k,...a)};
   const scalar=gl.uniform1f;
   gl.uniform1f=function(k,n){
     if(n===1&&slots.get(k)==='base'&&window.walkSamples)
       walkSamples.push({stride,xyz:cam.origin,t:performance.now(),tick:document.timeline.currentTime});
     return scalar.call(this,k,n);
   };
 },play);
 const ready=async revision=>{
   await p.waitForFunction(n=>window.last?.revision===n&&document.querySelector('.rv-tools:not([hidden])')&&
     !document.querySelector('.rv-room[hidden],.rv-picker[open],.rv-stop:not([hidden])'),revision);
   assert.deepEqual(errors,[]);
 };
 const capture=async label=>{
   if(process.env.CAPTURE)await p.screenshot({path:path.join(dir,label+'-'+w+'.png')});
 };
 const camera=()=>p.evaluate(()=>[cam.target,cam.scale,cam.right,cam.up]);
 const portal=async choice=>{
   const i=v.frame.portals.findIndex(a=>a.choice===choice);
   const rev=v.revision;
   // Entry may have an explicit text choice but no witnessed wall marker.
   if(i<0)await p.locator('#session-action-'+v.actions.findIndex(a=>a.id===choice)).click();
   else await p.locator('.rv-actions button').nth(i).click();
   await ready(rev+2);
   assert.equal(await p.locator('dialog[aria-label="Confirm passage"]').count(),0);
 };
 try{
   await p.goto(pathToFileURL(file).href);
   await p.locator('#session-resume-0').click();await ready(v.revision);
   assert(await p.evaluate(()=>poses>0),'Missing hero draw');
   const start=await camera();const initial=v.frame.floor.key;
   await capture('entry');
   if(full){
     const go=action('den');assert(go);
     const before=await p.evaluate(()=>dimPasses);
     await portal(go.id);
     assert.equal(v.place.toLowerCase(),'hunting den');assert(v.frame.floor.cells.length);
     assert.equal(v.frame.floor.key,initial);assert.deepEqual(await camera(),start);
     if(!process.env.SNAPSHOT)await p.waitForFunction(count=>dimPasses>count,before);
     await boardVisible();await capture('arrival');
     function boardVisible(){return p.locator('.rv-board').scrollIntoViewIfNeeded()}
     const board=p.locator('.rv-board');
     // View the floor from above before aiming. A surface of a tall cabinet
     // is not a walk destination, even if the hidden tile center projects there.
     await p.locator('.rv-overview').click();
     const b=await board.boundingBox();
     await p.mouse.move(b.x+.5*b.width,b.y+.22*b.height);await p.mouse.down();
     await p.mouse.move(b.x+.41*b.width,b.y+.74*b.height);await p.mouse.up();
     assert.equal(v.place.toLowerCase(),'hunting den');
     const viewed=await camera();
     const aim=async()=>p.evaluate(()=>{
       const f=last.frame,d=document.querySelector('.rv-board'),b=d.getBoundingClientRect();
       const proj=k=>{
         const a=f.orbit.points[k].map((x,i)=>x+(f.floor.offset[i]||0)-cam.target[i]);
         const dot=u=>u.reduce((s,q,i)=>s+a[i]*q,0);
         return [b.x+b.width/2*(1+dot(cam.right)*cam.scale[0]),b.y+b.height/2*(1-dot(cam.up)*cam.scale[1])];
       };
       const controls=f.portals.flatMap(a=>[a.point,a.at]).filter(Number.isInteger).map(proj);
       return f.walk.routes.filter(a=>a.path.length>=2&&a.path.length<=5).map(r=>[...proj(r.path.at(-1)),r.path.length])
         .filter(([x,y])=>x>b.x+10&&x<b.right-10&&y>b.top+10&&y<b.bottom-10&&
          controls.every(([u,v])=>Math.hypot(u-x,v-y)>23)).sort((a,b)=>b[2]-a[2]);
     });
     await board.scrollIntoViewIfNeeded();
     const targets=await aim();assert(targets.length,'No on-screen floor destination');
     const rev=v.revision;
     let pos;
     for(const target of targets){
       await p.touchscreen.tap(target[0],target[1]);
       if(await p.locator('.rv-stop').isVisible()){pos=target;break}
       assert.equal(v.revision,rev);
       assert.deepEqual(await camera(),viewed,'Taps on separate obscured squares recentered the view');
     }
     assert(pos,'No unobstructed floor destination');
     await p.locator('.rv-stop').click();
     await ready(rev);assert.equal(rev,v.revision);
     await p.evaluate(()=>{
       // Exercise a partly scrolled page and a visibly asynchronous decode.
       // A replacement frame must fit even when it misses a paint deadline.
       const scroller=document.querySelector('.ar-page');
       scroller.scrollTop=82;
       const decode=HTMLImageElement.prototype.decode;
       HTMLImageElement.prototype.decode=async function(){
         await decode.call(this);
         if(window.walkSamples)await new Promise(resolve=>setTimeout(resolve,100));
       };
       window.walkSamples=[];window.walkLayout=[];window.firstReceipt=null;
       document.querySelector('.rv-board').addEventListener('pointerup',()=>{
         window.tapTime=performance.now();
       },{capture:true,once:true});
       function sample(){
         if(!window.walkSamples)return;
         const box=sel=>{
           const b=[...document.querySelectorAll(sel)].find(n=>n.getClientRects().length)?.getBoundingClientRect();
           return b&&[b.x,b.y,b.width,b.height];
         };
         walkLayout.push({board:box('#session-room canvas'),tray:box('.rv-tray'),
           tools:box('.rv-tools'),scroll:document.querySelector('.ar-page')?.scrollTop});
         requestAnimationFrame(sample);
       }
       sample();
     });
     const shifted=await aim();
     pos=shifted.find(row=>Math.abs(row[0]-pos[0])<.5&&row[2]===pos[2]);
     assert(pos,'Destination lost after scrolling');
     await p.touchscreen.tap(pos[0],pos[1]);
     await ready(rev+pos[2]);
     const {samples,layout,tap,receipt}=await p.evaluate(async()=>{
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
       const result={samples:walkSamples,layout:walkLayout,tap:window.tapTime,receipt:window.firstReceipt};
       delete window.walkSamples;return result;
     });
     const first=samples.findIndex(s=>s.stride),last=samples.findLastIndex(s=>s.stride);
     assert(first>=0&&last>first,'No walking poses for the floor tap');
     const moving=samples.slice(first,last+1);
     const onset=moving[0].t-tap;
     assert(onset>=0&&onset<100&&moving[0].t<receipt,'First movement waited for a commit');
     assert(moving.filter(s=>s.t<tap+300).length>=3,'No continuous movement during Stop window');
     const idle=moving.filter(s=>!s.stride).length;
     const gap=Math.round(Math.max(...moving.slice(1).map((s,i)=>s.t-moving[i].t)));
     // A nonzero floating point delta can still leave the actor visibly
     // stationary for a large part of the second preceding a delayed reply.
     let stillMs=0,previous=moving[0];
     for(const frame of moving){
       const distance=Math.hypot(...frame.xyz.map((x,i)=>x-previous.xyz[i]));
       if(distance<.02)stillMs=Math.max(stillMs,frame.t-previous.t);
       else previous=frame;
     }
     const drift=layout.find(row=>JSON.stringify(row)!==JSON.stringify(layout[0]));
     // Tiny positive displacements used to mask braking at every tile.
     // Compare actual ground speed on the animation clock. Manhattan
     // distance also measures a frame that straddles a right-angle turn.
     // Only the initial, cancellable preview precedes the measured pace.
     // Include the first waypoint and every subsequent one.
     const paced=moving.filter(s=>s.t>=receipt);
     assert(paced.length>2&&receipt>tap,'Missing measured route');
     const speeds=paced.slice(1).map((s,i)=>{
       const before=paced[i],dt=Math.min(90,s.tick-before.tick);
       return (Math.abs(s.xyz[0]-before.xyz[0])+Math.abs(s.xyz[1]-before.xyz[1]))/dt;
     });
     const ratio=Math.min(...speeds)/Math.max(...speeds);
     console.log('Walk',w,{steps:pos[2],frames:moving.length,idle,firstPoseMs:Math.round(onset),largestFrameGapMs:gap,
       speedRatio:ratio,longestNearStillMs:Math.round(stillMs),layoutFrames:layout.length,drift,receipts});
     assert(layout[0].scroll>0&&layout[0].board&&layout[0].tray&&layout[0].tools);
     assert.deepEqual(drift||layout[0],layout[0],'Walk layout shifted');
     assert(stillMs<350,'Visible pause within a stride');
     assert(ratio>.95,'Adventurer slowed between squares');
     assert.equal(receipts.length,pos[2]-1);
     assert.equal(idle,0,'Adventurer dropped to idle at a waypoint');
     assert(moving.every((s,i)=>!i||s.xyz.some((x,k)=>x!==moving[i-1].xyz[k])),
       'Adventurer repeated a position mid-walk');
     assert.deepEqual(await camera(),viewed);
     await capture('walked');
     // Only deliberate camera actions change the framing. Preserve those
     // adjustments through the return journey too.
     await p.locator('.rv-locate').click();
     await capture('close');
     const focused=await camera();
     const back=v.actions.find(a=>a.verb==='go'&&/main hall/i.test(a.label));
     const returning=await p.evaluate(()=>{window.dimPasses=0;return last.frame.floor.key});
     assert(back);await portal(back.id);
     assert.equal(v.place.toLowerCase(),'main hall');
     assert.equal(returning,v.frame.floor.key);
     if(!process.env.SNAPSHOT)await p.waitForFunction(()=>dimPasses>0);
     assert.deepEqual(await camera(),focused);
     await capture('returned');
   }
   const rev=v.revision;
   await p.locator('.rv-overview').click();await capture('floor');await p.locator('.rv-locate').click();
   assert.equal(v.revision,rev);assert.deepEqual(errors,[]);
   console.log('PASS',w,full?'walk, Stop, round trip, camera':'restore and camera controls',await p.evaluate(()=>({poses,gaits})));
 }catch(e){
   await capture('failed');
   console.error('Failed at',w,v.revision,errors,await p.evaluate(()=>[window.bridgeError,window.poses,!!window.last?.frame?.walk,
     !!window.last?.frame?.floor,document.querySelector('.rv-picker[open]')!==null]));
   throw e;
 }finally{await p.close()}
}
(async()=>{
 let browser;
 try{
   fs.writeFileSync(file,process.env.HOUSE41_HTML?fs.readFileSync(process.env.HOUSE41_HTML):
     process.env.SNAPSHOT?fs.readFileSync(path.join(root,'ANDND-Play.html')):require('../game/build.cjs').assemble());
   run({op:'new',draft});
   for(let i=0;i<4&&!action('den');i++)choose(v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
   assert(action('den'));assert(v.frame?.walk&&v.frame.floor);
   const legacy=JSON.parse(wire(db,id,{op:'resume',play,width,orbit:1})).view;
   assert(!legacy.frame?.floor&&!legacy.frame?.walk&&legacy.stamp===v.stamp);
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
   await check(browser,320,true);await check(browser,390,true);
   console.log('Largest wrapped reply',largest);
 }finally{
   await browser?.close();journal.close();db.close();
   if(process.env.CAPTURE){
     fs.rmSync(saves,{recursive:true,force:true});fs.rmSync(file,{force:true});
     console.log('Private test captures',path.basename(dir));
   }else fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e.stack?.slice(0,650));process.exitCode=1});
