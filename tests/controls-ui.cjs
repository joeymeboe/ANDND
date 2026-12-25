// New saves and pre-quest preferences, in disposable offline browser profiles.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844}});
 const errors=[];
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 p.setDefaultTimeout(13000);
 const tap=async sel=>{
    await p.locator(sel).tap();assert.deepEqual(errors,[]);
    if(await p.evaluate(()=>Bell.failed))throw Error(await p.locator('#modal').innerText());
 };
 const exp=id=>tap('[data-exp="'+id+'"]');
 const shot=async name=>{
   if(!process.env.BELL_SHOTS)return;
   fs.mkdirSync(process.env.BELL_SHOTS,{recursive:true});
   await p.screenshot({path:path.join(process.env.BELL_SHOTS,'controls-'+name+'.png')});
 };
 const place=name=>p.waitForFunction(n=>Bell.state?.world?.place===n&&!Bell.state.world.walk&&!Bell.failed,name);
 const state=()=>p.evaluate(()=>Bell.state);
 const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const client=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{id:1,x,y}]});
 async function hold(dx,dy){
   const stick=p.locator('#joystick');
   await stick.waitFor();
   const {x,y,width,height}=await stick.boundingBox(),cx=x+width/2,cy=y+height/2;
   assert(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('#joystick'),[cx,cy]));
   await touch('touchStart',cx,cy);
   await touch('touchMove',cx+dx*width*.34,cy+dy*height*.34);
 }
 async function checkLane(){
   await p.locator('#bakeryDoor').waitFor();
   const blocked=await p.evaluate(()=>['#mara','#bakeryDoor','#sheet','#interact','#pause','#explore','#journal','#meetAlly','#joystick'].flatMap(sel=>{
     const button=document.querySelector(sel);
     if(!button||button.hidden)return [];
     const r=button.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5);
     return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||!top?.closest(sel)?[sel]:[];
   }));
   assert.deepEqual(blocked,[]);
 }
 try{
   await p.goto(url);
   await tap('#beginQuest');await place('lane');
   assert(await p.locator('#joystick').isHidden());
   await tap('#pause');await tap('#toggleJoystick');
   assert.match(await p.locator('#toggleJoystick').innerText(),/On/);
   await tap('#resume');
   await p.locator('#joystick').waitFor();
   await p.reload();await place('lane');await p.locator('#joystick').waitFor();
   for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
     await p.setViewportSize({width,height});await p.waitForFunction(w=>cam.w===w&&!dirty,width);
     await frames();await shot('lane-'+width);await checkLane();
   }
   const start=(await state()).player;
   await hold(1,0);await p.waitForFunction(x=>hero.x>x+.4,start.x);
   await touch('touchEnd');await frames();
   const moved=await state();
   assert(moved.player.x>start.x+.3);
   await hold(-1,0);await p.waitForFunction(x=>hero.x<x-.2,moved.player.x);
   await touch('touchCancel');await frames();
   const stopped=await p.evaluate(()=>[hero.x,hero.y]);
   await frames();assert.deepEqual(await p.evaluate(()=>[hero.x,hero.y]),stopped);
   await tap('#bakeryDoor');
   await p.waitForFunction(()=>Bell.state.walk?.bakery===true);
   assert.equal((await state()).walk.talk,false);
   await p.reload();await place('bakery');
   const inside=await state();
   assert.equal(inside.world.events.filter(e=>e.what==='enter').length,1);
   assert.equal(inside.world.door,true);assert.equal(inside.world.clock,0);
   await frames();await shot('bakery');
   assert(await p.locator('#joystick').isHidden());
   assert.equal(await p.locator('.roomStickSpace,.sq-pad,.dpad,.d-pad').count(),0);
   await exp('menu');
   assert.equal(await p.locator('[data-exp=joystick]').count(),0);
   await p.evaluate(()=>{
     const view=Board3D.view(),draw=view.drawStage;
     view.drawStage=function(camera,...args){
       window.roomLens=camera;
       return draw.call(this,camera,...args);
     };
   });
   await exp('back-main');await frames();
   const tile=await p.evaluate(()=>{
     const canvas=document.querySelector('.e-field canvas'),b=canvas.getBoundingClientRect();
     const pt=roomLens.xy({x:0,y:2}),x=b.x+pt.x,y=b.y+pt.y;
     return {x,y,free:document.elementFromPoint(x,y)===canvas};
   });
   assert(tile.free);
   await p.touchscreen.tap(tile.x,tile.y);
   assert.equal((await p.locator('.e-scene footer').innerText()).trim(),'Stop');
   assert(await p.locator('#joystick').isHidden());
   await place('bakery');
   const walked=await state();
   assert.deepEqual(walked.world.positions.hero,{q:0,r:2});
   assert.equal(walked.world.clock,0);
   assert(await p.locator('#joystick').isHidden());
   await exp('exit');await place('lane');
   await p.waitForFunction(()=>paused===''&&!dirty);
   await p.locator('#joystick').waitFor();
   await tap('#pause');await tap('#toggleJoystick');await tap('#resume');
   assert(await p.locator('#joystick').isHidden());
   await shot('threshold');
   const mark=await p.evaluate(()=>cam.xy(doorPoint(),1.1));
   assert.deepEqual(await p.evaluate(({x,y})=>document.elementFromPoint(x,y).id,mark),'world');
   await p.touchscreen.tap(mark.x,mark.y);await place('bakery');
   assert.equal((await state()).world.events.filter(e=>e.what==='enter').length,2);
   await exp('door');await place('bakery');await exp('door');await exp('exit');await place('lane');
   await p.reload();await place('lane');await frames();
   assert(await p.locator('#joystick').isHidden());
   assert.deepEqual(errors,[]);
   console.log('PASS optional street joystick, cancellation and persistence, tap-only indoor movement, resumed approach and direct 3D door tap');
   const legacy=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:360,height:740}});
   await legacy.addInitScript(()=>localStorage.setItem('briarwick.demo.1',JSON.stringify({version:2,story:0,mode:'stick',player:{x:-.8,y:-1,yaw:2.55}})));
   await legacy.goto(url);await legacy.locator('#joystick').waitFor();
   assert.equal(await legacy.evaluate(()=>Bell.state.version),4);
   console.log('PASS pre-quest joystick preference restored without a setup step');
 }catch(e){
   await shot('error');
   console.error(await p.evaluate(()=>[document.body.innerText.slice(0,500),paused,Bell.state?.scene,Bell.state?.world?.place,Bell.state?.world?.walk]));
   throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
