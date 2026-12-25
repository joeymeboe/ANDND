// Touch the app as shipped, including its shelf and existing saves. Only the
// new play's world seed is fixed. Every state transition comes through the UI.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const {createHash}=require('node:crypto'),{readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const file=path.resolve('ANDND-Play.html');
const digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
(async()=>{
 const start=digest();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[390,844],[320,568]]){
     const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
     const errors=[];
     p.on('pageerror',e=>errors.push(e.message));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(12000);
     await p.addInitScript(()=>{
       const draw=crypto.getRandomValues.bind(crypto);
       crypto.getRandomValues=a=>{
         if(a instanceof Uint32Array&&a.length===1){a[0]=3;return a}
         return draw(a);
       };
     });
     const tap=async selector=>{await p.locator(selector).first().tap();assert.deepEqual(errors,[])};
     const tactic=id=>tap('[data-tac="'+id+'"]'),square=id=>tap('[data-sq="'+id+'"]');
     const state=()=>p.evaluate(()=>AreaUI.vault.current.board);
     const legacy=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
     const pending=()=>p.waitForFunction(()=>AreaUI.vault.current?.board?.battle?.pending?.kind==='shield');
     const target=()=>tap('.t-field .sq-cell[data-unit=guardian]');
     await p.goto(pathToFileURL(file).href);
     await tap('#beginQuest');await tap('#pause');await tap('#adventures');
     const saved=await legacy();
     await tap('#beacon');await p.waitForSelector('.sq-root');
     assert.equal((await state()).startSeed,3);
     await square('engage');await pending();
     const interrupted=await state();
     await p.reload();await pending();assert.deepEqual(await state(),interrupted);
     await tactic('accept');
     const accepted=await state();
     assert.equal(accepted.actors.hero.slots[0],interrupted.actors.hero.slots[0]-1);
     assert.equal(accepted.battle.active,'ally');
     await tactic('pause');await tactic('choose-withdraw');await tactic('confirm');
     const left=await state();
     assert.equal(left.outcome,'withdrawal');
     await square('engage');await p.waitForFunction(()=>AreaUI.vault.current.board.battle.active==='hero');
     const joined=await state();
     assert.deepEqual(joined.actors,left.actors);
     await tactic('spells');await tap('[data-do=spell][data-id=magic-missile]');
     await tap('[data-do=cast]');await target();
     const aimed=await state();
     assert.equal(aimed.battle.aim.action,'magic-missile');
     assert.deepEqual(aimed.battle.aim.targets,['guardian']);
     await p.reload();await p.waitForSelector('[data-tac=confirm]');
     assert.deepEqual(await state(),aimed);
     await tactic('confirm');
     assert.equal((await state()).actors.hero.slots[0],accepted.actors.hero.slots[0]-1);
     await tactic('end');
     assert.equal((await state()).battle.active,'ally');
     for(let i=0;i<2;i++){await tactic('strike');await target();await tactic('confirm')}
     await p.waitForSelector('.sq-root');
     const won=await state();
     assert.equal(won.outcome,'victory');
     assert.deepEqual(won.effects.map(x=>x.outcome),['withdrawal','victory']);
     await square('exit');await p.waitForSelector('#areaBoard');await p.reload();
     await p.waitForSelector('#areaBoard');await tap('#areaBoard');await p.waitForSelector('.sq-root');
     assert.deepEqual(await state(),won);
     assert.equal(await p.locator('[data-sq=engage],.sq-cell[data-unit=guardian]').count(),0);
     assert.deepEqual(await legacy(),saved);assert.deepEqual(errors,[]);
     console.log('PASS',width+'×'+height,'offline shelf, reload Shield, withdraw, re-enter, reload aimed spell, both ally attacks, victory, return and unchanged prior save.');
     await p.close();
   }
   assert.equal(start,digest());console.log('HTML SHA-256',start);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
