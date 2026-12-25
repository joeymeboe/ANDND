// Offline browser smoke. Never read the installed app or a real device profile.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{assemble}=require('../game/build.cjs');
const path=require('node:path');
const evidence=path.resolve(__dirname,'../evidence/production/expedition65/client');
(async()=>{
 const html=assemble(),errors=[];
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 p.setDefaultTimeout(4500);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 await p.route('**/*',r=>r.request().url()==='https://offline.test/'?r.fulfill({contentType:'text/html',body:html}):r.abort());
 const tap=sel=>p.locator(sel).first().tap(),ui=id=>tap('[data-ui="'+id+'"]:visible');
 const shot=name=>p.screenshot({path:path.join(evidence,name+'.png')});
 try{
   // Set only the scenario seed, retaining independent random run IDs.
   await p.addInitScript(()=>{
     const rng=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=(window.testMineSeed||1549)-1,a):rng(a);
   });
   await p.goto('https://offline.test/');
   const classes=await p.evaluate(()=>{
     const k=Characters.house43.creator;
     return Object.keys(k.classes).map(cls=>{
       const party=ExpeditionUI65.profiles({...k.defaults(cls),ally:k.defaults(cls==='wizard'?'fighter':'wizard')});
       const run=Adventure65.start({seed:4,party});
       return Adventure65.restore(Adventure65.save(run)).actors[0].cls;
     });
   });
   assert.equal(new Set(classes).size,15);
   await tap('#session-new');assert.match(await p.locator('main').innerText(),/Death House/i);
   await tap('#areaBack');await tap('#session-mine');await tap('#session-mine-credits');
   assert.match(await p.locator('main').innerText(),/CC BY-SA 3.0/);
   await tap('#areaBack');await tap('#session-mine-build');await tap('#session-fighter');
   await tap('#session-preview');await tap('#session-mine-start');await tap('#session-mine-enter');
   const canvas=p.locator('#mine65 canvas');
   assert.equal(await canvas.getAttribute('data-renderer'),'orbit');
   await shot('den');
   await ui('actions');await tap('[data-command="charge"]');await shot('turn');
   assert.equal(await p.locator('#mine65 .ct-card').count(),12);
   assert(await p.locator('#mine65 .ct-card[aria-current=true]').evaluate(el=>{
     const a=el.getBoundingClientRect(),r=el.parentElement.getBoundingClientRect();
     return a.left>=r.left-1&&a.right<=r.right+1;
   }));
   // Tap a walkable tile in the initial orbit, then a real bow target.
   const tapCell=async(x,y,cols=15,rows=14)=>{
     const b=await canvas.boundingBox(),k=Math.min(b.width/(cols+.7),b.height/(rows*.88+2)),yaw=-.15;
     const u=x+.5-cols/2,w=y+.5-rows/2;
     await p.touchscreen.tap(b.x+b.width/2+k*(Math.cos(yaw)*u+Math.sin(yaw)*w),
       b.y+b.height/2-k*((Math.sin(yaw)*u-Math.cos(yaw)*w)*Math.sin(.94)-.715*Math.cos(.94)));
   };
   await tapCell(6,3);
   await p.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('andnd.expedition65.run.')&&JSON.parse(localStorage[k]).world.commands.at(-1)==='walk:6:3'));
   await ui('actions');await tap('[data-ability="bow"] summary');await tap('[data-command^="bow:"]:visible');
   await ui('pack');await ui('close');await ui('log');await p.keyboard.press('Escape');
   await ui('plus');await ui('turn');
   const box=await canvas.boundingBox();
   await p.mouse.move(box.x+100,box.y+100);await p.mouse.down();await p.mouse.move(box.x+118,box.y+109);await p.mouse.up();
   const snapshot=()=>p.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('andnd.expedition65.')).sort());
   const before=await snapshot();assert.equal(before.length,3);
   await p.reload();await tap('#session-mine');await tap('[id^="session-mine-resume-"]');
   assert.deepEqual(await snapshot(),before);
   assert.equal(await canvas.getAttribute('data-renderer'),'orbit');
   await p.evaluate(()=>{
     const key=Object.keys(localStorage).find(k=>k.startsWith('andnd.expedition65.run.')&&!k.endsWith('.previous'));
     localStorage.setItem(key,'broken');
   });
   await p.reload();await tap('#session-mine');await tap('[id^="session-mine-resume-"]');
   assert.match(await p.locator('.mine-panel').innerText(),/Recovered save/i);await ui('close');
   await ui('back');await p.setViewportSize({width:320,height:640});
   await tap('#session-mine-ready');await tap('#session-mine-enter');
   assert.equal(await canvas.getAttribute('data-renderer'),'orbit');await shot('narrow');
   await ui('actions');await tap('[data-command="charge"]');await shot('narrow-turn');
   await ui('back');assert.equal(await p.locator('[id^="session-mine-resume-"]').count(),2);
   await p.evaluate(()=>{window.testMineSeed=4});
   await tap('#session-mine-ready');await tap('#session-mine-enter');
   await ui('actions');await tap('[data-command="sneak"]');
   const lastCommands=()=>p.evaluate(()=>Object.entries(localStorage)
     .filter(([k,v])=>k.startsWith('andnd.expedition65.run.')&&!k.endsWith('.previous')&&v[0]==='{')
     .map(([,v])=>JSON.parse(v).world).find(w=>w.seed===4).commands);
   assert.deepEqual(await lastCommands(),['sneak']);
   await tapCell(7,13);assert.deepEqual(await lastCommands(),['sneak']);await tap('[data-command="pick:hero"]');
   await tapCell(7,13);await tap('[data-command="go:vault"]');
   assert.match(await p.locator('#mine65 .mine-info').innerText(),/ignites/);
   await shot('powder');
   // Seed 4. A pillar occludes this floor surface but not its painted dot.
   await ui('actions');await tap('[data-ability="missile"] summary');await tap('[data-command="missile:goblin1"]');
   await ui('end');
   await ui('actions');await tap('[data-ability="attack"] summary');await tap('[data-command="attack:goblin2"]');
   assert.equal(await canvas.getAttribute('data-renderer'),'orbit');
   await tapCell(6,3,12,11);
   await p.locator('[data-ui="stop"]').waitFor({state:'hidden'});
   assert.deepEqual(await lastCommands(),['sneak','pick:hero','go:vault','missile:goblin1','end','attack:goblin2','walk:6,3']);
   assert.equal(await p.evaluate(()=>localStorage.getItem('andnd.campaign.bookmarks.1')),null);
   assert.deepEqual(errors,[]);console.log('OK · 390 builder, combat, walk tap, bow target, log, backpack, camera, reload, recovery, 320 defaults, independent runs, 15 profile round trips, vault taps, hazard, occluded powder dot, House unchanged');
 }catch(e){console.error((await p.locator('main').innerText()).slice(-500));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
