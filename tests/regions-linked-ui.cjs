// Import and revisit two identically named keepers in an offline test context.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {raw,area}=require('./regions-linked-fixture.cjs');
const file='ANDND-Play.html',digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
(async()=>{
 const before=digest();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[320,568],[844,390]]){
     const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
     const errors=[];
     p.on('pageerror',e=>errors.push(e.message));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(10000);
     const root=p.locator('#areaRoot');
     const tap=id=>p.locator('#'+id).tap();
     const label=name=>root.getByRole('button',{name,exact:true}).tap();
     const cold=async()=>{await p.reload();await p.waitForFunction(()=>AreaUI.screen==='read')};
     const input=async text=>{
       await tap('areaAsk');await p.locator('#areaText').fill(text);await tap('sendDM');
     };
     const load=async()=>{
       const pick=p.waitForEvent('filechooser');
       await tap('areaImport');
       await (await pick).setFiles({name:'river.json',mimeType:'application/json',buffer:Buffer.from(raw)});
       await p.waitForSelector('#acceptArea');
     };
     try{
       await p.goto(pathToFileURL(file).href);await tap('beginQuest');await tap('pause');await tap('adventures');
       await tap('ferry');await label('Take brass token');
       const prior=await p.evaluate(()=>AreaUI.vault.current);
       await tap('areaMenu');await tap('areaHome');
       await load();await tap('areaCancel');
       assert.equal(await p.evaluate(()=>AreaUI.vault.data.slots.length),1);
       await load();await tap('acceptArea');await p.waitForSelector('#areaMenu');
       assert.equal(await p.evaluate(()=>AreaUI.vault.current.area.digest),area.digest);
       assert.doesNotMatch(await root.ariaSnapshot(),/spillway|brass crank|button "Cross the river"/i);
       await label('Talk to Ivo');await label('Take old iron key');
       await input('I promise Ivo to mend the punt.');await tap('choice-0');
       await tap('areaGroup');await label('Cross the river');await cold();
       assert.deepEqual(await p.evaluate(()=>AreaUI.vault.current.play.at),{hero:'gate.quay',ally:'gate.quay'});
       assert.doesNotMatch(await root.ariaSnapshot(),/Show old iron key|mend the punt|spillway/);
       await label('Talk to Ivo');assert.match(await root.innerText(),/brass crank/);
       await input('I promise Ivo I will return.');await tap('choice-0');
       await label('Return to the steps');await cold();
       await input('What did I promise Ivo?');assert.match(await root.innerText(),/mend the punt/);
       await label('Cross the river');await input('What did I promise Ivo?');
       assert.match(await root.innerText(),/I promise Ivo I will return/);
       await tap('actor-ally');assert.doesNotMatch(await root.ariaSnapshot(),/promise Ivo|mend the punt/);
       await tap('areaBoard');await p.waitForSelector('[data-sq=engage]');
       assert.equal(await p.evaluate(()=>AreaUI.vault.current.board.selected),'ally');
       await p.locator('.sq-tools [data-sq=exit]').tap();await cold();
       assert.deepEqual(await p.evaluate(()=>AreaUI.vault.data.slots[0]),prior);
       assert.deepEqual(errors,[]);
       console.log('PASS',width+'×'+height,'import cancellation, three crossings, two keepers, same-name keys, promises, leader, earlier slot and reload');
     }catch(e){console.error(errors,await root.innerText());throw e}
     await p.close();
   }
   assert.equal(digest(),before);console.log('Game SHA-256',before);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
