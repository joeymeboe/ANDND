const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const file=name=>require('node:url').pathToFileURL(path.resolve('ANDND-'+name+'.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 try {
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:1});
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
 const tap=s=>p.locator(s).first().tap(),go=n=>tap('[data-do="'+n+'"]:visible');
 const select=n=>p.getByRole('button',{name:n,exact:true}).tap();
 const ids=()=>p.locator('[data-id]').evaluateAll(bs=>bs.map(b=>b.dataset.id));
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(SpellPractice.key)));
 const shot=async n=>{
  if(!process.env.SPELL_SHOTS)return;
  fs.mkdirSync(process.env.SPELL_SHOTS,{recursive:true});
  await p.waitForTimeout(240);
  await p.screenshot({path:path.join(process.env.SPELL_SHOTS,n+'.png')});
 };
 const check=async()=>{
  const overflow=await p.locator('button:visible, .drawer, header, .panel:visible, footer:visible').evaluateAll(els=>els.filter(el=>{
   const r=el.getBoundingClientRect();
   return r.width>0&&(r.left<-.5||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1);
  }).map(e=>e.textContent.slice(0,50)));
  assert.deepEqual(overflow,[]);
 };
 await p.goto(file('Spells'));
 await p.locator('.entry').first().waitFor();
 assert.equal((await ids()).length,12);
 await shot('list');
 await go('filter');
 await select('Level 2');await select('Bonus action');await select('Uses a slot');
 await shot('filters');await check();
 assert.equal(await p.locator('[data-do=apply]').textContent(),'Show 1 spell');
 await go('apply');assert.deepEqual(await ids(),['misty-step']);
 await tap('[data-id=misty-step]');await shot('detail');await go('back');
 assert.deepEqual((await state()).uses,[]);
 await p.reload();assert.deepEqual(await ids(),['misty-step']);
 await go('filter');await select('No slot');await go('apply');
 assert.deepEqual(await ids(),[]);await select('Clear filters');
 await go('sort');await shot('sort');await tap('[data-order=high]');
 assert.equal((await ids())[0],'counterspell');
 await go('sort');await tap('[data-order=recent]');
 for(const id of ['fire-bolt','fire-bolt','misty-step']){
   await tap('[data-id='+id+']');await go('cast');
 }
 assert.deepEqual((await ids()).slice(0,2),['misty-step','fire-bolt']);
 assert.deepEqual((await state()).slots,[4,2,2]);
 await go('sort');await tap('[data-order=often]');
 assert.deepEqual((await ids()).slice(0,2),['fire-bolt','misty-step']);
 await p.reload();assert.equal((await state()).counts['fire-bolt'],2);
 await go('refill');assert.deepEqual((await state()).slots,[4,3,2]);
 await go('toggle');assert.equal((await ids()).length,0);
 assert.match(await p.locator('.history').textContent(),/Fire Bolt2 casts/);
 await go('toggle');
 await tap('[data-id=magic-missile]');await select('3rd level');
 assert.match(await p.locator('.effect').textContent(),/five darts/);
 await go('back');
 assert.deepEqual((await state()).slots,[4,3,2]);
 for(const [width,height] of [[320,568],[360,740],[412,892],[844,390],[568,320],[1200,850]]){
  await p.setViewportSize({width,height});
  await check();await go('filter');await check();await go('back');
 }
 console.log('Standalone OK. Slots, sorting, preview, history, empty state, filters and phone sizes.');
 await p.setViewportSize({width:390,height:844});await p.goto(file('Play'));
 await tap('#pause');await tap('#spells');await go('filter');
 assert(await p.evaluate(()=>window.briarBack()));await shot('in-app');await check();
 // Some browsers share storage between local files, others give each its own origin.
 const prior=(await state())?.counts?.['fire-bolt']||0;
 await tap('[data-id=fire-bolt]');await go('cast');
 assert.equal((await state()).counts['fire-bolt'],prior+1);
 assert(await p.evaluate(()=>window.briarBack()));await p.locator('#resume').waitFor();
 await tap('#spells');await go('exit');await tap('#resume');await p.locator('#pause').waitFor();
 assert.deepEqual(errors,[]);console.log('In-app practice, Android back, return to street OK.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
