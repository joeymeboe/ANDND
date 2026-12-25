// Check whether the larger JS sample during the long fixture is retained.
// Generate the portable input once. No player profile, disk vault or provider.
'use strict';
const a=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const pinned=require('./pinned-android-html.cjs');
const reference=require('../evidence/production/31/trace39.json');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
async function run(browser,version,input){
 const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,offline:true});
 const errors=[];
 p.on('pageerror',()=>errors.push('script'));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
 const body=pinned(version);
 await p.route(url,r=>r.fulfill({body,contentType:'text/html'}));await p.goto(url);
 const collect=()=>p.evaluate(()=>{gc();return performance.memory.usedJSHeapSize});
 if(!input)input=await p.evaluate(async()=>{
   const area=Area.read(FerryData),A=AreaPlay;
   let play=A.create(area,{seed:1832,play:'a3'.repeat(12),rng:2});
   for(let i=0;i<5999;i++)play=A.step(area,play,A.request(area,play,i===5998?{verb:'consult',text:'I climb'}:{verb:'switch'}));
   return AreaStore.backup({play,area,board:null,draft:''});
 });
 a.equal(Buffer.byteLength(input),reference.fileBytes);
 await p.evaluate(raw=>{window.file39=raw;window.origin39=Area.read(FerryData)},input);
 await collect();
 const result=await p.evaluate(async()=>{
   const slot=await AreaStore.restore(file39,undefined,[origin39]);
   const play=slot.play,copy=AreaPlay.reconstruct?.(origin39,play,null);
   window.refs39=[slot,play,play.history,play.history[0],play.history.at(-1)];
   if(copy)refs39.push(copy,copy.history,copy.history[0],copy.history.at(-1));
   window.refs39=refs39.map(item=>new WeakRef(item));
   window.loaded39=slot;
   return [play.revision,Area.hash(Area.canonical(play)),!copy||Area.canonical(play)===Area.canonical(copy)];
 });
 a.deepEqual(result,[5999,reference.checkpoints.find(c=>c.label==='restore').sha,true]);
 const live=await collect();
 const kept=()=>p.evaluate(()=>refs39.filter(ref=>ref.deref()).length);
 a.equal(await kept(),5);
 await p.evaluate(()=>{delete window.loaded39});
 const closed=await collect();
 a.equal(await kept(),0);
 a.deepEqual(errors,[]);
 console.log('PASS',version,'same 5,999 rows. Tracked live objects 5, after closing 0. JS heap bytes with and without slot after forced collection',live,closed);
 await p.close();return input;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking',
   '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--js-flags=--expose-gc']});
 try{
   console.log('Offline Chromium',browser.version());
   const raw=await run(browser,'0.38');
   await run(browser,'0.39',raw);
   console.log('HOLD object lifetime only. This does not measure peak, device memory or collection timing during ordinary play.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message,e.stack.split('\n').filter(x=>x.includes('production-restore39')).slice(0,3));process.exitCode=1});
