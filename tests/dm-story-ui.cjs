'use strict';
// Disposable public saves only. No actual campaign data enters the trace.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[320,568],[844,390]]){
     const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
     p.setDefaultTimeout(20000);
     const problems=[],logs=[];
     p.on('pageerror',e=>problems.push(e.message));
     p.on('console',m=>logs.push(m.text()));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))problems.push(r.url())});
     const tap=id=>p.locator('#'+id).tap();
     const go=name=>p.locator('#areaRoot').getByRole('button',{name,exact:true}).tap();
     const screen=name=>p.waitForFunction(n=>AreaUI.screen===n,name);
     const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
     const visible=async()=>[await p.locator('#areaRoot').innerHTML(),await p.locator('#areaRoot').ariaSnapshot(),
         await p.title(),...logs].join(' ');
     const cold=async name=>{await p.reload();await screen(name)};
     const speak=async phrase=>{await tap('areaAsk');await p.locator('#areaText').fill(phrase);await tap('sendDM')};
     const nothing=s=>{assert.equal(s.tick,0);assert.equal(s.rolls.length,0)};
     await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);await tap('beginQuest');await tap('pause');await tap('adventures');await tap('ferry');
     await speak('Can I climb?');const first=await state();nothing(first);assert.equal(first.pending,null);
     const promise='I promise Tess to bring the blue crocus.';
     await speak(promise);await cold('read');assert.equal((await state()).pending.action.text,promise);
     await tap('choice-0');await cold('read');
     await tap('areaAsk');await tap('recall');assert((await visible()).includes(promise));
     await tap('actor-ally');await cold('read');const leak=/crocus|promise Tess|recall|blue flower|blue bloom/i;
     assert(!leak.test(await visible()));await tap('areaAsk');assert(!leak.test(await visible()));
     await p.locator('#areaText').fill('What did I say to Tess?');await tap('sendDM');
     await tap('areaJournal');assert(!leak.test(await visible()));
     await tap('areaBack');await tap('actor-hero');
     await go('Take brass token');await go('Show brass token to Tess');
     await speak('I climb');await cold('read');const before=await state();nothing(before);
     await tap('choice-0');const up=await state();assert.equal(up.at.hero,'place.loft');
     await go('Climb down');await cold('read');const down=await state();assert.equal(down.at.hero,'place.pier');
     await tap('areaAsk');await go('Climb the ladder');await cold('read');
     assert.deepEqual((await state()).pending,before.pending);
     const pass='synthetic recovery only';
     const backup=await p.evaluate(pass=>AreaStore.backup(AreaUI.vault.current,pass),pass);
     await tap('choice-0');const second=await state();nothing(second);
     assert.equal(up.history.at(-1).line,second.history.at(-1).line);
     assert.deepEqual(up.at,second.at);
     await tap('areaMenu');await tap('areaHome');
     const picker=p.waitForEvent('filechooser');await tap('areaRestore');
     await (await picker).setFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(backup)});
     await screen('restore');await p.locator('#areaPass').fill(pass);await tap('areaCrypt');await screen('read');
     const restored=await state();assert.notEqual(second.play,restored.play);
     assert.deepEqual(restored.pending,before.pending);
     await tap('choice-1');await cold('read');
     assert.deepEqual(await p.evaluate(()=>AreaUI.vault.data.slots[0].play),second);
     assert.equal((await state()).at.hero,'place.pier');
     assert.deepEqual(problems,[]);assert(!leak.test(logs.join(' ')));
     console.log('PASS',width+'×'+height,'question → promise → witnessed recall → switch → private journal → typed crossing → direct return → suggestion → cold backup branch');
     console.log('PASS',width,'hidden marker absent on screen, in accessible names, suggestions, title and console. Same confirmed reply. Zero ticks or dice. Original play retained.');
     await p.close();
   }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
