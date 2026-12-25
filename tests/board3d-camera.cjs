// Drive the shipped camera through the same touch targets as the WebView.
// Camera changes, including GPU context recovery, never advance a quest.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const map of ['gate','yard']){
     const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
     const errors=[];
     p.on('pageerror',e=>errors.push(e.message));
     p.setDefaultTimeout(15000);
     await p.addInitScript(seed=>{
       const random=crypto.getRandomValues.bind(crypto);
       crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}return random(a)};
     },map==='gate'?1832:2);
     const tap=s=>p.locator(s).tap();
     const read=()=>p.evaluate(()=>Bell.state);
     const canvas=p.locator('.t-board3d canvas');
     const hero=p.locator('.t-hex[data-unit=hero]');
     const hex=p.locator('.t-hex[data-q="0"][data-r="0"]');
     // Opposite diagonals intersect at the projected ground point, even
     // under perspective. Read the real touch geometry, not camera state.
     const center=tile=>tile.evaluate(el=>{
       const pts=el.points,n=pts.length/2,a=pts[0],b=pts[1];
       const ax=pts[n].x-a.x,ay=pts[n].y-a.y,bx=pts[n+1].x-b.x,by=pts[n+1].y-b.y;
       const k=((b.x-a.x)*by-(b.y-a.y)*bx)/(ax*by-ay*bx);
       const box=el.ownerSVGElement.getBoundingClientRect();
       const x=a.x+k*ax,y=a.y+k*ay;
       return {x,y,u:x/box.width,v:y/box.height};
     });
     function anchored(a,b){
       assert(Math.abs(a.u-b.u)<.002&&Math.abs(a.v-b.v)<.002,
         'Tapped point drifted: '+JSON.stringify([a,b]));
     }
     function counterclockwise(origin,a,b){
       // In screen coordinates Y increases downwards.
       const cross=(a.x-origin.x)*(b.y-origin.y)-(a.y-origin.y)*(b.x-origin.x);
       assert(cross< -100,'Right drag should turn the board counterclockwise: '+cross);
     }
     await p.goto(url);
     if(map==='gate')await tap('#pickFighter');
     for(const id of ['beginQuest','meetAlly','recruit','interact','accept','interact',map==='gate'?'questFight':'questYard'])
       await tap('#'+id);
     await canvas.waitFor();
     assert.equal((await read()).world.place,map);
     assert.equal(await p.locator('.t-hex').count(),39);
     const initial=await read(),before=await hero.boundingBox();
     const bounds=await canvas.boundingBox(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
     const cdp=await p.context().newCDPSession(p);
     const touch=(type,...xs)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((dx,id)=>({id,x:x+dx,y}))});
     await hero.tap();
     const unit=await center(hero),near=await center(hex);
     await touch('touchStart',-60);
     await touch('touchMove',0);
     await touch('touchMove',60);
     await touch('touchEnd');
     await p.locator('.b3-reset').waitFor();
     anchored(unit,await center(hero));
     counterclockwise(unit,near,await center(hex));
     const span=await hex.boundingBox();
     await touch('touchStart',-40,40);
     await touch('touchMove',-60,60);
     await touch('touchEnd');
     await p.waitForFunction(w=>document.querySelector('[data-q="0"][data-r="0"]').getBoundingClientRect().width>w*1.25,span.width);
     anchored(unit,await center(hero));
     await p.setViewportSize({width:844,height:390});
     await p.waitForFunction(()=>document.querySelector('.t-board').viewBox.baseVal.width>390);
     anchored(unit,await center(hero));
     await p.setViewportSize({width:390,height:844});
     await p.waitForFunction(()=>document.querySelector('.t-board').viewBox.baseVal.width===390);
     await tap('.b3-reset');
     assert.deepEqual(await hero.boundingBox(),before);
     assert.deepEqual(await read(),initial);
     await tap('[data-exp=engage]');
     await p.locator('#tactics .t-board3d canvas').waitFor();
     const battle=await read();
     assert.equal(battle.battle.map,map);
     const restored=await canvas.evaluate(async el=>{
       const gl=el.getContext('webgl'),ext=gl.getExtension('WEBGL_lose_context');
       if(ext)await new Promise((resolve,reject)=>{
         const timeout=setTimeout(()=>reject(Error('WebGL context did not recover')),8000);
         el.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),80),{once:true});
         el.addEventListener('webglcontextrestored',()=>{clearTimeout(timeout);requestAnimationFrame(resolve)},{once:true});
         ext.loseContext();
       });
       return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR&&gl.isEnabled(gl.DEPTH_TEST)&&gl.getParameter(gl.DEPTH_BITS)>0;
     });
     assert(restored);
     const dir=process.env.BELL_SHOTS;
     if(dir){
       await p.locator('#toast').waitFor({state:'hidden'});
       await p.screenshot({path:path.join(dir,'tactics-'+map+'-390.png')});
     }
     const pos=await hero.boundingBox();
     // The head is above the polygon. It should open the character sheet.
     await p.touchscreen.tap(pos.x+pos.width/2,pos.y-6);
     await p.locator('.t-overlay').waitFor();
     await tap('[data-tac=close]');
     await hero.press('Enter');
     await p.locator('.t-overlay').waitFor();
     await tap('[data-tac=close]');
     assert.deepEqual(await read(),battle);
     const fighter=await center(hero),ground=await center(hex);
     await p.mouse.move(130,380);await p.mouse.down();
     await p.mouse.move(225,380,{steps:4});await p.mouse.up();
     await p.locator('.b3-reset').waitFor();
     anchored(fighter,await center(hero));
     counterclockwise(fighter,ground,await center(hex));
     if(dir)await p.screenshot({path:path.join(dir,'tactics-'+map+'-turned.png')});
     await hex.tap();
     assert.deepEqual((await read()).battle.aim.cell,{q:0,r:0});
     const preview=await read(),target=await center(hex),oldPivot=await center(hero);
     await p.mouse.move(225,380);await p.mouse.down();
     await p.mouse.move(270,380,{steps:4});await p.mouse.up();
     anchored(target,await center(hex));
     counterclockwise(target,oldPivot,await center(hero));
     await tap('.b3-reset');
     assert.deepEqual(await read(),preview);
     await tap('[data-tac=cancel]');
     anchored(fighter,await center(hero));
     assert.deepEqual(errors,[]);
     console.log('PASS '+map+' · 3D depth, right swipe counterclockwise, unit and ground pivots, pinch, resize, reset, context recovery and picking');
     await p.close();
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
