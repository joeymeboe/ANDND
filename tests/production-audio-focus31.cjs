// Desktop event harness. Sound sources and gain nodes run in Chromium.
// The output device is muted. All clicks are sent into a disposable page.
'use strict';
const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs');
const file=require('node:path').resolve(process.argv[2]||'ANDND-Play.html');
const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
   const errors=[];p.setDefaultTimeout(7000);
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('request')});
   await p.addInitScript(()=>{
     const playing=new Set(),events=[];
     const create=AudioContext.prototype.createBufferSource;
     AudioContext.prototype.createBufferSource=function(){
       const node=create.call(this),start=node.start,disconnect=node.disconnect;
       node.addEventListener('ended',()=>playing.delete(node));
       node.start=function(...args){const v=start.apply(node,args);playing.add(node);events.push(node.loop?'score':'cue');return v};
       node.disconnect=function(...args){playing.delete(node);return disconnect.apply(node,args)};
       return node;
     };
     window.readVoices=()=>({events,loops:[...playing].filter(n=>n.loop).length,voices:playing.size});
   });
   const voices=()=>p.evaluate(()=>readVoices()),tap=id=>p.locator('#'+id).tap();
   const event=id=>p.evaluate(id=>window.dispatchEvent(new Event(id)),id);
   await p.goto(require('node:url').pathToFileURL(file).href);
   await tap('beginQuest');await tap('pause');await tap('adventures');await tap('areaLibraryMenu');
   a.equal((await voices()).voices,0);
   await tap('areaSound');
   a.equal((await voices()).loops,1);
   const played=(await voices()).events.length;
   await event('blur');
   const hidden=await voices();
   console.log('HTML',hash,'· active on window blur',hidden.voices,'of which music',hidden.loops);
   if(process.argv.includes('--baseline'))return;
   a.equal(hidden.voices,0);
   await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   a.equal((await voices()).voices,0);
   await event('focus');await event('focus');
   const resumed=await voices();
   a.equal(resumed.events.length,played+1);a.equal(resumed.loops,1);a.equal(resumed.voices,1);
   await tap('areaSound');a.equal((await voices()).voices,0);
   await event('blur');await event('focus');a.equal((await voices()).voices,0);
   await tap('areaSound');a.equal((await voices()).loops,1);
   await tap('areaBack');await tap('beacon');
   await p.locator('[data-sq="exit"]').first().tap();
   await tap('areaMenu');await tap('areaHome');
   await p.reload();await p.waitForSelector('#areaLibraryMenu');
   await event('blur');await event('focus');
   await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   a.equal((await voices()).events.length,0);
   await tap('areaLibraryMenu');a.equal((await voices()).loops,1);
   await tap('areaBack');await tap('beacon');
   const used=await voices();
   a.equal(used.loops,1);
   for(const floor of ['room','yard']){
     await p.locator('.b3-opening').first().focus();
     await p.keyboard.press(floor==='room'?'Enter':'Space');
     await p.waitForFunction(expected=>AreaUI.vault.current.board.floor===expected,floor);
   }
   const world=await voices();
   a.equal(world.loops,1);a.equal(world.events.filter(v=>v==='score').length,1);
   a(world.events.filter(v=>v==='cue').length>=3);
   await p.locator('[data-sq="engage"]').tap();
   await p.waitForFunction(()=>AreaUI.vault.current.board.battle&&readVoices().events.filter(v=>v==='score').length===2);
   await p.waitForFunction(()=>readVoices().loops===1);
   await p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true});
     document.dispatchEvent(new Event('visibilitychange'));
   });
   const dark=await voices();a.equal(dark.voices,0);
   await event('blur');await event('focus');a.equal((await voices()).voices,0);
   await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
   const visible=await voices();a.equal(visible.loops,1);
   a.deepEqual(visible.events.slice(dark.events.length),['score']);
   console.log('PASS visible door, return and combat before hiding ·',dark.events.filter(x=>x==='score').length,'scores and',dark.events.filter(x=>x==='cue').length,'cues. Hidden silence, then 1 loop and 0 stale effects.');
   await event('pagehide');a.equal((await voices()).voices,0);
   a.deepEqual(errors,[]);
   console.log('PASS cold mute, blur during cue, out-of-order visibility, two focus events, mute and re-enable, reload without gesture, trusted tap and pagehide. One resumed loop and zero stale cues.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
