// Use the shipped control host on a public tower. Change only the scoped
// minimap files in a temporary page. No real storage, network or app build.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const {start}=require('./minimap-fixture.cjs');
const signed=require('./pinned-android-html.cjs')('0.36');
const hash=x=>createHash('sha256').update(x).digest('hex');
const turn=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
function candidate(){
 let src=signed;
 for(const [file,begin,end] of [
   ['minimap.js','// Read-only orthographic model of the player','\n;\n'],
   ['minimap.css','/* The host owns its place in the HUD.','\n@font-face{font-family:Cinzel']]){
   const a=src.indexOf(begin),b=src.indexOf(end,a);
   assert(a>0&&a===src.lastIndexOf(begin)&&b>a);
   src=src.slice(0,a)+fs.readFileSync(path.join(__dirname,'../game',file),'utf8')+src.slice(b);
 }
 return src;
}
async function verify(b,dir,baseline){
 const html=baseline?signed:candidate(),file=path.join(dir,'public.html');
 fs.writeFileSync(file,html,{mode:0o600});
 const p=await b.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
 const errors=[];
 p.on('request',q=>{if(!/^(file|blob|data):/.test(q.url()))errors.push('network')});
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(8000);
 await p.goto(pathToFileURL(file).href);await start(p);
 const tap=s=>p.locator(s).tap();
 const state=()=>p.evaluate(()=>JSON.stringify(SquareUI.current.state));
 const show=async()=>{await tap('.cm-trigger');await turn(p);assert(await p.locator('.cm-sheet').isVisible())};
 const wait=async()=>{await p.waitForFunction(()=>!SquareUI.current.state.walk);await turn(p)};
 const closer=async(keyboard=false)=>{
   const prev=await state();
   await show();
   assert(await p.evaluate(()=>document.activeElement.matches('.cm-close:enabled')));
   if(keyboard)await p.keyboard.press('Enter');else await tap('.cm-close');
   assert(await p.evaluate(()=>!document.querySelector('.cm-sheet').open&&document.activeElement.matches('.cm-trigger')));
   assert.equal(await state(),prev);
 };
 await show();await tap('.cm-pin');await tap('[data-sq=stop]');await wait();
 assert.equal(JSON.parse(await state()).arrivals,0);
 if(baseline){
   await show();
   assert(await p.evaluate(()=>document.querySelector('.cm-close').disabled&&!document.activeElement.matches('.cm-close')));
   console.log('REPRODUCED 0.36 Close disabled and missing initial focus after Stop',hash(html));
 }else{
   await closer();
   await show();await tap('.cm-route');await wait();
   assert.equal(JSON.parse(await state()).arrivals,1);
   await closer(true);
   await p.setViewportSize({width:568,height:320});await turn(p);
   await show();await tap('.cm-pin[aria-label="Stairs down · Deck 1"]');await wait();
   assert.equal(JSON.parse(await state()).arrivals,2);
   await closer();await p.reload();await start(p);await closer(true);
   assert.equal(JSON.parse(await state()).arrivals,2);
   console.log('PASS Close receives focus and restores trigger after Stop, stairs, reverse and reload. Tap and Enter preserve all state.',hash(html));
 }
 assert.deepEqual(errors,[]);await p.close();
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-close-'));
 let b;
 try{
   b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   if(!process.argv.includes('--candidate'))await verify(b,dir,true);
   if(!process.argv.includes('--baseline'))await verify(b,dir,false);
 }finally{await b?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message,e.stack?.split('\n').filter(l=>l.includes('minimap-recovery37.cjs')).join('\n'));process.exitCode=1});
