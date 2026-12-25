// A scripted roll stream supplements the random-roll touch test. Both use
// the actual board, controls and animation loop in the built game.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(12000);
 const tap=sel=>p.locator(sel).tap();
 const wait=fn=>p.waitForFunction(fn);
 const idle=()=>wait(()=>game.battle&&!game.battle.duel.phase&&!game.steps.length&&!dirty);
 const pick=async id=>{await tap('#castList');await tap('[data-id="'+id+'"]');await tap('[data-do=cast]')};
 const cell=async(q,r)=>{
   const {x,y}=await p.evaluate(([q,r])=>cam.xy(game.battle.cellAt(q,r)),[q,r]);await p.touchscreen.tap(x,y);
 };
 const shot=async name=>{
   if(!process.env.WOLF_SHOTS)return;
   fs.mkdirSync(process.env.WOLF_SHOTS,{recursive:true});
   await p.screenshot({path:path.join(process.env.WOLF_SHOTS,name+'.png')});
 };
 await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
 await tap('#combat');await idle();
 for(const [width,height] of [[320,568],[360,740],[568,320],[844,390],[390,844]]){
   await p.setViewportSize({width,height});
   await p.waitForFunction(([w,h])=>cam.w===w&&cam.h===h&&!dirty,[width,height]);
   const problems=await p.evaluate(()=>{
     const problems=[];
     for(const c of game.battle.cells){
       const {x,y}=cam.xy(c);
       if(document.elementFromPoint(x,y)!==canvas)problems.push('blocked '+c.q+','+c.r);
     }
     for(const btn of hud.querySelectorAll('button')){
       const r=btn.getBoundingClientRect();if(!r.width)continue;
       if(r.x<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top<0||btn.scrollWidth>btn.clientWidth+1)problems.push(btn.id);
     }
     return problems;
   });
   assert.deepEqual(problems,[],width+' px: '+problems.join(' '));
 }
 // A 9 on d20 hits AC 12 but not AC 17.
 await p.evaluate(()=>{Math.random=()=>.41});
 await tap('#turn');await wait(()=>game.battle.duel.phase?.kind==='reaction');
 await shot('shield');await tap('#useShield');await idle();
 assert.deepEqual(await p.evaluate(()=>[game.battle.duel.hp,game.battle.duel.book.slots[0]]),[32,3]);
 await cell(0,-3);
 assert.match(await p.locator('#guide').textContent(),/risks a bite/);
 await tap('#move');await wait(()=>game.battle.duel.phase?.kind==='reaction');
 assert.equal(await p.evaluate(()=>game.battle.budget),6);
 await tap('#useShield');await idle();
 assert.deepEqual(await p.evaluate(()=>[game.battle.current.r,game.battle.budget,game.battle.duel.book.counts.shield]),[-3,5,2]);
 await tap('#pause');await tap('#retry');await idle();
 await pick('fireball');await cell(0,1);
 assert.match(await p.locator('#guide').textContent(),/You are in the blast/);
 await shot('blast');await p.evaluate(()=>window.briarBack());
 assert.equal(await p.evaluate(()=>game.battle.duel.aim),null);
 // The top edge can catch the wolf while excluding the caster.
 await p.evaluate(()=>{Math.random=()=>.99});
 await pick('fireball');await cell(0,3);await tap('#castConfirm');await idle();
 assert.deepEqual(await p.evaluate(()=>[game.battle.duel.hp,game.battle.duel.foe]),[32,13]);
 await tap('#turn');await idle(); // critical bite. Shield cannot stop it.
 await pick('magic-missile');await tap('#castConfirm');
 await p.locator('.result').waitFor();
 assert.match(await p.locator('.result').textContent(),/wolf retreats/);
 await shot('victory');await tap('#wolfAgain');await idle();
 await tap('#turn');await idle();await tap('#turn');await p.locator('.result').waitFor();
 assert.match(await p.locator('.result').textContent(),/You yield/);
 await tap('#return');assert(await p.locator('#combat').isVisible());
 assert.deepEqual(errors,[]);
 console.log('PASS phone sizes, Shield, opportunity interrupt, blast warning, cancellation, victory, retry and defeat');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
