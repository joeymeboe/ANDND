// Standalone measured-map control over the frozen game. No network, player
// storage, Android bridge, camera debug toggle or production save involved.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const fs=require('node:fs'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const doc=require('../campaign/square.json');
const html=path.resolve(process.env.SQUARE_HTML||'ANDND-Play.html');
const shots=process.env.BELL_SHOTS;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
   p.setDefaultTimeout(15000);
   const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
   const tap=id=>p.locator('[data-sq="'+id+'"]').tap();
   const tac=id=>p.locator('[data-tac="'+id+'"]').tap();
   const touch=({x,y})=>p.touchscreen.tap(x,y);
   const state=()=>p.evaluate(()=>SquareUI.current.state);
   const shot=async name=>{
     await frames();
     if(!shots)return;
     fs.mkdirSync(shots,{recursive:true});
     await p.screenshot({path:path.join(shots,'square-'+name+'.png')});
   };
   const start=async(s=null,fixture=doc)=>{
     if(!p.url().startsWith('file:'))await p.goto(pathToFileURL(html).href);
     else await p.reload();
     await p.evaluate(([map,state])=>{
       window.sqTest=map;
       window.saveOK=true;
       const host=document.createElement('div');host.style.cssText='position:fixed;inset:0;z-index:99';document.body.append(host);
       SquareUI.mount(host,{map,state:state||Square.create(map),save(next){
         if(!window.saveOK)return false;
         localStorage.setItem('disposable-square',JSON.stringify(next));return true;
       },close(){host.remove()}});
     },[fixture,s]);
     await frames();
   };
   const cold=async()=>{const old=await state();await start(old)};
   const floor=f=>p.waitForFunction(id=>SquareUI.current.state.floor===id&&!SquareUI.current.state.walk,f);
   const point=target=>p.evaluate(t=>{
     const surface=SquareUI.current.surface,b=document.querySelector('.sq-board').getBoundingClientRect();
     const anchor=typeof t==='string'?surface.targets.find(x=>x.id===t):surface.xy({q:t[0],r:t[1]});
     const p=surface.cam.xy(anchor,anchor.height*.46||0);
     return {x:p.x+b.x,y:p.y+b.y};
   },target);
   const client=await p.context().newCDPSession(p);
   const fingers=(type,...points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,i)=>({id:i+1,...p}))});
   const tapOnly=async()=>{
     assert.equal(await p.locator('.sq-pad,.dpad,.d-pad,[data-sq=stick],.sq-root [aria-label="Drag to walk"]').count(),0);
     assert.doesNotMatch(await p.locator('.sq-root').innerText(),/joystick|d-?pad|\bwalking\b/i);
   };
   const move=async(q,r,who)=>{
     const before=await state();
     assert.equal(before.selected,who);
     await touch(await point([q,r]));
     const pending=await state();
     assert.deepEqual(pending.walk?.path.at(-1),{q,r});
     assert.equal((await p.locator('.sq-route').innerText()).trim(),'Stop');
     await tapOnly();
     await floor(before.floor);
     const after=await state();
     assert.deepEqual(after.positions,{...before.positions,[who]:{q,r}});
     assert.equal(after.selected,who);
     assert.equal(after.arrivals,before.arrivals);
     assert.equal(after.revision,before.revision+2);
   };
   const checkSquares=async()=>{
     const result=await p.evaluate(()=>{
       const sf=SquareUI.current.surface,box=document.querySelector('.sq-board').getBoundingClientRect();
       const missed=[];
       let checked=0;
       for(const cell of sf.grid.cells){
         if(cell.block)continue;
         const c=sf.cam.xy(sf.xy(cell)),x=c.x+box.x,y=c.y+box.y;
         const el=document.elementFromPoint(x,y);
         if(el?.dataset.q!==String(cell.q)||el?.dataset.r!==String(cell.r))missed.push([cell.q,cell.r,el?.tagName]);
         checked++;
       }
       const gl=document.querySelector('.sq-board canvas').getContext('webgl');
       return {checked,missed,depth:gl.getParameter(gl.DEPTH_BITS)};
     });
     assert(result.checked>0&&result.depth>0);assert.deepEqual(result.missed,[]);
     return result.checked;
   };
   await start();await shot('quay');
   const count=await checkSquares();
   const first=await point('enter');
   await fingers('touchStart',first);
   await fingers('touchMove',{x:first.x+31,y:first.y});await fingers('touchEnd');await frames();
   assert.equal((await state()).revision,0);
   assert(await p.evaluate(()=>SquareUI.current.surface.cam.angle<-.16));
   await checkSquares();
   await p.locator('.b3-reset').tap();await frames();
   await touch(await point([2,4]));await floor('yard');
   assert.deepEqual((await state()).positions.hero,{q:2,r:4});
   const focus=await point([2,4]),was=await state(),center=await point([3,3]);
   await fingers('touchStart',center);await fingers('touchMove',{x:center.x+21,y:center.y});
   await fingers('touchEnd');await frames();
   const pivot=await point([2,4]);
   assert(Math.hypot(focus.x-pivot.x,focus.y-pivot.y)<2);
   await checkSquares();
   const a={x:center.x-40,y:center.y},b={x:center.x+40,y:center.y};
   await fingers('touchStart',a,b);await fingers('touchMove',{...a,x:a.x-16},{...b,x:b.x+16});
   await fingers('touchEnd');await frames();
   assert(await p.evaluate(()=>SquareUI.current.surface.cam.zoom>1));
   await p.locator('.b3-reset').tap();assert.deepEqual(await state(),was);
   console.log('PASS',count,'square centers on real WebGL, orbit, selected pivot, pinch and reset without spending a turn');
   await touch(await point('enter'));await tap('stop');
   assert.equal((await state()).arrivals,0);
   await tap('go-enter');const walking=await state();assert(walking.walk);
   await start(walking);await floor('room');assert.equal((await state()).arrivals,1);
   await shot('room');await checkSquares();await tap('close-leave');
   assert.deepEqual((await state()).doors,[]);
   await touch(await point('@take'));await floor('room');
   assert.equal((await state()).itemOwner,'hero');
   await touch(await point('leave'));await floor('yard');assert.equal((await state()).arrivals,2);
   await p.setViewportSize({width:568,height:320});await frames();await checkSquares();
   await tap('menu');await tap('wait');await cold();
   assert.equal((await state()).members.length,1);
   await touch(await point('ascend'));await floor('roof');await shot('stairs');
   assert.equal((await state()).waiting.floor,'yard');
   await tap('go-descend');await floor('yard');await tap('menu');await tap('join');
   assert.equal((await state()).members.length,2);assert.equal((await state()).arrivals,4);
   console.log('PASS model, label, Stop, reload during approach, latch, item, return, wait, stairs, rejoin');
   // Upgrading a profile with the old pad enabled must still use tap movement.
   await p.evaluate(()=>localStorage.setItem('andnd.square.stick','1'));
   await start();await tapOnly();
   await tap('menu');await tapOnly();await tap('resume');
   await move(2,4,'hero');
   await tap('lead-ally');await move(3,4,'ally');await shot('tap-movement');
   const before=await state();
   await p.evaluate(()=>window.saveOK=false);await tap('engage');assert.deepEqual(await state(),before);
   await p.evaluate(()=>window.saveOK=true);await tap('engage');
   const entry=await state();assert.equal(entry.battle.pending.kind,'tie');
   await cold();assert.deepEqual(await state(),entry);
   await tac('tie-ally');await p.setViewportSize({width:390,height:844});await shot('encounter');await checkSquares();
   await tac('spells');await p.waitForFunction(()=>!!document.querySelector('.t-overlay'));
   await p.evaluate(()=>SquareUI.back());
   await tac('pause');await tac('choose-withdraw');await tac('confirm');
   assert.equal((await state()).outcome,'withdrawal');
   await tap('engage');assert.equal((await state()).encounters,2);
   await tac('pause');await tac('leave-map');
   assert(await p.evaluate(()=>!SquareUI.active&&!document.querySelector('.sq-root')));
   assert.deepEqual(errors,[]);
   console.log('PASS tap movement for both leaders, retired pad preference, failed save, tie recovery, square combat, spell drawer, withdrawal, re-entry and return');
   const armor=JSON.parse(JSON.stringify(doc));
   armor.startLevel=1;armor.encounter.template='animated-armor';armor.encounter.at=[2,4];
   armor.floors[0].theme='hall';
   await start(null,armor);
   await start(await p.evaluate(()=>Square.step(sqTest,Square.create(sqTest,8,'wizard'),{kind:'engage'})),armor);
   await shot('construct');
   await tac('spells');
   const spell=p.locator('[data-do=spell][data-id="fire-bolt"]');
   assert.match(await spell.innerText(),/1d10/);
   await spell.tap();assert.match(await p.locator('.effect').innerText(),/1d10/);
   const wall=JSON.parse(JSON.stringify(doc));
   wall.floors[0].rows[2]='######';wall.floors[0].links[0].hidden=true;
   await start(null,wall);
   assert.equal(await p.locator('[data-unit=guardian],[data-sq=engage],[data-sq=go-enter]').count(),0);
   assert(!(await p.evaluate(()=>SquareUI.current.surface.targets.some(t=>t.id==='enter'))));
   assert.deepEqual(errors,[]);
   console.log('PASS synthetic level 1 construct, scaled spell drawer and no unseen foe, label or exit target');
   console.log('HTML SHA-256',require('node:crypto').createHash('sha256').update(fs.readFileSync(html)).digest('hex'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
