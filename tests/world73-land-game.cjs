'use strict';
// Disposable profile only. Generate ordinary command histories from the menu
// save with the production reducer. Never write actor or map coordinates.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{install}=require('./room-journey.cjs');
const root=path.resolve(__dirname,'..'),dir=root+'/private/world73/land',results=root+'/evidence/production/world73/land';
const url='https://appassets.androidplatform.net/ANDND-Play.html',id='pool-road-preview';
const pack=require('../campaign/adventures/'+id+'/pack.json'),game=require('../game/pack-adventure66.js').create(pack);
const {hash}=require('../game/area.js');
function measure(){
 const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays,location=gl.getUniformLocation,uniform=gl.uniform1f;
 let tris=0,actors=0,start=0,worldTris=0,height=0,streetCuts=0,body=false,buffer;
 const bind=gl.bindBuffer,upload=gl.bufferData,sections=new WeakMap();
 gl.bindBuffer=function(target,b){
   if(target===this.ARRAY_BUFFER)buffer=b;
   return bind.call(this,target,b);
 };
 // Observe terrain-only vertex buffers. Hero matrices and HUD colors
 // cannot make a flat, empty room pass the depth check.
 gl.bufferData=function(target,data,usage){
   if(target===this.ARRAY_BUFFER&&buffer&&data instanceof Float32Array&&data.length%6===0){
     let lo=Infinity,hi=-Infinity;
     for(let i=2;i<data.length;i+=6){lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i])}
     sections.set(buffer,hi-lo);
   }
   return upload.call(this,target,data,usage);
 };
 const names=new WeakMap();
 gl.getUniformLocation=function(p,name){const k=location.call(this,p,name);if(k)names.set(k,name);return k};
 gl.uniform1f=function(k,v){if(names.get(k)==='uStreet'&&v===1)streetCuts++;if(names.get(k)==='base')body=v===0;return uniform.call(this,k,v)};
 gl.drawArrays=function(mode,index,n){
   if(!tris)start=performance.now();
   if(mode===this.TRIANGLES){
     tris+=n/3;
     if(sections.has(buffer)){
       worldTris+=n/3;
       height=Math.max(height,sections.get(buffer));
     }else if(body&&n>3000){actors++;body=false}
   }
   return draw.call(this,mode,index,n);
 };
 const ctx=CanvasRenderingContext2D.prototype,blit=ctx.drawImage;
 ctx.drawImage=function(image,...args){
   const v=blit.call(this,image,...args);
   if(this.canvas.matches('.rv-board')&&image instanceof HTMLCanvasElement&&tris){
     const pixels=this.getImageData(0,0,this.canvas.width,this.canvas.height).data;
     const colors=new Set();let blank=0;
     for(let i=0;i<pixels.length;i+=32){
       if(pixels[i]===19&&pixels[i+1]===33&&pixels[i+2]===43)blank++;
       colors.add(pixels[i]*65536+pixels[i+1]*256+pixels[i+2]);
     }
     window.landFrame={tris,actors,worldTris,height,streetCuts,colors:colors.size,blank:blank/Math.ceil(pixels.length/32),drawAndReadMs:Math.round(performance.now()-start)};
     tris=actors=worldTris=height=streetCuts=0;
   }
   return v;
 };
}
function accept(frame,indoor=false){
 assert(frame?.renderer==='orbit'&&frame.worldTris>(indoor?12:500)&&frame.height>(indoor?1:1.5)&&frame.actors>=2&&frame.colors>80&&frame.blank<(indoor?.98:.01),'Missing terrain, actors or GL detail');
}
async function main(){
 fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(results,{recursive:true});
 const html=require('../game/build.cjs').assemble();
 const report={client:hash(html),shots:{}};let history=[],gestures=[];
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 const cdp=await p.context().newCDPSession(p),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,370))});
 p.setDefaultTimeout(10000);
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);await p.addInitScript(measure);
 const tap=sel=>p.locator(sel).first().tap();
 const session=k=>tap('#session-'+k);
 const wait=async()=>{
   await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');
   await p.waitForFunction(()=>!!roomJourney.lens()&&!!window.landFrame);
   assert.equal(await p.locator('.oh-portrait').count(),2);
 };
 const rest=()=>p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res()))));
 async function photo(name){
   await rest();
   const shot=await p.evaluate(()=>({...landFrame,lens:roomJourney.lens(),size:[innerWidth,innerHeight],renderer:document.querySelector('#session-room').dataset.renderer}));
   await p.screenshot({path:dir+'/'+name+'.png'});
   console.log(name,JSON.stringify(shot));accept(shot);
   report.shots[name]={...shot,history,gestures:gestures.slice()};
 }
 async function pinch(scale){
   gestures.push({pinch:scale});
   const touch=(type,r)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:r?[-1,1].map((sign,i)=>({x:195+r*sign,y:423,id:i+1})):[]});
   await touch('touchStart',108);await touch('touchMove',108*scale);await touch('touchEnd');
   await rest();
 }
 async function turn(dx,dy){
   gestures.push({drag:[dx,dy]});
   await p.mouse.move(195,430);await p.mouse.down();await p.mouse.move(195+dx,430+dy,{steps:2});await p.mouse.up();await rest();
 }
 try{
   await p.goto(url);await session('catalog-'+id);await session('expedition-ready');await session('expedition-enter');await wait();
   const [key,raw]=await p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>k.startsWith(prefix)&&!k.endsWith('previous')),'andnd.adventure.1.'+id+'.run.');
   const {world,looks}=JSON.parse(raw);
   async function resume(...commands){
     history=commands;gestures=[];
     let s=game.restore(world);
     for(const cmd of commands){
       assert(game.view(s).actions.some(c=>c.id===cmd),'Unavailable '+cmd);
       s=game.act(s,cmd);
     }
     const record={world:game.save(s),looks};
     game.restore(record.world);
     const saved=JSON.stringify({...record,digest:hash(JSON.stringify(record))});
     await p.evaluate(([key,value])=>localStorage.setItem(key,value),[key,saved]);
     await p.reload();await session('catalog-'+id);await tap('[id^=session-expedition-resume-]');await wait();
     assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),saved);
   }
   const include=k=>!process.argv[2]||process.argv.slice(2).includes(k);
   if(include('start'))await photo('arrival');
   if(include('church')){
     await resume('arrival','walk:29:24');
     await turn(86,-190);await pinch(.68);await photo('church');
     await pinch(.51);await photo('churchyard');
     await turn(143,51);await pinch(1.42);await photo('cutaway');
     await resume('arrival','walk:29:24','enter','back-enter');
     await turn(86,-190);await pinch(.68);await photo('return');
     assert.deepEqual(report.shots.return.lens,report.shots.church.lens);
     assert(report.shots.cutaway.streetCuts>0);
     assert.equal(report.shots.church.streetCuts,0);
     await resume('arrival','walk:29:24','enter');
     const indoor=await p.evaluate(()=>landFrame);
     assert.equal(indoor.streetCuts,0);
     report.indoor={streetCuts:indoor.streetCuts,actors:indoor.actors};
     assert.equal(indoor.actors,2);
   }
   if(include('house')){
     await resume('arrival','walk:99:45');await turn(123,-183);await pinch(.72);await photo('street');
     await pinch(.46);await photo('village');
   }
   if(include('inn')){
     await resume('arrival','walk:60:41');await turn(-112,-178);await pinch(.62);await photo('inn');
     await pinch(.73);await photo('market');await pinch(.67);await photo('wide');
   }
   if(include('square')){
     await resume('arrival','walk:47:83');await turn(83,-140);await pinch(.54);await photo('square');
     await turn(-8,120);await pinch(.47);await photo('district');
   }
   const reference=Object.values(report.shots)[0];assert(reference);
   assert.throws(()=>accept(null));assert.throws(()=>accept({...reference,height:0}));
   assert.throws(()=>accept({...reference,actors:0}));assert.throws(()=>accept({...reference,renderer:'flat'}));
   assert.deepEqual(errors,[]);
   if(!process.argv[2])fs.writeFileSync(results+'/views.json',JSON.stringify(report,null,2)+'\n');
 }catch(e){
   console.error((await p.locator('body').innerText().catch(()=>'' )).slice(-370));
   await p.screenshot({path:dir+'/diagnostic.png'}).catch(()=>{});throw e;
 }finally{await browser.close()}
}
module.exports={measure,accept};
if(require.main===module)main().catch(e=>{console.error(e.stack.slice(0,840));process.exitCode=1});
