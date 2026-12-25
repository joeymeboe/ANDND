// Each document gets a new offline profile. Only the downloaded bytes cross profiles.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const crypto=require('node:crypto');
const file=path.resolve('ANDND-Play.html');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 let p;
 async function start(){
   p=await browser.newPage({offline:true,viewport:{width:360,height:780},hasTouch:true,isMobile:true});
   p.setDefaultTimeout(9000);
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
   await p.addInitScript(()=>{
     const rand=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):rand(a);
   });
   await p.goto(pathToFileURL(file).href);
   await tap('#beginQuest');await tap('#pause');await tap('#adventures');
 }
 const tap=async id=>{await p.locator(id).first().tap();assert.deepEqual(errors,[])};
 const square=x=>tap('[data-sq="'+x+'"]'),tactic=x=>tap('[data-tac="'+x+'"]');
 const read=()=>p.evaluate(()=>AreaUI.vault.current.board);
 try{
   await start();await tap('#floodgate');await tap('#areaBoard');
   await square('engage');await tactic('spells');
   const spell='[data-do="spell"][data-id="invisibility"]';
   await p.locator(spell).evaluate(e=>Promise.all(e.closest('.drawer').getAnimations().map(a=>a.finished)));
   await tap(spell);await tap('[data-do=choice]:text-is("3rd level")');await tap('[data-do=cast]');
   for(const id of ['hero','ally'])await tap('.t-field .sq-cell[data-unit='+id+']');
   await tactic('confirm');await tactic('pause');await tactic('choose-withdraw');await tactic('confirm');
   await square('menu');
   assert.match(await p.locator('.sq-layer').innerText(),/599 rounds/);
   assert.equal(await p.locator('[data-sq=end-wait]').count(),1);
   await tap('.sq-layer [data-sq=exit]');
   const before=await read();assert.equal(before.concentration.left,599);
   await tap('#areaMenu');
   const [d]=await Promise.all([p.waitForEvent('download'),tap('#areaBackup')]);
   assert.equal(d.suggestedFilename(),'ANDND-play.json');
   assert.equal(await p.locator('#areaPass').count(),0);
   const buffer=fs.readFileSync(await d.path());
   assert.equal(JSON.parse(buffer).backup,3);
   await p.close();
   await start();
   assert.equal(await p.evaluate(()=>AreaUI.vault.data.slots.length),0);
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('#areaRestore')]);
   await chooser.setFiles({name:'ANDND-play.json',mimeType:'application/json',buffer});
   await tap('#areaBoard');await p.locator('.sq-root').waitFor();
   assert.equal(await p.locator('#areaPass').count(),0);
   assert.deepEqual(await read(),before);
   await square('engage');
   const joined=await read();
   assert.equal(joined.battle.units.hero.focus,'invisibility');
   assert(joined.battle.units.hero.invisible&&joined.battle.units.ally.invisible);
   assert.deepEqual(joined.actors.hero.slots,[4,3,1]);
   await p.reload();await p.waitForFunction(()=>AreaUI.vault.current?.board?.battle?.active==='hero');
   assert.deepEqual(await read(),joined);assert.deepEqual(errors,[]);
   console.log('PASS two offline profiles, 360×780. Two targets, withdraw, 599 rounds, menu export, restore into an empty shelf without a password, identical board. Both invisible on re-entry and reload, one slot spent.');
   console.log('HTML SHA-256',crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
