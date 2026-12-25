// Synthetic Playwright profile. No live connection or real save access.
// Optional BASELINE_HTML supplies an earlier local release as an idle reference.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto');
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const launch=file=>pathToFileURL(path.resolve(file)).href;
async function instrument(p){
 await p.addInitScript(()=>{
   const stats=window.testCounters={draws:0,voices:0,clips:[],loops:0};
   const clear=WebGLRenderingContext.prototype.clear;
   WebGLRenderingContext.prototype.clear=function(...a){
     if(this.canvas.closest('.sq-board'))stats.draws++;
     return clear.apply(this,a);
   };
   const source=AudioContext.prototype.createBufferSource;
   AudioContext.prototype.createBufferSource=function(){
     const voice=source.call(this),start=voice.start,stop=voice.stop;
     voice.start=function(...a){
       const data=voice.buffer.getChannelData(0);
       let peak=0;for(const value of data)peak=Math.max(peak,Math.abs(value));
       stats.clips.push({loop:voice.loop,peak,seam:Math.abs(data[0]-data.at(-1))});
       stats.voices++;if(voice.loop)stats.loops++;
       let done=false;
       const retire=()=>{if(!done){done=true;stats.voices--;if(voice.loop)stats.loops--}};
       voice.addEventListener('ended',retire);
       voice.stop=function(...s){if(!s[0])retire();return stop.apply(this,s)};
       return start.apply(this,a);
     };
     return voice;
   };
 });
}
async function run(browser,file,base){
 const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
 p.setDefaultTimeout(14000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network request')});
 await instrument(p);
 const tap=id=>p.locator('#'+id).tap();
 const state=()=>p.evaluate(()=>window.testCounters);
 const focus=id=>p.waitForFunction(id=>document.activeElement.id===id,id);
 const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const bounds=async()=>{
   const clipped=await p.evaluate(()=>[...document.querySelectorAll('#areaRoot .ar-page button')].filter(button=>{
     const b=button.getBoundingClientRect();
     return b.left<0||b.right>innerWidth+.5||b.height<44||button.scrollWidth>button.clientWidth+1;
   }).map(b=>b.id));
   assert.deepEqual(clipped,[]);
 };
 const startup=performance.now();
 await p.goto(launch(file));await p.waitForSelector('#beginQuest');
 const launchMs=Math.round(performance.now()-startup);
 await tap('beginQuest');await tap('pause');await tap('adventures');
 const start=performance.now();
 await tap('beacon');
 await p.waitForSelector('.sq-board canvas');await frame();
 const ready=Math.round(performance.now()-start);
 await p.waitForTimeout(1100);
 const before=await state();
 await p.waitForTimeout(1000);
 const after=await state(),delta=after.draws-before.draws;
 assert(before.draws>0);
 console.log(base?'REFERENCE':'CANDIDATE',sha(file),'launch',launchMs,'ms, entry through second frame',ready,'ms, settled WebGL clears per measured second',delta);
 if(base){await p.close();return}
 assert.equal(delta,0);
 if(!base){
   await p.locator('[data-sq="exit"]').first().tap();
   await tap('areaMenu');await tap('areaHome');
   await bounds();await tap('areaLibraryMenu');await tap('areaLarge');await focus('areaLarge');
   assert.equal(await p.locator('#areaLarge').getAttribute('aria-pressed'),'true');
   await tap('areaStill');await focus('areaStill');await bounds();
   assert.equal((await state()).voices,0);
   await tap('areaSound');await focus('areaSound');
   await p.waitForFunction(()=>testCounters.loops===1);
   await tap('areaSound');await p.waitForFunction(()=>testCounters.loops===0);
   await tap('areaSound');await p.waitForFunction(()=>testCounters.loops===1);
   await tap('areaBack');await focus('areaLibraryMenu');await bounds();
   await tap('ferry');await tap('areaJournal');await tap('areaBack');await focus('areaJournal');
   await tap('areaAsk');await p.locator('#areaText').fill('Synthetic draft');
   await p.setViewportSize({width:568,height:320});
   await bounds();await tap('areaBack');await focus('areaAsk');
   await tap('areaMenu');const download=p.waitForEvent('download');await tap('areaBackup');
   assert.equal((await download).suggestedFilename(),'ANDND-play.json');assert.equal(await p.locator('#areaPass').count(),0);await focus('areaBackup');
   await tap('areaOptions');await tap('areaStill');await tap('areaBack');await focus('areaOptions');
   await tap('areaHome');await p.setViewportSize({width:320,height:568});
   console.log('PASS 320×568 and 568×320 text, bounds, draft and nested Back focus. Default silent, explicit sound activation.');
 }
 await tap('beacon');
 await p.waitForSelector('.sq-board canvas');await frame();
 const sample=await p.evaluate(async()=>{
   const frames=[],first=performance.now();
   let prev=first;
   const target=document.querySelector('.sq-board [data-q="0"][data-r="0"]');
   target.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   if(!SquareUI.current.state.walk)throw Error('No active path');
   do{
     const now=await new Promise(resolve=>requestAnimationFrame(resolve));
     frames.push(now-prev);prev=now;
   }while(SquareUI.current.state.walk&&prev-first<5000);
   const before=SquareUI.current.state;
   const firstFrame=frames[0];
   frames.sort((a,b)=>a-b);
   return {firstFrame:Math.round(firstFrame),p95:Math.round(frames[Math.ceil(frames.length*.95)-1]),
      frames:frames.length,heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576),
      landed:before.positions[before.selected].q===0&&before.positions[before.selected].r===0};
 });
 assert(sample.landed);
 console.log('PASS routed walk to 0,0. Headless browser sample only. First displayed frame and p95 interval in ms',JSON.stringify(sample));
 const board=p.locator('.sq-board svg.t-board');
 assert.match(await board.ariaSnapshot(),/Reachable/);
 const opening=p.locator('.b3-opening').first();
 assert((await opening.getAttribute('aria-label')).length>0);
 await opening.focus();await p.keyboard.press('Enter');
 await p.waitForFunction(()=>AreaUI.vault.current.board.floor==='room');
 await p.locator('.b3-opening').first().focus();await p.keyboard.press('Space');
 await p.waitForFunction(()=>AreaUI.vault.current.board.floor==='yard');
 await p.locator('[data-sq="engage"]').tap();
 await p.waitForFunction(()=>!!AreaUI.vault.current.board.battle);
 await p.waitForTimeout(850);
 const playing=await state();
 assert.equal(playing.loops,1);
 assert(playing.clips.filter(c=>c.loop).length===3);
 for(const c of playing.clips){
   assert(c.peak>0&&c.peak<.25);
   if(c.loop)assert(c.seam<.02);
 }
 await p.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
 });
 assert.equal((await state()).voices,0);
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForFunction(()=>testCounters.loops===1);
 await p.reload();
 await p.waitForFunction(()=>!!AreaUI.vault.current.board?.battle);
 assert.deepEqual(await p.evaluate(()=>[AreaUI.vault.data.large,AreaUI.vault.data.still,AreaUI.vault.data.muted]),[true,false,false]);
 assert.deepEqual(errors,[]);
 console.log('PASS keyboard door and return via distinct keys, battle, one loop after crossfade, hidden voices stopped, restored battle and settings.');
 console.log('PASS PCM loop peaks and seams',JSON.stringify(playing.clips.filter(c=>c.loop)));
 await p.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   if(process.env.BASELINE_HTML)await run(browser,process.env.BASELINE_HTML,true);
   await run(browser,process.env.SQUARE_HTML||'ANDND-Play.html',false);
 }finally{await browser.close()}
})().catch(err=>{console.error(err.stack);process.exitCode=1});
