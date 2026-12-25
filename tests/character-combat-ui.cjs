// Offline touch test resuming legacy 0.9 duels. The initial random seed
// is fixed so the attack/health checks can compare exact results after reload.
const {chromium}=require('playwright');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const out=process.env.COMBAT_SHOTS;
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const resumeLegacyDuel=require('./legacy-duel.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let p;
 const errors=[];
 const traces={game:createHash('sha256').update(fs.readFileSync(path.resolve('ANDND-Play.html'))).digest('hex'),events:[]};
 async function checkpoint(title){
   const s=await get(),a=s.actors.hero,d=s.battle?.duel;
   traces.events.push({title,cls:a.cls,kit:a.kit,level:a.level,scene:s.scene,result:s.result,revision:s.revision,turn:s.battle?.turn,
     hp:a.hp,foe:s.foe,wind:a.wind,surge:a.surge,slots:a.slots,action:d?.action,bonus:d?.bonus,extra:d?.extra,
     aim:d?.aim?.id,castCounts:s.book.counts,rolls:d?.rolls??s.rolls,log:d?.log??s.log});
 }
 const shot=async name=>{
   if(!out)return;
   fs.mkdirSync(out,{recursive:true});
   await p.screenshot({path:path.join(out,'combat-'+name+'.png')});
 };
 const tap=id=>p.locator('#'+id).tap();
 const get=()=>p.evaluate(()=>Bell.state);
 const wait=fn=>p.waitForFunction(fn);
 const idle=()=>wait(()=>game.battle&&!game.battle.duel.phase&&!paused);
 async function load(cls){
   if(p)await p.close();
   p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844}});
   p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
   p.setDefaultTimeout(12000);
   await p.addInitScript(()=>{
     const random=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=308;return a}return random(a)};
   });
   await p.goto(url);
   if(cls==='fighter')await tap('pickFighter');
   else{
     await p.locator('.creation summary').tap();
     await p.locator('#omitSpell').selectOption('counterspell');
   }
   await tap('beginQuest');
   await tap('sheet');await p.locator('.character summary').first().tap();
   const kit=cls==='fighter'?'great':'wand';
   await p.locator('#kitChoice').selectOption(kit);
   assert.equal((await get()).actors.hero.kit,kit);
   await tap('close');
   await p.reload();await wait(()=>!!Bell.state);
   assert.equal((await get()).actors.hero.kit,kit);
   await tap('interact');await tap('accept');await tap('interact');await resumeLegacyDuel(p);await idle();
   assert.equal((await get()).actors.hero.cls,cls);
 }
 async function rotate(label){
   for(const [width,height] of [[320,568],[844,390],[390,844]]){
     await p.setViewportSize({width,height});
     await p.waitForFunction(([w,h])=>cam.w===w&&cam.h===h&&!dirty,[width,height]);
     const failures=await p.evaluate(()=>{
       const failures=[];
       for(const b of document.querySelectorAll('#hud button')){
         const r=b.getBoundingClientRect();
         if(!r.width)continue;
         if(r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||
            b.scrollWidth>b.clientWidth+1||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b)
           failures.push([b.id,r.toJSON()]);
       }
       return failures;
     });
     assert.deepEqual(failures,[],label+' unreachable controls at '+width);
     if(label==='fighter'||width===390)await shot(label+'-'+width);
   }
 }
 async function reload(){
   const s=await get();
   await p.reload();await idle();assert.deepEqual(await get(),s);
   assert.deepEqual(await p.evaluate(()=>WolfDuel.snapshot(game.battle)),s.battle);
 }
 async function confirmVictory(cls){
   await wait(()=>paused==='win');
   assert.equal((await get()).result,'victory');
   await checkpoint('Victory');await shot(cls+'-victory');
   await tap('return');await tap('interact');await tap('finish');
   const s=await get();
   assert.equal(s.story,3);assert(s.maraKnows);assert.deepEqual(s.milestone.eligible,['hero']);
   await checkpoint('Report delivered');
 }
 try{
   await load('fighter');
   assert.equal(await p.locator('#castList').count(),0);
   assert.match(await p.locator('.duelOrder').innerText(),/fighter/i);
   await rotate('fighter');
   await tap('strike');await tap('move');await idle();
   const base=await get();
   assert.equal(base.battle.budget,4);assert.equal(base.battle.duel.profile.ac,17);
   await tap('strike');await rotate('attack');await reload();
   await checkpoint('First attack preview');
   assert.match(await p.locator('#guide').innerText(),/2d6/);
   await tap('castCancel');assert.deepEqual((await get()).battle,base.battle);
   const [x,y]=await p.evaluate(()=>{const pos=cam.xy(game.battle.wolf);return [pos.x,pos.y]});
   await p.touchscreen.tap(x,y);
   await tap('castConfirm');await reload();
   await checkpoint('One attack remaining');
   let s=await get();
   assert.equal(s.foe,26);assert.equal(s.battle.duel.extra,1);
   await tap('strike');await tap('castConfirm');await idle();await reload();
   assert.equal((await get()).battle.duel.extra,0);
   assert(await p.locator('#strike').isDisabled());
   await tap('maneuvers');await shot('actions');await tap('surge');await rotate('surge');await reload();
   await tap('castConfirm');await idle();
   await checkpoint('Action Surge restored an action');
   s=await get();assert(s.battle.duel.action);assert.equal(s.actors.hero.surge,0);
   await tap('maneuvers');await tap('dash');
   await tap('turn');await idle();await reload();
   await checkpoint('After wolf bite');
   s=await get();assert.equal(s.hp,34);assert.equal(s.actors.hero.hp,34);
   await tap('maneuvers');await tap('wind');await rotate('wind');await tap('castConfirm');await reload();
   await checkpoint('After Second Wind');
   s=await get();assert.equal(s.hp,41);assert.equal(s.actors.hero.hp,41);assert.equal(s.actors.hero.wind,0);
   assert(!s.battle.duel.bonus);assert(s.battle.duel.action);
   await tap('pause');await tap('retreat');await tap('return');
   await tap('interact');await resumeLegacyDuel(p);await idle();await reload();
   assert.equal((await get()).battle.duel.surge,0);assert.equal((await get()).battle.duel.wind,0);
   assert.equal((await get()).hp,41);assert.equal((await get()).foe,26);
   await checkpoint('After withdrawal and re-entry');
   await tap('strike');await tap('move');await idle();
   for(let n=0;n<4;n++){
     await tap('strike');await tap('castConfirm');
     if(n<3)await idle();
     if(n===1){await tap('turn');await idle()}
   }
   await confirmVictory('fighter');
   assert((await get()).log.some(line=>line.includes('Critical')));
   console.log('PASS Fighter with equipped kit across 320×568, 844×390 and 390×844. Movement, target tap, cancel, two attacks, Surge, Dash, wolf bite, Second Wind, withdrawal and reload.');
   await load('wizard');
   assert.equal(await p.locator('#strike').count(),0);
   await rotate('wizard');
   await tap('castList');
   assert.equal(await p.locator('[data-id=counterspell]').count(),0);
   assert.equal(await p.locator('[data-id=scorching-ray]').count(),1);
   await p.locator('[data-do=filter]').tap();
   await p.getByRole('button',{name:'Level 2',exact:true}).tap();
   await p.locator('[data-do=apply]').tap();
   await p.locator('[data-do=sort]').tap();await p.locator('[data-order=often]').tap();
   await shot('prepared');
   await p.locator('[data-id=scorching-ray]').tap();await p.locator('[data-do=cast]').tap();
   await reload();await rotate('scorching');
   await checkpoint('Scorching Ray preview');
   s=await get();assert.equal(s.book.sort,'often');assert.deepEqual(s.book.filters.level,['Level 2']);
   assert.deepEqual(s.book.slots,[4,3,2]);assert.equal(s.battle.duel.profile.spellAttack,7);
   await tap('castConfirm');await idle();await reload();
   await checkpoint('After Scorching Ray');
   s=await get();assert.deepEqual(s.book.slots,[4,2,2]);assert.deepEqual(s.actors.hero.slots,s.book.slots);
   assert.equal(s.book.counts['scorching-ray'],1);
   assert.equal(s.battle.duel.rolls.filter(r=>r.sides===20).length,3);
   await tap('rolls');await shot('wizard-rolls');await tap('close');
   for(let n=0;n<2;n++){
     await tap('turn');await wait(()=>game.battle.duel.phase?.kind==='reaction'||!game.battle.duel.phase);
     if(await p.locator('#useShield').isVisible()){await tap('useShield');await idle()}
     await tap('castList');
     if(!n)await p.locator('[data-do=clear]').tap();
     await p.locator('[data-id=magic-missile]').tap();
     await p.getByRole('button',{name:'3rd level',exact:true}).tap();
     await p.locator('[data-do=cast]').tap();await tap('castConfirm');
     if(!n)await idle();
   }
   await confirmVictory('wizard');
   assert.deepEqual((await get()).actors.hero.slots,[3,2,0]);
   assert.deepEqual(errors,[]);
   if(out)fs.writeFileSync(path.join(out,'combat-traces.json'),JSON.stringify(traces,null,2)+'\n');
   console.log('PASS Both classes reached victory and delivered their report using the same Bell Lane quest. HTML',traces.game);
   console.log('PASS Wizard preparation, kit, hidden unprepared spell, filter, usage sort, preview, three rolls, exactly one slot charge and reload.');
 }catch(e){
   if(p){await shot('failure');console.error((await p.locator('body').innerText()).slice(-1100))}
   throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
