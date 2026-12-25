// Public fixtures, disposable storage, no host or network.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const file=path.resolve('ANDND-Play.html');
const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function exercise(browser,width,height,reducedMotion){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true,reducedMotion});
 p.setDefaultTimeout(7500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('Unexpected network request')});
 const tap=s=>p.locator(s).tap();
 const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
 const screen=()=>p.evaluate(()=>AreaUI.screen);
 const fire=name=>p.evaluate(n=>window.dispatchEvent(new Event(n)),name);
 const board=()=>p.evaluate(()=>AreaUI.vault.current.board);
 const stop=p.getByRole('button',{name:'Stop',exact:true});
 const start=async()=>{
   await p.locator('.ar-list button').filter({hasText:'Stairs up'}).tap();
   await stop.waitFor();
 };
 async function drag(selector,hold=false){
   const node=p.locator(selector);
   await node.scrollIntoViewIfNeeded();
   const {x,y,width,height}=await node.boundingBox();
   await p.mouse.move(x+width*.35,y+height*.55);await p.mouse.down();
   if(hold)await p.waitForTimeout(1900); // exceed maximum approach without lifting
   a(await stop.isVisible());
   await p.mouse.move(x+width*.65,y+height*.55,{steps:4});
   await p.mouse.up();await stop.waitFor({state:'hidden'});
 }
 try{
   await p.goto(pathToFileURL(file).href);
   for(const id of ['beginQuest','pause','adventures'])await tap('#'+id);
   const input=p.waitForEvent('filechooser');await tap('#areaImport');
   await (await input).setFiles(path.resolve('evidence/production/06/Post-Road.andnd'));
   await tap('#acceptArea');await tap('#actor-ally');
   const initial=await state();a.equal(initial.actor,'ally');
   await p.evaluate(()=>{window.oldTile=document.querySelector('.atlas-room .sq-cell[data-q="0"][data-r="6"]')});
   for(const key of ['blur','pagehide','pointercancel','loss','back','stop','turn']){
     await start();
     if(key==='loss')await p.evaluate(()=>{
       const svg=document.querySelector('.atlas-room .t-board');
       for(const type of ['pointerdown','lostpointercapture'])svg.dispatchEvent(new PointerEvent(type,{pointerId:22,bubbles:true}));
     });
     else if(key==='back')await p.evaluate(()=>window.briarBack());
     else if(key==='stop')await stop.tap();
     else if(key==='turn')await drag('.atlas-room .t-board',width===320);
     else await fire(key);
     if(key==='blur')await fire('focus');
     await stop.waitFor({state:'hidden'});a.equal(await screen(),'read');a.deepEqual(await state(),initial);
   }
   await p.evaluate(()=>oldTile.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   a(!await stop.isVisible());
   // The same label is still mounted when pointerup cancels at expiry.
   // Its synthesized click cannot begin another approach.
   await start();
   const label=p.locator('.ar-list button').filter({hasText:'Stairs up'});
   await label.scrollIntoViewIfNeeded();
   const rect=await label.boundingBox();
   await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
   await p.mouse.down();await p.waitForTimeout(1900);
   a(await stop.isVisible());await p.mouse.up();
   a(!await stop.isVisible());a.deepEqual(await state(),initial);
   await start();await tap('#areaMenu');await tap('#areaBack');
   a.deepEqual(await state(),initial);
   // A lost write at the actual delayed selection must reach the same
   // recovery panel as a failed selection without a walk.
   await p.evaluate(()=>{
     const original=Storage.prototype.setItem;
     Storage.prototype.setItem=function(k,v){
       if(k.startsWith(AreaStore.key+'.')){
         Storage.prototype.setItem=original;
         throw new DOMException('No space','QuotaExceededError');
       }
       return original.call(this,k,v);
     };
   });
   await start();await p.locator('#areaReload').waitFor();
   a.equal(await screen(),'error');a.deepEqual(await state(),initial);
   await Promise.all([p.waitForEvent('domcontentloaded'),tap('#areaReload')]);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(!await p.evaluate(()=>AreaUI.visible())){await tap('#adventures');await tap('#resume-0')}
   await p.locator('.atlas-room').waitFor();
   a.deepEqual(await state(),initial);
   if(await screen()==='read')await tap('#areaMenu');
   if(await p.locator('#areaHome').isVisible())await tap('#areaHome');
   await tap('#beacon');await tap('[data-sq=lead-ally]');
   const first=await board();
   for(const key of ['exit','blur','turn','pointercancel','back']){
     await tap('[data-sq=go-enter]');await stop.waitFor();
     const walking=await board();a.equal(walking.walk.linkId,'enter');
     if(key==='exit')await tap('[data-sq=exit]');
     if(key==='blur'){
       await fire('blur');await p.waitForTimeout(Math.max(560,190*walking.walk.path.length)+80);
       a.deepEqual(await board(),walking);await fire('focus');
     }
     if(key==='turn')await drag('.sq-field .t-board');
     if(key==='pointercancel')await fire(key);
     if(key==='back')await p.evaluate(()=>window.briarBack());
     await stop.waitFor({state:'hidden'});
     const stopped=await board();
     a.equal(await screen(),'board');a.equal(stopped.walk,null);a.equal(stopped.revision,walking.revision+1);
     for(const k of ['selected','positions','floor','arrivals','actors','book'])a.deepEqual(stopped[k],first[k],k);
   }
   await tap('[data-sq=go-enter]');
   await p.waitForFunction(()=>SquareUI.current.state.floor==='room');
   const room=await board();a.equal(room.arrivals,1);a.equal(room.selected,'ally');
   await tap('[data-sq=go-leave]');await p.waitForFunction(()=>SquareUI.current.state.floor==='yard');
   const returned=await board();a.equal(returned.arrivals,2);a.equal(returned.selected,'ally');
   a.deepEqual(returned.book,first.book);a.deepEqual(errors,[]);
   console.log('PASS',width,reducedMotion,'eight imported interruptions including held label, replacement, old tile, failed write recovery. Five saved stops, one entry and one return, same ally, no added cost.');
 }finally{await p.close()}
}
(async()=>{
 console.log('Public offline game SHA-256',hash);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
   '--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{await exercise(browser,320,568,'reduce');await exercise(browser,390,844,'no-preference')}
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
