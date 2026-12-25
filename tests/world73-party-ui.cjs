'use strict';
// Disposable origin, blocked network. Only a pre-upgrade packaged document
// and the current in-memory production build are read from the workspace.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{install}=require('./room-journey.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'private/world73/party');
const receipt=path.join(root,'evidence/production/world73/party/browser.json');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const pack='pool-road-preview',prefix='andnd.adventure.1.'+pack+'.run.1.';
async function main(){
 fs.mkdirSync(dir,{recursive:true});
 const report={},errors=[],build=require('../game/build.cjs').assemble();
 let html=build;
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(6500);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,300))});
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);
 await p.addInitScript(()=>{
   const rng=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=39,a):rng(a);
 });
 const tap=sel=>p.locator(sel).first().tap(),session=id=>tap('#session-'+id);
 const cmd=id=>tap('[data-command="'+id+'"]:visible'),hud=k=>tap('[data-oh="'+k+'"]:visible');
 const snapshot=()=>p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>k.startsWith(prefix)&&!k.endsWith('previous'))?.[1],prefix);
 const state=async()=>JSON.parse(JSON.parse(await snapshot()).world.expected);
 const map=async()=>{await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');await p.waitForFunction(()=>!!roomJourney.lens())};
 const shot=name=>p.screenshot({path:path.join(dir,name+'.png')});
 const resume=async()=>{await p.reload();await session('catalog-'+pack);await tap('[id^="session-expedition-resume-"]');await map()};
 try{
   await p.goto(url);
   report.rosters=await p.evaluate(()=>{
     const K=Characters.house43.creator;
     return Object.keys(K.classes).map(cls=>{
       const party=ExpeditionUI65.profiles({...K.defaults(cls),ally:K.defaults(cls==='wizard'?'fighter':'wizard')});
       const run=Adventure65.start({party,seed:40});
       const restored=Adventure65.restore(Adventure65.save(run));
       if(restored.actors[0].cls!==cls)throw Error('Roster mismatch '+cls);
       return cls;
     });
   });
   assert.equal(report.rosters.length,15);
   await session('catalog-'+pack);await session('expedition-build');
   await session('mystic');await session('switch-ally');await p.selectOption('#session-class','pugilist');
   await session('preview');await session('model-hero');await p.selectOption('#hero-appearance','wizard');await tap('#hero-apply');
   await session('optional-rules');
   await session('rules-value-triplePsi');await session('rules-value-tripleMoxie');await session('rules-apply');
   await session('expedition-start');
   await session('expedition-levels-ally');
   for(let level=2;level<=5;level++){
     if(level===3)await p.selectOption('#session-growth-subclass-0','sweet-science');
     await session('growth-review');await session('growth-confirm');
   }
   await p.waitForSelector('#session-expedition-enter');
   await shot('builder');
   await session('expedition-enter');await map();
   const initial=await state(),[a,b]=initial.actors;
   assert.equal(a.resources.psi,81);assert.equal(b.resources.moxie,9);assert.equal(b.sheet.subclass,'sweet-science');
   assert.equal(a.sheet.advances.length,4);assert.equal(b.sheet.advances.length,4);
   await shot('village');
   await tap('.oh-portrait[data-index="1"]:visible');
   await p.getByText('Character sheet',{exact:true}).first().tap();
   await p.waitForSelector('.world-panel');assert.match(await p.locator('.world-panel').innerText(),/Sweet Science/);
   await shot('companion');await tap('.world-panel button');
   await tap('.oh-portrait[data-index="1"]:visible');await cmd('switch:ally');await map();
   const switched=await state();
   assert.equal(switched.active,'ally');assert.deepEqual(switched.actors.map(x=>x.at),initial.actors.map(x=>x.at));
   await hud('bag');
   const gift=p.locator('.world-panel button[data-command^="give:"]').first();
   const id=(await gift.getAttribute('data-command')).slice(5);
   await gift.tap();await map();
   const changed=await state();
   assert(changed.actors[0].sheet.inventory.some(i=>i.id===id&&i.owner==='hero'));
   assert(!changed.actors[1].sheet.inventory.some(i=>i.id===id));
   const before=await snapshot();await resume();assert.equal(await snapshot(),before);
   assert.deepEqual(await state(),changed);
   report.custom={classes:[a.cls,b.cls],psi:a.resources.psi,moxie:b.resources.moxie,subclass:b.sheet.subclass,
     transfer:true,switchPosition:true,resumeExact:true,renderer:'orbit'};
   console.log(report.custom);
   await p.evaluate(prefix=>{const k=Object.keys(localStorage).find(k=>k.startsWith(prefix)&&!k.endsWith('previous'));localStorage[k]='{'},prefix);
   await resume();await p.locator('.world-panel').filter({hasText:'Recovered save'}).waitFor();
   await tap('.world-panel button');await tap('.oh-portrait[data-index="1"]:visible');await cmd('switch:hero');await map();
   const recovered=await state();assert.deepEqual(recovered.actors,switched.actors);assert.equal(recovered.active,'hero');
   report.recovered=true;
   const beforeUpgrade=fs.readFileSync(path.join(root,'private/world73/baseline/0.152.html'),'utf8');
   const mine=()=>p.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('andnd.expedition65.run.1.')&&!k.endsWith('previous'))?.[1]);
   const newOrigin=async input=>{html=input;await p.evaluate(()=>localStorage.clear());await p.reload()};
   const target=async id=>{
     await tap('.ch-main:visible');
     const choice='[data-world-offers*="'+id+'"]:visible';
     await tap(choice);
     if(await p.locator('.ch-specific '+choice).count())await tap('.ch-specific '+choice);
     await tap('.ch-recipient[data-command="'+id+'"]:visible');await map();
   };
   await newOrigin(beforeUpgrade);
   await session('catalog-'+pack);await session('expedition-build');await session('mystic');await session('preview');
   await session('expedition-start');await session('expedition-enter');await map();
   await hud('all');await cmd('arrival');await map();
   const old=await snapshot();assert(JSON.parse(old).world.commands.includes('arrival'));
   html=build;await resume();assert.equal(await snapshot(),old);
   report.previousPack={version:'0.152',custom:true,exact:true};
   await newOrigin(beforeUpgrade);
   await session('mine');await session('mine-build');await session('wizard');await session('preview');
   await session('mine-start');await session('mine-enter');await map();
   await cmd('charge');await map();await target('missile:goblin1');
   const legacy=await mine();assert(JSON.parse(legacy).world.commands.includes('missile:goblin1'));
   html=build;await p.reload();await session('mine');await tap('[id^="session-mine-resume-"]');await map();
   assert.equal(await mine(),legacy);report.previousMine={version:'0.152',custom:true,combat:'Magic Missile',exact:true};
   await newOrigin(build);
   await session('mine');await session('mine-build');await session('mystic');await session('switch-ally');
   await p.selectOption('#session-class','pugilist');await session('preview');await session('mine-start');await session('mine-enter');await map();
   const camera=()=>p.evaluate(()=>roomJourney.lens().slice(0,3));
   const initialLens=await camera(),mineState=async()=>JSON.parse(JSON.parse(await mine()).world.expected);
   const seats=async()=>(await mineState()).actors.slice(0,2).map(a=>a.at);
   const initialSeats=await seats();
   await cmd('charge');await map();assert.deepEqual(await camera(),initialLens);assert.deepEqual(await seats(),initialSeats);
   await target('psi:blast:2:goblin1');
   assert.equal((await mineState()).actors[0].resources.psi,25);
   await tap('.ch-end:visible');await map();assert.equal((await mineState()).active,'ally');
   await tap('.ch-main:visible');await cmd('brace');await map();
   assert.equal((await mineState()).actors[1].resources.moxie,2);await shot('combat');
   await tap('.ch-hud [data-oh="book"]:visible');
   await p.waitForSelector('.gl-history');await p.waitForFunction(()=>document.querySelector('.gl-history')?.innerText.includes('Brace Up'));
   const log=await p.locator('.gl-history').innerText();
   assert.match(log,/Psionic Blast/);assert.match(log,/Raiders/);
   await shot('log');
   report.mine={cameraPreserved:true,seatsPreserved:true,psi:25,moxie:2,log:true};
   await newOrigin(build);await p.setViewportSize({width:320,height:680});
   await session('mine');await session('mine-build');await session('mystic');await session('tab-class');
   await p.selectOption('#session-pick-mystic-order-0','exorcist');
   await p.selectOption('#session-pick-mystic-disciplines-0','exp-mastery-of-time');
   await session('preview');await session('mine-start');await session('mine-levels-hero');
   for(let level=2;level<=5;level++){
     if(level===3)await p.selectOption('#session-mystic-disciplines-0','exp-soul-reaper');
     await session('growth-review');await session('growth-confirm');
   }
   await session('mine-enter');await map();await cmd('charge');await map();
   await target('psi:harvest:1:goblin1');
   assert.equal((await mineState()).actors[0].resources.psi,26);
   await tap('.ch-end:visible');await map();await tap('.ch-end:visible');await map();
   await p.waitForSelector('[data-command="future-sight"]:visible');
   const pending=await mine();await shot('reaction');
   await p.reload();await session('mine');await tap('[id^="session-mine-resume-"]');await map();
   assert.equal(await mine(),pending);await cmd('future-sight');await map();
   assert.equal((await mineState()).actors[0].resources.psi,23);
   report.timeSoul={width:320,soulHarvest:true,reactionRestored:true,psi:23};
   assert.deepEqual(errors,[]);report.passed=true;
   fs.writeFileSync(receipt,JSON.stringify(report,null,2)+'\n');
 }catch(e){
   await shot('failure');console.log((await p.locator('body').innerText()).slice(-470));throw e;
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
