// Muted and desaturated public battles. Save actual Chromium output, then
// hide one foreground at a time in a reference capture with unchanged layout.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright'),{PNG}=require('pngjs');
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),dir=process.argv[3];
const sha=b=>createHash('sha256').update(b).digest('hex'),digest=sha(fs.readFileSync(file));
const save=(name,data)=>{if(dir)fs.writeFileSync(path.join(dir,name),data)};
const gray=rgb=>{
 const [r,g,b]=rgb.match(/[\d.]+/g).slice(0,3).map(Number);
 return Math.round(r*.2126+g*.7152+b*.0722);
};
const light=c=>.05+(c<=10?c/3294.6:((c/255+.055)/1.055)**2.4);
const ratio=(a,b)=>light(Math.max(a,b))/light(Math.min(a,b));
function measure(im,off,r,ink,solid){
 let min=Infinity,n=0;
 for(let y=Math.max(0,Math.floor(r.y));y<Math.min(im.height,r.y+r.height);y++){
   for(let x=Math.max(0,Math.floor(r.x));x<Math.min(im.width,r.x+r.width);x++){
     const i=4*(x+im.width*y),on=im.data[i],bg=off.data[i];
     if(Math.abs(on-bg)<12||solid&&Math.abs(on-ink)>3)continue;
     min=Math.min(min,ratio(ink,bg));n++;
   }
 }
 a(n>0,'Missing coverage '+JSON.stringify(r));
 return {min,n};
}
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
   console.log('Offline 390x844 DPR 1 Chromium '+browser.version()+' · muted · grayscale(1) · reduced motion · HTML '+digest);
   await p.evaluate(raw=>{
     const host=document.createElement('div'),root=document.getElementById('areaRoot');
     root.hidden=false;root.replaceChildren(host);
     host.style.cssText='position:fixed;inset:0;z-index:99';
     document.documentElement.style.filter='grayscale(1)';
     const map=Area.read(raw).encounter.map;
     SquareUI.mount(host,{map,state:Square.create(map,1,'wizard'),save(){return true},close(){}});
   },fs.readFileSync(path.resolve(__dirname,'../examples/Split-Level.andnd'),'utf8'));
   const loc=s=>p.locator('.sq-root '+s);
   const tac=id=>loc('[data-tac="'+id+'"]'),ax={};
   const enter=async node=>{await node.focus();await p.keyboard.press('Enter')};
   const frame=async()=>p.screenshot({animations:'disabled'});
   async function ref(css){
     const sheet=await p.addStyleTag({content:css});
     try{return PNG.sync.read(await frame())}finally{await sheet.evaluate(e=>e.remove())}
   }
   async function inspect(scene){
     ax[scene]=await loc('.t-layout').ariaSnapshot();
     const data=await frame(),im=PNG.sync.read(data);
     for(let i=0;i<im.data.length;i+=4){
       const [r,g,b]=im.data.subarray(i,i+3);
       a(Math.max(r,g,b)-Math.min(r,g,b)<=1,'Color channel mismatch');
     }
     save(scene+'31.png',data);
     const board=await loc('.t-board text').evaluateAll(nodes=>nodes.map(el=>({
       label:el.textContent,ink:getComputedStyle(el).fill,box:el.getBoundingClientRect().toJSON()
     })));
     const off=await ref('.t-board text{fill:transparent!important}');
     const measures=board.map(n=>({...measure(im,off,n.box,gray(n.ink),false),label:n.label}));
     a(measures.some(e=>e.label==='Sentinel'));a(measures.some(e=>e.label.includes('↑')));
     const low=measures.sort((a,b)=>a.min-b.min)[0];
     console.log(scene+' · '+board.length+' projected labels, lowest '+low.label+' '+low.min.toFixed(2));
     a(low.min>=4.5);
     const active=await loc('.t-track [aria-current=true]').evaluate(e=>({
       name:e.innerText,ink:getComputedStyle(e,'::after').borderTopColor,box:e.getBoundingClientRect().toJSON()
     }));
     const b=active.box,current=measure(im,await ref('#tactics .t-track button[aria-current=true]::after{border-top-color:transparent!important}'),
       {x:b.x,y:b.bottom-3,width:b.width,height:13},gray(active.ink),true);
     const silence=await loc('.b3-silence').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
     a.equal(silence.length,2);
     const quiet=await ref('.t-board .b3-silence path{opacity:0!important}');
     const symbols=silence.map(box=>measure(im,quiet,box,gray('rgb(246,241,255)'),true));
     const icons=Math.min(...symbols.map(o=>o.min));
     console.log(scene+' · '+active.name.split('\n')[0]+' current turn arrow '+current.min.toFixed(2)+' · silence glyphs '+icons.toFixed(2));
     a(Math.min(current.min,icons)>=3);
     const labels=await loc('.t-footer').innerText();
     console.log(scene+' · '+labels.replaceAll('\n',' · '));
   }
   await enter(loc('[data-sq=engage]'));await enter(tac('end'));
   const square=loc('.sq-cell[data-q="2"][data-r="3"]');
   a.match(await square.getAttribute('aria-label'),/Reachable.*ft to move/);
   await enter(square);
   await inspect('danger');a.match(ax.danger,/10 ft.*1d6.*prone/i);
   await enter(tac('confirm'));await inspect('reaction');
   a.equal(((await loc('.t-live').innerText()).match(/slot/ig)||[]).length,1);
   await enter(tac('decline'));await inspect('condition');
   for(const label of [/Active/,/Reachable/,/ft to move/,/Prone/i,/Your turn/])a.match(ax.condition,label);
   save('silent31.json',JSON.stringify({digest,ax},null,2)+'\n');
   a.deepEqual(err,[]);a.equal(sha(fs.readFileSync(file)),digest);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
