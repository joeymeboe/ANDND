// Touch the actual offline build. No external account, storage or live play.
'use strict';
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({viewport:{width:360,height:780},offline:true,isMobile:true,hasTouch:true});
   page.setDefaultTimeout(6500);
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   page.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('unexpected request')});
   const element=x=>page.locator(x);
   const tap=async x=>{await element(x).tap();assert.deepEqual(errors,[])};
   const open=async()=>{
     await element('#opening').waitFor({state:'hidden'});
     if(await element('#areaLane').isVisible())await tap('#areaLane');
   };
   const go=k=>tap('[data-exp="'+k+'"]');
   const state=()=>page.evaluate(()=>Bell.state);
   await page.goto(pathToFileURL(path.resolve(process.env.PARTY_HTML||'ANDND-Play.html')).href);
   await open();
   await tap('#pickFighter');await element('#heroName').fill('Flynn');
   await tap('.creation summary');await tap('#saveBuildDraft');
   assert.match(await element('#buildDraftNote').innerText(),/saved on this device/);
   assert(!await state());
   await page.reload();await open();await tap('.creation summary');
   await tap('#loadBuildDraft');await tap('#loadBuildDraft');
   assert.equal(await element('#heroName').inputValue(),'Flynn');assert(!await state());
   await tap('#beginQuest');await tap('#sheet');await tap('#invite');
   await tap('.invitation summary');
   await element('#allyKit').selectOption('wand');
   await element('#allyBackground').selectOption('Scholar');
   await element('#allyScores').selectOption('1');await tap('#recruit');
   const {ally}= (await state()).actors;
   assert.deepEqual([ally.kit,ally.hp,ally.background],['wand',37,'Scholar']);
   await tap('#viewAlly');await tap('#membership');await tap('#membership');
   assert.deepEqual((await state()).actors.ally,ally);
   await tap('#viewHero');await tap('#openBag');await go('give-copper');
   await element('#exchangeQuantity').fill('51');
   assert(await element('[data-exp=confirm]').isDisabled());
   await element('#exchangeQuantity').fill('11');
   assert.match(await element('#exchangeNote').innerText(),/11 × Copper/);
   await go('cancel');assert.equal((await state()).world.bags.hero.copper,50);
   await go('give-copper');await element('#exchangeQuantity').fill('11');await go('confirm');
   assert.equal((await state()).world.bags.ally.copper,11);
   await go('back');assert.equal(await element('#viewHero').getAttribute('aria-pressed'),'true');
   await tap('#rest');await tap('#longRest');await tap('#cancelRest');
   assert.equal((await state()).world.clock,0);
   await tap('#shortRest');await tap('#takeShort');await tap('#close');
   const before=await state();
   assert.equal(before.world.clock,3600);
   await page.reload();await open();assert.deepEqual(await state(),before);
   assert.deepEqual(errors,[]);
   console.log('PASS 360×780 draft save and recovery, customized companion, wait and rejoin, quantity limits, cancel, partial transfer, Back, cancel and rest, exact reload.');
   await tap('#explore');await go('enter');await go('up');await go('box');
   await go('store-copper');await element('#exchangeQuantity').fill('3');await go('confirm');
   assert.equal((await state()).world.stash.copper,3);
   await go('select-ally');await go('retrieve-copper');await element('#exchangeQuantity').fill('3');await go('confirm');
   const after=await state();
   assert.equal(after.world.bags.ally.copper,14);assert.equal(after.world.stash.copper,0);
   assert.deepEqual(errors,[]);
   console.log('PASS loft chest store and retrieve by the chosen member without touching quest items.');
   // Put a wounded public actor in this blank browser profile without grinding
   // another battle. All subsequent changes use the game's real interface.
   await page.evaluate(()=>{
     const checkpoint=BellSave.load(localStorage),s=JSON.parse(JSON.stringify(checkpoint.state));
     s.actors.ally.hp-=1;s.revision++;
     BellSave.save(localStorage,checkpoint,s);
   });
   await page.reload();await open();
   await go('bag');await go('select-ally');await go('drink-potions');await go('cancel');
   assert.equal((await state()).actors.ally.potions,1);
   await go('drink-potions');await go('confirm');
   const healed=await state();
   assert.deepEqual([healed.actors.ally.hp,healed.actors.ally.potions,healed.actors.hero.potions],[37,0,1]);
   assert.deepEqual(errors,[]);
   console.log('PASS cancelled and committed healing from an ally bag. One potion used, one HP recovered, hero supply untouched.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
