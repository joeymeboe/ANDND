'use strict';
// Offline public geometry and client modules. Real pointer input and RAF.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const F=require('./overnight-magic-map-fixtures.cjs'),wire=require('../game/magic-map-wire.js');
const read=n=>fs.readFileSync(path.join(__dirname,'../game',n),'utf8');
const transparent=process.argv.includes('--transparent');
function fixture(width){
 const v=F.view(),f=v.frame;
 f.width=width;
 f.portals.push({choice:'walk',label:'Approach',available:true,point:5,at:null,
   steps:[2,4,5].map(point=>({actor:0,point}))});
 const cue=(i,kind,phase,material,count=1)=>({kind,id:i.toString(16).padStart(16,'0'),
   from:'actor',to:'target',count,phase,material});
 const events=Array.from({length:12},(_,i)=>cue(i+1,'ray','hit','lightning',8));
 const active=Array.from({length:12},(_,i)=>cue(21+i,i%2?'vines':'field','hold',i%2?'nature':'water'));
 v.magic={v:1,stamp:v.stamp,events,active};
 const shapes=[[[6,7,8],[6,8,9]],[[9,8,11],[9,11,10]],[[11,12,13],[11,13,14]]];
 v.magicMap={...wire.identity(v),items:[...events.map(c=>({id:c.id,legs:[2,3,4,5,8,11,13,15].map(i=>[0,i])})),
   ...active.map((c,i)=>({id:c.id,faces:shapes[i%3]}))]};
 assert(wire.read(v));
 return v;
}
async function setup(v){
 const win=window,api=win.audit={sent:[],frames:[],peak:0,started:0,stops:0,loss:0,drift:0},pending=new Set();
 const request=requestAnimationFrame.bind(win),cancel=cancelAnimationFrame.bind(win);
 win.requestAnimationFrame=fn=>{
   if(!['advance','tick'].includes(fn.name))return request(fn);
   let id=request(t=>{pending.delete(id);fn(t)});pending.add(id);return id;
 };
 win.cancelAnimationFrame=id=>{pending.delete(id);cancel(id)};
 const canvasProto=CanvasRenderingContext2D.prototype,text=canvasProto.fillText;
 canvasProto.fillText=function(label,x,y,...args){
   if(String(label)==='1'&&this.canvas.classList.contains('rv-board'))api.marker=[x,y-4];
   return text.call(this,label,x,y,...args);
 };
 const proto=WebGLRenderingContext.prototype,draw=proto.drawArrays;
 let context,fans=0,instance;
 proto.drawArrays=function(mode,...args){
   if(!context){
     context=this;
     this.canvas.addEventListener('webglcontextlost',()=>api.loss++);
   }
   if(mode===this.TRIANGLE_FAN)api.peak=Math.max(api.peak,++fans);else fans=0;
   return draw.call(this,mode,...args);
 };
 const image=document.createElement('canvas');image.width=v.frame.width;image.height=v.frame.height;
 for(const q of v.frame.views)q.image=image.toDataURL();
 const room=RoomView.mount(document.querySelector('#session-room'),v.frame,id=>api.sent.push(id),{view:v});
 if(!await room.ready||!context)throw Error('no room or GL');
 const slot=document.querySelector('#slot'),button=document.querySelector('.rv-action'),stop=room.stop;
 const ids=['.rv-board','.rv-tray','.rv-action','#next'];
 const measure=()=>ids.flatMap(k=>{
   const b=document.querySelector(k).getBoundingClientRect();
   return [b.x,b.y,b.width,b.height];
 });
 const before=measure();
 api.record=()=>{api.drift=Math.max(api.drift,...measure().map((n,i)=>Math.abs(n-before[i])))};
 const center=q=>{const b=q.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]};
 api.go=center(button);api.board=center(room.board);
 api.pin=()=>{
   const c=room.board,r=c.getBoundingClientRect();
   return [r.x+api.marker[0]*r.width/c.width,r.y+api.marker[1]*r.height/c.height];
 };
 button.addEventListener('click',()=>api.started++);
 stop.addEventListener('pointerdown',()=>{api.stops++;api.record()});
 api.status=()=>({stops:api.stops,started:api.started,sent:api.sent.length,busy:room.sample().busy,
   peak:api.peak,drift:api.drift,pending:pending.size,loss:api.loss});
 api.start=(busy,sampleFrames=true)=>{
   api.stops=api.started=api.drift=api.peak=0;
   if(busy){
     slot.innerHTML=MagicPlayer.html(v);
     instance=MagicPlayer.mount(slot,v,{room,fresh:true});
   }
   if(!sampleFrames)return;
   api.frames=[];
   api.done=new Promise(resolve=>{
     let last;
     function sample(t){
       if(last!==undefined)api.frames.push(t-last);
       last=t;api.record();
       if(api.frames.length<60)request(sample);else resolve(api.frames);
     }
     request(sample);
   });
 };
 api.stopPoint=()=>{api.record();return room.sample().busy?center(stop):null};
 api.nonblack=()=>{
   const c=room.board,rgba=c.getContext('2d').getImageData(40,40,c.width-80,c.height-80).data;
   let n=0;
   for(let i=0;i<rgba.length;i+=4)if(rgba[i]||rgba[i+1]||rgba[i+2])n++;
   return n;
 };
 api.lose=()=>{
   context.getExtension('WEBGL_lose_context').loseContext();
 };
 api.fallback=()=>{
   api.record();
   const canvas=slot.querySelector('canvas')||document.querySelector('.magic-strip canvas');
   return {...api.status(),contextLost:context.isContextLost(),compact:canvas.getBoundingClientRect().height>0,
     toolsHidden:document.querySelector('.rv-tools').hidden};
 };
 api.background=()=>{
   const hide=hidden=>{
     Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
     document.dispatchEvent(new Event('visibilitychange'));
     return pending.size;
   };
   return {hidden:hide(true),resumed:hide(false)};
 };
 api.close=()=>{
   instance?.dispose();room.dispose();return pending.size;
 };
}
async function run(browser,width,height){
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height},deviceScaleFactor:1});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 const styles=['campaign','creator','minimap','magic'].map(k=>read(k+'.css')).join('\n');
 await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+
   '</style><main id="areaRoot"><div class="ar-page"><div class="ar-inner"><div id="session-room"></div>'+
   '<div id="slot"></div><button id="next" class="ar-wide">Journal</button></div></div></main>');
 const scripts=['area','room-travel','room-hero','room-orbit','minimap','magic-materials','magic-directed','magic-area',
   'magic-burst','magic-draw','magic-map-wire','magic-map-render','magic-player'];
 await p.addScriptTag({content:[require('../game/hero-pack.cjs').script(),...scripts.map(k=>read(k+'.js'))].join('\n;\n')});
 await p.evaluate(setup,fixture(width));
 if(transparent){
   await p.evaluate(()=>audit.start(true,false));
   await p.waitForFunction(()=>audit.peak===32);
   const before=await p.evaluate(()=>audit.nonblack());
   await p.evaluate(()=>audit.lose());
   await p.waitForFunction(()=>audit.loss&&document.querySelector('.rv-tools').hidden,null,{timeout:2200});
   const result=await p.evaluate(()=>({...audit.fallback(),after:audit.nonblack()}));
   assert(before>100&&result.after===0&&result.contextLost&&result.compact&&!result.drift);
   if(process.argv.includes('--evidence'))await p.screenshot({path:path.join(__dirname,'../evidence/production/spells/overnight/map-controls','fallback-'+width+'.png')});
   result.disposed=await p.evaluate(()=>audit.close());assert.equal(result.disposed,0);
   await p.close();assert.deepEqual(errs,[]);
   return {width,height,before,...result};
 }
 const {go,board}=await p.evaluate(()=>({go:audit.go,board:audit.board}));
 const session=await p.context().newCDPSession(p);
 async function gesture(n){
   for(const [type,d] of [['touchStart',0],['touchMove',22],['touchMove',37],['touchEnd',0]]){
     const touchPoints=type==='touchEnd'?[]:Array.from({length:n},(_,i)=>({x:board[0]+(i?-1:1)*(28+d),y:board[1]+d/4,id:i+1}));
     await session.send('Input.dispatchTouchEvent',{type,touchPoints});
   }
 }
 const result={width,height};
 for(const busy of [false,true]){
   await p.evaluate(b=>audit.start(b),busy);
   const stops=[];
   for(let j=0;j<5;j++){
     await p.touchscreen.tap(...go);
     const at=await p.evaluate(()=>audit.stopPoint());
     assert(at,'walk failed');
     await p.touchscreen.tap(...at);
     const step=await p.evaluate(()=>audit.status());
     assert(!step.busy&&!step.sent,'Stop missed '+JSON.stringify({width,busy,j,go,at,step}));
     stops.push(at);
   }
   await gesture(1);await gesture(2);
   const samples=await p.evaluate(()=>audit.done),status=await p.evaluate(()=>audit.status());
   const sorted=samples.slice().sort((a,b)=>a-b),p95=sorted[Math.ceil(.95*sorted.length)-1];
   result[busy?'busy':'idle']={...status,stopPositions:stops,p95:+p95.toFixed(2),samples:samples.map(x=>+x.toFixed(2))};
 }
 const marker=await p.evaluate(()=>audit.pin());
 await p.touchscreen.tap(...marker);
 const stop=await p.evaluate(()=>audit.stopPoint());
 assert(stop,'direct pin did not open a path');
 await p.evaluate(()=>audit.lose());
 await p.waitForFunction(()=>audit.loss&&document.querySelector('.rv-tools').hidden,null,{timeout:2200});
 result.fallback=await p.evaluate(()=>audit.fallback());
 await p.touchscreen.tap(...stop);
 result.interrupted=await p.evaluate(()=>audit.status());
 result.background=await p.evaluate(()=>audit.background());
 if(process.argv.includes('--evidence')){
   const dir=path.join(__dirname,'../evidence/production/spells/overnight/map-controls');
   fs.mkdirSync(dir,{recursive:true});
   await p.screenshot({path:path.join(dir,'fallback-'+width+'.png')});
 }
 result.disposed=await p.evaluate(()=>audit.close());
 await p.close();assert.deepEqual(errs,[]);
 return result;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const rows=[];
   for(const width of [320,390]){
     const r=await run(browser,width,width===320?568:844);
     rows.push(r);console.log(transparent?r:[width,r.idle.p95,r.busy.p95,r.busy.stops,r.busy.peak,r.fallback]);
   }
   const proof={browser:browser.version(),rows};
   if(process.argv.includes('--evidence')){
     const dir=path.join(__dirname,'../evidence/production/spells/overnight/map-controls');
     fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,transparent?'transparent.json':'proof.json'),JSON.stringify(proof,null,2)+'\n');
   }
   if(transparent)return;
   for(const {idle,busy,fallback,interrupted,background,disposed} of rows){
     for(const r of [idle,busy]){
       assert.equal(r.started,5);assert.equal(r.stops,5);assert.equal(r.sent,0);assert(!r.busy);assert.equal(r.drift,0);
       assert(r.stopPositions.every(p=>String(p)===String(idle.stopPositions[0])));
     }
     assert.equal(busy.peak,32);assert(busy.p95<=33.4);assert(busy.pending);
     assert(fallback.contextLost&&fallback.compact&&fallback.toolsHidden&&!fallback.drift);
     assert(fallback.busy&&fallback.pending&&fallback.loss===1);
     assert(!interrupted.busy&&interrupted.stops===6&&!interrupted.sent&&!interrupted.drift);
     assert(!background.hidden&&!background.resumed);
     assert.equal(disposed,0);
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
