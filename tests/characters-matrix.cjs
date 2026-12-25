// Compare the player-visible sheet to independently worked examples in the rule record.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const resumeLegacyDuel=require('./legacy-duel.cjs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const cls of ['wizard','fighter']){
   const p=await b.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:320,height:568}});
   p.setDefaultTimeout(15000);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const tap=id=>p.locator('#'+id).tap();
   const read=()=>p.evaluate(()=>Bell.state);
   const wait=()=>p.waitForFunction(()=>document.getElementById('opening').hidden);
   const wizard=cls==='wizard', bonus=wizard?5:1;
   const totals=wizard?['32 / 32','12','+6','14']:['44 / 44','19','+7','1d8+4'];
   const mods=wizard?['−1','+2','+2','+3','+2','+1']:['+4','+2','+2','−1','+1','+0'];
   const sheet=async locked=>{
     const before=await read();await tap('sheet');
     const fields=await p.locator('.charStats b').allTextContents();
     assert.deepEqual(fields,totals);
     assert.deepEqual(await p.locator('.scoreGrid em').allTextContents(),mods);
     await p.locator('summary').filter({hasText:'Skills'}).tap();
     const val=await p.locator('.skillValue').filter({hasText:'Insight'}).locator('b').innerText();
     assert.equal(val,'+'+bonus);
     assert.throws(()=>assert.equal(val,'+'+(bonus+1)),assert.AssertionError);
     for(const [width,height] of [[390,844],[844,390],[320,568]]){
       await p.setViewportSize({width,height});
       await p.waitForFunction(([w,h])=>cam.w===w&&cam.h===h&&!dirty,[width,height]);
       await p.locator('.skillValue').last().scrollIntoViewIfNeeded();
       if(locked)assert.equal(await p.locator('#kitChoice,#membership,#rest,#levelUp,#invite').count(),0);
       assert.deepEqual(await p.locator('.charStats b').allTextContents(),totals);
     }
     await p.evaluate(()=>window.briarBack());
     assert.deepEqual(await read(),before);
   };
   await p.goto(url);await wait();
   if(!wizard)await tap('pickFighter');
   // Dispatch the stale second confirmation after the first click has removed the creator.
   await p.evaluate(()=>{const btn=document.getElementById('beginQuest');btn.click();btn.click()});
   const start=await read();
   assert.equal(start.revision,0);assert.equal(start.actors.hero.cls,cls);
   await tap('meetAlly');await p.reload();await wait();assert.deepEqual(await read(),start);
   await sheet(false);
   await tap('interact');assert.match(await p.locator('#insight').innerText(),new RegExp('Insight [＋+]'+bonus));
   await tap('insight');const r=(await read()).insight;
   assert.equal(r.total,r.die+bonus);
   await tap('accept');await tap('journal');
   assert.match(await p.locator('.bellHistory').innerText(),new RegExp('Insight '+r.die+' [＋+]'+bonus+' = '+r.total));
   await tap('close');await tap('interact');await resumeLegacyDuel(p);
   await tap(wizard?'castList':'strike');
   if(wizard){await p.locator('[data-id=magic-missile]').tap();await p.locator('[data-do=cast]').tap()}
   else{await tap('move');await p.waitForFunction(()=>!game.battle.duel.phase);await tap('strike')}
   const s=await read();
   assert.equal(s.battle.duel.aim.id,wizard?'magic-missile':'strike');
   await sheet(true);await p.reload();await wait();
   assert.deepEqual(await read(),s);
   await tap('castCancel');assert.deepEqual((await read()).actors,s.actors);
   assert.deepEqual(errors,[]);
   console.log('PASS',cls,totals,mods,'Insight',bonus,'both sheets, journal, rotation, attack preview and reload. Deliberate +1 mismatch detected.');
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
