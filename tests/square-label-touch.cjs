// Real touch dispatch to the measured label centers without intercepting any
// router, hit test, or command. Synthetic public floor, disposable sessions.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {tower}=require('./square-handoff.cjs'),{Square:S}=require('./area-lib.cjs');
const file=path.resolve(process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const initial=digest(),map=tower();
 let state=S.create(map,2,'fighter');
 for(let i=0;i<11;i++){
   const approach=S.step(map,state,{kind:'passage',id:'up'+i});
   state=S.step(map,approach,{kind:'finish'});
 }
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]){
     const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
     const errors=[];
     p.on('pageerror',e=>errors.push(e.message));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(10000);
     await p.goto(pathToFileURL(file).href);
     await p.evaluate(([map,state])=>{
       const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;z-index:99';
       document.body.append(host);
       SquareUI.mount(host,{map,state,save:()=>true,close(){}});
     },[map,state]);
     const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
     const snap=()=>p.evaluate(()=>SquareUI.current.state);
     await p.evaluate(()=>{window.nameTaps=0;document.addEventListener('click',()=>window.nameTaps++,true)});
     const touch=async label=>{
       await frames();
       const cell=p.locator('.sq-board:visible .t-board').getByText(label,{exact:true});
       const b=await cell.boundingBox();
       assert(b&&b.width&&b.height);
       const prev=await p.evaluate(()=>window.nameTaps);
       await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
       await p.waitForFunction(n=>window.nameTaps>n,prev);
       await frames();
     };
     const tap=selector=>p.locator(selector).tap();
     const box=await p.locator('.sq-field').boundingBox();
     // Set up the camera with a pointer drag. Name selection below uses
     // independent, trusted touch events. The gesture suite covers swiping.
     await p.mouse.move(box.x+box.width/2-26,box.y+box.height/2);
     await p.mouse.down();
     await p.mouse.move(box.x+box.width/2+26,box.y+box.height/2,{steps:3});
     await p.mouse.up();await frames();
     assert(await p.evaluate(()=>SquareUI.current.surface.cam.angle<-.58));
     await touch('Elara');assert.equal((await snap()).selected,'ally');
     await touch('Elara');assert.equal(await p.locator('.sq-layer h2').innerText(),'Elara');
     await tap('[data-sq=resume]');
     await touch('Rowan');assert.equal((await snap()).selected,'hero');
     assert.equal((await snap()).arrivals,11);
     await touch('Wolf');assert.equal((await snap()).battle.active,'ally');
     await touch('Rowan');assert.equal(await p.locator('.t-overlay h2').innerText(),'Rowan');
     await tap('[data-tac=close]');await tap('[data-tac=spells]');
     await tap('[data-do=spell][data-id=magic-missile]');await tap('[data-do=cast]');
     await touch('Wolf');
     assert.deepEqual((await snap()).battle.aim.targets,['guardian']);
     await tap('[data-tac=confirm]');
     assert.equal((await snap()).actors.ally.slots[0],3);
     assert((await snap()).foe.hp<37);
     assert.equal((await snap()).arrivals,11);assert.deepEqual(errors,[]);
     console.log('PASS',width+'×'+height,'16×10 floor, rotated name taps select, inspect, engage and target with one spell cost.');
     await p.close();
   }
   assert.equal(initial,digest());console.log('HTML SHA-256',initial);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
