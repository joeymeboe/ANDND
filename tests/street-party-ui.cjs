// Complement the Android fighter save with a fresh wizard and fighter.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
   p.setDefaultTimeout(18000);
   const tap=id=>p.locator('#'+id).tap();
   const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
   const shot=async name=>{
     await frames();
     if(!process.env.BELL_SHOTS)return;
     fs.mkdirSync(process.env.BELL_SHOTS,{recursive:true});
     await p.screenshot({path:path.join(process.env.BELL_SHOTS,'party-'+name+'.png')});
   };
   const pose=()=>p.evaluate(()=>[game.ally.x,game.ally.y,game.ally.yaw]);
   const costs=()=>p.evaluate(()=>{
     const s=Bell.state;
     return [s.world.clock,s.world.bags,s.rolls,s.actors,s.seed];
   });
   const ready=waiting=>p.waitForFunction(w=>!paused&&!Bell.failed&&Bell.state.world.place==='lane'&&
     !game.steps.length&&!Bell.state.walk&&game.ally?.waiting===w,waiting);
   const sheet=async()=>{
     await p.waitForFunction(()=>paused==='character');
     assert.equal(await p.locator('#viewAlly').getAttribute('aria-pressed'),'true');
   };
   const targets=async()=>{
     const covered=await p.evaluate(()=>['allyMarker','mara','bakeryDoor','joystick','sheet','pause','explore','journal','interact'].filter(id=>{
       const e=document.getElementById(id);
       if(!e||e.hidden)return false;
       const r=e.getBoundingClientRect();
       return !document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('#'+id);
     }));
     assert.deepEqual(covered,[]);
   };
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await tap('beginQuest');await frames();
   assert(await p.evaluate(()=>!game.ally&&el('allyMarker').hidden));
   await tap('meetAlly');await tap('recruit');await ready(false);
   const before=await costs(),start=await pose();
   assert.deepEqual(await p.evaluate(()=>[hero.cls,game.ally.cls]),['wizard','fighter']);
   await p.locator('#allyMarker').waitFor();await shot('joined');await targets();
   const body=()=>p.evaluate(()=>cam.xy(game.ally,.95));
   const a=await body(),angle=await p.evaluate(()=>cam.angle);
   const client=await p.context().newCDPSession(p);
   const drag=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,
     touchPoints:dx===undefined?[]:[{id:1,x:a.x+dx,y:a.y}]});
   // Model a deliberate orbit across distinct frames. In Chromium, one
   // instantaneous 32 px fling can consume the next tap without a click.
   await drag('touchStart',0);
   for(const dx of [8,16,24,32]){await frames();await drag('touchMove',dx)}
   await p.waitForTimeout(140);await drag('touchEnd');await frames();
   assert(await p.evaluate(n=>cam.angle<n&&!paused&&!game.steps.length,angle));
   assert.deepEqual(await pose(),start);
   const b=await body();
   await p.touchscreen.tap(b.x,b.y);await sheet();
   await tap('membership');await tap('close');await ready(true);
   const parked=await pose();
   await p.reload();await ready(true);await p.locator('#allyMarker').waitFor();
   assert.deepEqual(await pose(),parked);
   assert.match(await p.locator('#allyMarker').innerText(),/Waiting/);
   await shot('waiting');await targets();
   await tap('allyMarker');await sheet();
   assert.match(await p.locator('#membership').innerText(),/Rejoin/);
   await tap('membership');await tap('close');await ready(false);
   assert.deepEqual(await costs(),before);
   console.log('PASS solo, recruit, drag, tap model, wait, reload, tap name and rejoin');
   const at=await p.evaluate(()=>cam.xy({x:-2,y:1}));
   await p.touchscreen.tap(at.x,at.y);
   await p.waitForFunction(()=>Math.hypot(hero.x+2,hero.y-1)<.06);
   await ready(false);
   const followed=await pose();
   assert.notDeepEqual(followed,start);
   await p.reload();await ready(false);
   assert.deepEqual(await pose(),followed);assert.deepEqual(await costs(),before);
   console.log('PASS ground tap moves the pair, reload restores the follower and costs stay fixed');
   await tap('bakeryDoor');
   await p.waitForFunction(()=>Bell.state.world.place==='bakery'&&!game.ally&&el('allyMarker').hidden);
   await p.locator('[data-exp="exit"]').tap();await ready(false);
   await shot('door');await targets();
   assert(await p.evaluate(()=>dist(game.ally,hero)>.8&&dist(game.ally,mara)>.8));
   await p.setViewportSize({width:568,height:320});await shot('landscape');await targets();
   assert.deepEqual(errors,[]);
   console.log('PASS door round trip and distinct return positions, reachable controls in both orientations');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
