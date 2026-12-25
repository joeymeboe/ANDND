// Attribute the first visible board interval to input work, WebGL, compact
// chart drawing, or later frame callbacks. Public disposable profiles only.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');
const {PNG}=require('pngjs'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const html=require('./pinned-android-html.cjs')('0.38');
const ref=require('../evidence/production/29/trace38.json');
async function check(browser,url,mode){
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 page.on('request',r=>{if(!/^(blob|data):/.test(r.url())&&r.url()!==url)errors.push('request')});
 await page.addInitScript(()=>{
   const rnd=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):rnd(a);
 });
 try{
   await page.goto(url);await page.waitForSelector('#beginQuest');
   for(const id of ['#beginQuest','#pause','#adventures'])await page.locator(id).tap();
   await page.evaluate(mode=>{
     const out=window.metrics={};
     const now=()=>performance.now();
     let start;
     const mark=key=>out[key]=Math.round(10*(now()-start))/10;
     function wrap(obj,k,tag){
       const f=obj[k];
       obj[k]=function(...args){
         if(!start||Object.hasOwn(out,tag))return f.apply(this,args);
         mark(tag+'Start');
         try{return f.apply(this,args)}
         finally{mark(tag)}
       };
     }
     const ctx=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(kind,opt){
       if(kind==='2d'&&this.classList.contains('cm-preview')&&mode==='software')
         return ctx.call(this,kind,{...opt,willReadFrequently:true});
       return ctx.apply(this,arguments);
     };
     // ContextMap itself is immutable. Instrument the first canvas draw.
     wrap(CanvasRenderingContext2D.prototype,'scale','chart');
     wrap(WebGLRenderingContext.prototype,'drawArrays','firstDraw');
     wrap(WebGLRenderingContext.prototype,'getProgramParameter','program');
     wrap(window,'loadWorld','world');
     wrap(SquareUI,'mount','square');
     wrap(Board3D,'mount','board');
     window.addEventListener('click',()=>{
       start=now();window.markReady=()=>mark("ready");
       let n=0;
       function frame(){mark('frame'+(++n));if(n<5)requestAnimationFrame(frame)}
       requestAnimationFrame(frame);
     },{once:true,capture:true});
     document.addEventListener('click',()=>mark('bubbled'),{once:true});
   },mode);
   await page.locator('#beacon').tap();
   await page.waitForSelector('.sq-board canvas');
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   await page.evaluate(()=>markReady());
   await page.waitForFunction(()=>metrics.frame5);
   const t=await page.evaluate(()=>{
     const v=AreaUI.vault.current.board,c=document.querySelector('.cm-preview');
     return {state:Area.hash(Area.canonical(v)),visual:Area.hash(c.toDataURL()),width:c.width,height:c.height,...metrics};
   });
   a.equal(t.state,ref.checkpoints[0].sha);
   a.deepEqual(errors,[]);console.log(mode,JSON.stringify(t));
   const src=await page.evaluate(()=>document.querySelector('.cm-preview').toDataURL().split(',')[1]);
   return {...t,bytes:PNG.sync.read(Buffer.from(src,'base64')).data};
 }finally{await page.close()}
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'world-board-'));
 let browser;
 try{
   const file=path.join(dir,'fixture.html'),url=pathToFileURL(file).href;
   fs.writeFileSync(file,html,{mode:0o600});
   const cold=async mode=>{
     browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
     try{return await check(browser,url,mode)}finally{await browser.close();browser=null}
   };
   const other=await cold('software'),direct=await cold('default');
   a.deepEqual([direct.width,direct.height],[other.width,other.height]);
   const diff=direct.bytes.map((v,i)=>Math.abs(v-other.bytes[i]));
   console.log('Changed channels',diff.filter(n=>n).length,'of',diff.length,'peak',Math.max(...diff),'average',diff.reduce((n,v)=>n+v,0)/diff.length);
   console.log('First board checkpoint and chart dimensions matched. Same preview pixel digest',direct.visual===other.visual);
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).slice(0,600));process.exitCode=1});
