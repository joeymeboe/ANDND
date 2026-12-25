'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {area}=require('./room-layout.cjs');
const {Area}=require('../campaign/game-runtime.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[320,568],[844,390]]){
     const page=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width,height}});
     page.setDefaultTimeout(8000);
     const errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.addInitScript(()=>localStorage.setItem('andnd.square.stick','1'));
     const touch=id=>page.locator('#'+id).tap();
     const label=text=>page.locator('.ar-list button').filter({hasText:text}).tap();
     const state=()=>page.evaluate(()=>AreaUI.vault.current.play);
     const wait=async place=>page.waitForFunction(place=>AreaUI.vault.current.play.at.hero===place&&!!Atlas.current,place);
     const point=async (target='')=>page.evaluate(target=>{
       const {surface:s,host}=Atlas.current,b=host.getBoundingClientRect();
       const t=target?s.targets.find(t=>t.label.includes(target)):s.xy({q:1,r:1});
       const p=s.cam.xy(t,target?t.height*.55:0);
       return [b.left+p.x,b.top+p.y];
     },target);
     const model=async name=>page.touchscreen.tap(...await point(name));
     try{
       await page.goto(pathToFileURL('ANDND-Play.html').href);
       await touch('adventures');
       const pick=page.waitForEvent('filechooser');
       await touch('areaImport');
       await (await pick).setFiles({name:'trial.andnd',mimeType:'application/json',buffer:Buffer.from(Area.canonical(area))});
       await touch('acceptArea');await wait('north.start');
       assert.equal(await page.locator('.atlas-room canvas').count(),1);
       assert.equal(await page.locator('#joystick:visible,.sq-pad').count(),0);
       assert.equal(await page.evaluate(()=>Atlas.current.surface.targets.length),1);
       assert.doesNotMatch(await page.locator('#areaRoot').innerText(),/Cross the bridge|Walking/i);
       const before=await point('Stairs up');
       await page.mouse.move(...before);await page.mouse.down();
       await page.mouse.move(before[0]+44,before[1],{steps:4});await page.mouse.up();
       assert.equal((await state()).revision,0);
       await page.locator('.b3-reset').tap();
       await model('Stairs up');
       await page.getByRole('button',{name:'Stop',exact:true}).tap();
       assert.equal((await state()).revision,0);assert.deepEqual(await point('Stairs up'),before);
       await model('');
       await page.waitForFunction(()=>AreaUI.vault.current.play.revision===1);
       assert.deepEqual((await state()).positions.hero,{q:1,r:1});
       const after=await point('Stairs up');
       assert(Math.hypot(after[0]-before[0],after[1]-before[1])<=.5);
       const arrival=()=>page.evaluate(()=>{
         const s=AreaUI.vault.current.play;
         return {positions:s.positions,at:s.at,elapsed:s.elapsed,owners:s.owners,
           exits:Atlas.current.surface.targets.map(t=>t.label)};
       });
       await model('Stairs up');await wait('north.loft');
       const landed=await arrival();
       await label('Stairs down');await wait('north.start');
       assert.equal((await state()).revision,3);
       await label('Stairs up');await wait('north.loft');
       assert.deepEqual(await arrival(),landed);
       await model('Stairs down');await wait('north.start');
       assert.equal((await state()).revision,5);
       console.log('PASS',width,'identical outgoing label and model landing, fare, seconds and return choices, both reverse controls');
       const switchRole=async id=>{
         await touch('actor-'+id);
         await page.waitForFunction(id=>AreaUI.vault.current.play.actor===id&&!!Atlas.current,id);
       };
       for(const role of ['hero','ally']){
         if(role!==(await state()).actor)await switchRole(role);
         const old=await state();
         await touch('areaAsk');await page.locator('#areaText').waitFor();
         assert.doesNotMatch(await page.locator('#areaRoot').innerText(),/Cross the bridge|south\.start/);
         await touch('areaBack');await wait('north.start');
         assert.deepEqual(await state(),old);
       }
       const allyAt=id=>page.waitForFunction(id=>AreaUI.vault.current.play.at.ally===id&&!!Atlas.current,id);
       await model('Stairs up');await allyAt('north.loft');
       const allyLanding=await arrival();
       assert.equal(allyLanding.at.hero,'north.start');
       await label('Stairs down');await allyAt('north.start');
       await label('Stairs up');await allyAt('north.loft');
       assert.deepEqual(await arrival(),allyLanding);
       await model('Stairs down');await allyAt('north.start');
       await switchRole('hero');
       console.log('PASS both travelers, same model and label arrivals, other traveler stayed in place, no concealed suggestion or history change on Back.');
       await label('Check the board');await touch('areaGroup');
       await label('Cross the bridge');
       await page.waitForFunction(()=>!!AreaUI.vault.current.play.pending);
       await touch('choice-1');
       assert.equal((await state()).elapsed,0);
       await label('Cross the bridge');
       await page.waitForFunction(()=>!!AreaUI.vault.current.play.pending);
       await touch('choice-0');
       assert.equal((await state()).elapsed,60);assert.equal(await page.locator('.atlas-room').count(),0);
       await page.reload();
       // Standalone browser defaults to the street. Reopen the isolated book.
       if(!await page.evaluate(()=>AreaUI.visible())){await touch('adventures');await touch('resume-0')}
       await label('Continue');await wait('south.start');
       assert.equal((await state()).elapsed,120);
       await label('Cross back');await page.waitForFunction(()=>!!AreaUI.vault.current.play.pending);
       await touch('choice-0');await wait('north.start');
       assert.equal((await state()).elapsed,240);
       assert.deepEqual(errors,[]);
       console.log('PASS',width+'×'+height,'3D import, suppressed swipe, Stop, stationary scenery, object out and label back, hidden gate, grouped interrupted journey and cold return');
     }catch(e){console.error(errors,await page.locator('#areaRoot').innerText());throw e}
     await page.close();
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
