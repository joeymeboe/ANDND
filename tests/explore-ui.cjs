// Real touch and Android Back against the offline bundle. Only the initial RNG
// seed is supplied. Every exploration and inventory mutation goes through UI.
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=process.env.BELL_SHOTS;
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 let p;
 const read=()=>p.evaluate(()=>Bell.state);
 const world=async()=>(await read()).world;
 const tap=async selector=>{
   await p.locator(selector).tap();
   if(await p.evaluate(()=>Bell.failed))throw Error(await p.locator('#modal').innerText());
   assert.deepEqual(errors,[]);
 };
 const go=id=>tap('[data-exp="'+id+'"]');
 const back=()=>p.evaluate(()=>window.briarBack());
 const shot=async name=>{
   if(!dir)return;
   fs.mkdirSync(dir,{recursive:true});
   await p.screenshot({path:path.join(dir,'explore-'+name+'.png')});
 };
 async function start(seed,fighter=false){
   if(p)await p.close();
   p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
   p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
   p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
   p.setDefaultTimeout(9500);
   await p.addInitScript(seed=>{
     const random=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}return random(a)};
   },seed);
   await p.goto(url);if(fighter)await tap('#pickFighter');await tap('#beginQuest');
   await tap('#meetAlly');await tap('#recruit');
   await tap('#interact');await tap('#accept');
 }
 async function arrive(place){
   await p.waitForFunction(name=>Bell.state.world.place===name&&!Bell.state.world.walk,place);
   assert.deepEqual(errors,[]);
 }
 async function rotate(name){
   const room=['bakery','loft'].includes(name);
   // Observe the actual projected board. All movement still uses touch.
   if(room)await p.evaluate(()=>{
     const view=Board3D.view(),draw=view.drawStage;
     view.drawStage=(lens,...args)=>{window.floorLens=lens;return draw(lens,...args)};
     window.endProbe=()=>{view.drawStage=draw;delete window.floorLens;delete window.endProbe};
   });
   for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
     await p.setViewportSize({width,height});
     await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     const missed=await p.evaluate(()=>[...document.querySelectorAll('.e-scene [data-exp]')].flatMap(e=>{
       const box=e.getBoundingClientRect();
       const top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
       return box.x<-.5||box.y<-.5||box.right>innerWidth+1||box.bottom>innerHeight+1||
         top?.closest('[data-exp]')!==e||e.scrollWidth>e.clientWidth+1?
         [[e.outerHTML.slice(0,100),top?.outerHTML.slice(0,100)]]:[];
     }));
     if(width!==844)await shot(name+'-'+width);
     assert.deepEqual(missed,[],name+' unreachable controls at '+width+' pixels. '+JSON.stringify(missed.slice(0,2)));
     if(room){
       const tiles=await p.evaluate(()=>{
         const lens=window.floorLens,canvas=document.querySelector('.e-field canvas');
         const box=canvas.getBoundingClientRect(),rows=[];
         for(let y=-1;y<=2;y++)for(let x=-2;x<=2;x++){
           const p=lens.xy({x,y}),g=lens.ground(p.x,p.y),px=box.left+p.x,py=box.top+p.y;
           rows.push({q:x,r:y,x:px,y:py,ok:document.elementFromPoint(px,py)===canvas&&
             Math.round(g.x)===x&&Math.round(g.y)===y});
         }
         return rows;
       });
       assert.deepEqual(tiles.filter(t=>!t.ok),[],name+' blocked cells at '+width);
       const edge=tiles.find(t=>t.q===(width===320||width===844?-1:0)&&t.r===0);
       await p.touchscreen.tap(edge.x,edge.y);await arrive(name);
       assert.equal((await world()).positions.hero.q,edge.q);
       assert.equal((await world()).positions.hero.r,edge.r);
     }
   }
   if(room){
     await p.evaluate(()=>window.endProbe());
     await go('menu');await go('sheet');await back();
     await go('back-main');await arrive(name);
   }
 }
 try{
   await start(1832,true);
   await tap('#sheet');await tap('#viewAlly');await tap('#openBag');
   assert(await p.locator('[data-exp=select-ally].e-selected').isVisible());
   await back();assert.equal(await p.locator('#viewAlly').getAttribute('aria-pressed'),'true');
   await tap('#close');await tap('#explore');await go('bag');await go('back');
   await go('trail');await back();await go('enter');await arrive('bakery');
   assert.equal((await world()).door,true);
   console.log('PASS sheet opens the selected bag, Back restores its parent, one-tap entry from Explore');
   await go('up');await arrive('loft');await go('box');
   await go('loot-tally');await go('back');await go('down');await arrive('bakery');await go('exit');await arrive('lane');
   await tap('#interact');await tap('#questFight');await go('engage');
   const tac=id=>tap('[data-tac="'+id+'"]');
   const wolf=()=>tap('[data-unit=wolf]');
   const step=async(q,r)=>{await tap('[data-q="'+q+'"][data-r="'+r+'"]');await tac('confirm')};
   const strike=async()=>{await wolf();await tac('confirm')};
   await tac('move');await step(0,0);await tac('strike');await strike();await step(1,0);await strike();await tac('end');
   await step(1,-1);await tac('spells');
   // Let the sliding drawer settle before targeting a specific row on a slow renderer.
   const missile='[data-do=spell][data-id=magic-missile]';
   await p.locator(missile).evaluate(el=>Promise.all(el.closest('.drawer').getAnimations().map(a=>a.finished)));
   await tap(missile);await tap('[data-do=cast]');
   await strike();await tac('end');await p.waitForFunction(()=>Bell.state.battle?.round===2);
   await strike();await strike();await tac('more');await tac('choose-surge');await tac('confirm');
   for(let i=0;i<2&&(await read()).battle;i++)await strike();
   await tap('#return');
   await p.evaluate(()=>{
     const view=Board3D.view(),draw=view.drawStage;
     view.drawStage=(lens,...args)=>{window.cartLens=lens;return draw(lens,...args)};
   });
   await go('tower');await arrive('tower');await rotate('cart');
   await go('bag');await tap('.e-sheet [data-exp=shop]');await back();
   assert.equal(await p.locator('.e-sheet h2').innerText(),'Party bags');await back();
   const cart=await p.evaluate(()=>{
     const rect=document.querySelector('.e-field canvas').getBoundingClientRect();
     const pos=window.cartLens.xy({x:-2.52,y:-.07},2);
     return {x:rect.x+pos.x,y:rect.y+pos.y};
   });
   await p.touchscreen.tap(cart.x,cart.y);
   await shot('trade');await go('buy-goods');await back();
   assert.equal((await world()).bags.hero.copper,50);
   await go('buy-goods');await go('confirm');assert.equal((await world()).bags.hero.copper,25);
   await go('sell-goods');await go('confirm');assert.equal((await world()).bags.hero.copper,37);
   await go('back');await go('deliver');await go('confirm');await go('menu');await go('wait');await go('wait-30');
   assert.equal(await p.locator('[data-exp=shop]').count(),0);
   await p.touchscreen.tap(cart.x,cart.y);
   assert.equal(await p.locator('.e-sheet').count(),0);
   await go('home');await tap('#mara');await tap('#maraTally');assert.equal((await world()).trust,1);
   assert.equal(await p.locator('#maraTally').count(),0);
   console.log('PASS gate victory, timed cart, shop cancellation, purchase, buyback, delivery and report');
   await start(1824);
   await tap('#explore');await go('door');await shot('door');await go('enter');await arrive('bakery');
   assert.equal(await p.locator('[data-exp=box],[data-exp=shutter]').count(),0);
   await rotate('bakery');
   await go('counter');await arrive('bakery');assert.match((await world()).notes[0],/Floury/);
   await go('up');await go('stop');await arrive('bakery');
   await go('up');await p.reload();await arrive('loft');await rotate('loft');
   await go('shutter');await arrive('loft');await shot('open');
   assert((await world()).known);await go('box');await arrive('loft');await shot('loot');
   await go('loot-tally');await go('loot-coins');await go('back');await go('bag');await shot('bag');
   await go('give-tally');await back();assert.equal((await world()).tally,'hero');
   await go('give-tally');await go('confirm');assert.equal((await world()).tally,'ally');
   await back();await go('down');await arrive('bakery');await go('exit');await arrive('lane');
   const saved=await world();await p.reload();await arrive('lane');assert.deepEqual(await world(),saved);
   assert.equal(saved.bags.hero.copper,75);
   await tap('#explore');await go('enter');await go('up');await arrive('loft');
   assert((await world()).shutter);
   await go('shutter');await arrive('loft');await go('shutter');
   assert.equal((await read()).journal.filter(n=>n.includes('white stone')).length,1);
   await go('down');await arrive('bakery');await go('exit');await arrive('lane');
   await tap('#interact');await shot('routes');await tap('#questFight');await arrive('gate');
   assert.equal((await world()).clock,600);
   await rotate('gate');
   await go('return');await arrive('lane');await tap('#interact');await tap('#questBypass');
   const cell=async(q,r)=>{
     const [x,y]=await p.evaluate(([q,r])=>{const {x,y}=cam.xy(game.battle.cellAt(q,r));return [x,y]},[q,r]);
     await p.touchscreen.tap(x,y);
   };
   await cell(-2,0);await tap('#move');
   await p.waitForFunction(()=>game.battle?.current?.q===-2||Bell.state.battle?.current[0]===-2);
   await tap('#turn');await cell(0,2);await tap('#move');await tap('#return');await arrive('tower');
   await rotate('late');assert.equal(await p.locator('[data-exp=shop]').count(),0);
   await go('home');await tap('#mara');await tap('#maraTally');await back();
   assert.equal((await world()).tally,'ally');
   await tap('#maraTally');await tap('#confirmTally');
   assert.equal((await world()).tally,'mara');
   console.log('PASS 3D bakery, stairs, pending walk recovery, shutter, ownership, gate, quiet route and late handover');
   await start(7);await tap('#interact');await shot('check');await go('check-ally');await arrive('gate');
   assert.equal((await world()).checkedBy.actorId,'ally');
   await rotate('ford');await go('return');await tap('#interact');await tap('#questFight');await arrive('gate');
   assert.equal((await world()).events.filter(e=>e.what==='check').length,1);
   await go('engage');assert.equal((await read()).scene,'fight');
   console.log('PASS Survival check and formation handoff');
   assert.deepEqual(errors,[]);
 }catch(e){
   await shot('error');
   console.error(await p.locator('body').innerText());
   throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
