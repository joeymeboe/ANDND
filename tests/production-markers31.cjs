// Public movement markers. For every guide, remove only that guide's ink
// from a reference draw. Dark underlays and all other geometry stay put.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),digest=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce',
     deviceScaleFactor:1,viewport:{width:390,height:844}});
   const err=[];
   p.on('pageerror',e=>err.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))err.push(r.url())});
   p.setDefaultTimeout(4800);
   await p.goto(pathToFileURL(file).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   console.log('Offline Chromium '+browser.version()+' · 390x844 DPR 1 · muted · reduced motion · HTML '+digest);
   const data=await p.evaluate(raw=>{
     const host=document.createElement('div'),root=document.getElementById('areaRoot');
     root.hidden=false;root.replaceChildren(host);
     host.style.cssText='position:fixed;inset:0;z-index:99';
     const load=loadWorld,split=Area.read(raw).encounter.map;
     const lin=x=>x<=10?x/3294.6:((x/255+.055)/1.055)**2.4;
     const light=(v,i,mono)=>.05+(mono?
       lin(Math.round(.2126*v[i]+.7152*v[i+1]+.0722*v[i+2])):
       .2126*lin(v[i])+.7152*lin(v[i+1])+.0722*lin(v[i+2]));
     const items={range:[161,255,232],path:[161,255,232],end:[255,209,115],target:[255,209,115],active:[255,209,115]};
     let which,result={};
     loadWorld=canvas=>{
       const world=load(canvas),draw=world.drawStage,gl=canvas.getContext('webgl');
       const read=()=>{
         const out=new Uint8Array(canvas.width*canvas.height*4);
         gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,out);
         if(gl.getError())throw Error('readPixels failed');
         return out;
       };
       world.drawStage=(cam,t,c)=>{
         if(!which)return draw(cam,t,c);
         const refs={};
         for(const name of Object.keys(items)){
           draw(cam,t,{...c,guide:f=>c.guide({...f,
             ring:(o,r,w,color,n)=>{
               const kind=r===.075?'range':r===.38||r===.14?'end':r===.528?'active':r===.51?'target':null;
               if(name!==kind||color[0]<.05)f.ring(o,r,w,color,n);
             },
             line:(a,b,w,color)=>{if(name!=='path'||w!==.04||color[0]!==.63)f.line(a,b,w,color)},
             disc:(o,r,...rest)=>{if(name!=='path'||r!==.085)f.disc(o,r,...rest)}
           })});
           refs[name]=read();
         }
         draw(cam,t,c);
         const on=read();
         result[which]={};
         for(const [name,ink] of Object.entries(items)){
           const ref=refs[name],samples=[];
           for(let i=0;i<on.length;i+=4){
             if(ink.some((k,n)=>Math.abs(k-on[i+n])>3)||ink.every((k,n)=>Math.abs(k-ref[i+n])<8))continue;
             samples.push([false,true].map(m=>{const a=light(on,i,m),b=light(ref,i,m);return Math.max(a,b)/Math.min(a,b)}));
           }
           if(!samples.length)continue;
           result[which][name]={n:samples.length,min:Math.min(...samples.map(s=>s[0])),mono:Math.min(...samples.map(s=>s[1])),
             low:samples.filter(v=>Math.min(...v)<3).length};
         }
       };
       return world;
     };
     const tap=s=>host.querySelector(s).click();
     const select=(q,r)=>host.querySelector('.sq-cell[data-q="'+q+'"][data-r="'+r+'"]').dispatchEvent(
       new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
     for(const id of ['beacon','split']){
       const map=id==='beacon'?SquareDemo:split;
       const state=id==='beacon'?Square.create(map,10804,'fighter',Characters.defaults('fighter')):Square.create(map,1,'wizard');
       SquareUI.mount(host,{map,state,save(){return true},close(){}});
       tap('[data-sq=engage]');
       if(id==='split')tap('[data-tac=end]');
       which=id;
       if(id==='split')select(2,3);
       else select(3,2);
       which=null;
       if(id==='beacon'){
         tap('[data-tac=confirm]');tap('[data-tac=strike]');
         which='attack';select(3,1);which=null;
       }
     }
     return result;
   },fs.readFileSync(path.resolve(__dirname,'../examples/Split-Level.andnd'),'utf8'));
   for(const [id,entries] of Object.entries(data))for(const [name,s] of Object.entries(entries))
     console.log(id+' '+name+' · core pixels '+s.n+' · minimum '+s.min.toFixed(2)+' · grayscale '+s.mono.toFixed(2)+' · below 3 in either '+s.low);
   a.deepEqual(err,[]);
   for(const id of ['beacon','split'])for(const name of ['range','active','end','path'])a(data[id][name]?.n>0,id+' '+name);
   a(data.attack.target.n>0);
   for(const entries of Object.values(data))for(const s of Object.values(entries))a.equal(s.low,0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
