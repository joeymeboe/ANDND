// No external requests or real user files. Drive the same picker callback used on Android.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
 p.setDefaultTimeout(6400);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('unexpected request')});
 const tap=async css=>{await p.locator(css).tap();assert.deepEqual(errors,[])};
 const state=()=>p.evaluate(()=>Bell.state);
 const load=async file=>{
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
   await chooser.setFiles(file);
 };
 try{
   await p.addInitScript(()=>{
     const random=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=1832;return a}return random(a)};
   });
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   await tap('.creation summary');
   await load({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
   await p.locator('#draftError').waitFor({state:'visible'});
   assert(!(await state()));
   await load(path.resolve('examples/lantern-player.json'));
   const pick=(kind,id)=>p.locator('#pack-'+kind).selectOption(id);
   await pick('class','keeper');await pick('subclass','lens');await pick('race','reedfolk');
   await pick('subrace','reedhill');await pick('race','');
   assert.equal(await p.locator('#pack-subrace').count(),0);
   await tap('#pickFighter');assert.equal(await p.locator('#pack-spell').count(),0);
   await pick('class','marshal');await tap('#removeOptions');
   await tap('#pickWizard');await tap('.creation summary');
   await load(path.resolve('examples/lantern-player.json'));
   for(const [kind,id] of Object.entries({class:'keeper',subclass:'lens',race:'reedfolk',subrace:'reedhill',
     background:'courier',feat:'endurance',item:'mantle',spell:'gleam'}))await pick(kind,id);
   const overflow=await p.locator('.packChoices').evaluate(e=>e.scrollWidth-e.clientWidth);
   assert(overflow<=1);
   await tap('#beginQuest');await tap('#sheet');
   assert.match(await p.locator('.summaryName').innerText(),/Lantern Keeper/i);
   await tap('.character summary:has-text("Player options")');
   assert.match(await p.locator('.character').innerText(),/Signal Flare/i);
   assert.equal((await state()).actors.hero.custom.options.length,8);
   await tap('#close');await p.reload();await p.locator('#sheet').waitFor();
   assert.equal((await state()).actors.hero.hp,37);
   console.log('PASS phone-width import, rejection and removal, class and ancestry changes, eight choices, sheet and reload.');
   await tap('#interact');await tap('#accept');await tap('#interact');await tap('#questFight');await tap('[data-exp=engage]');
   await tap('[data-tac=spells]');
   const spell='[data-do=spell][data-id="pack-lantern-1-gleam"]';
   await p.locator(spell).evaluate(e=>Promise.all(e.closest('.drawer').getAnimations().map(a=>a.finished)));
   await tap(spell);await tap('[data-do=cast]');await tap('[data-unit=wolf]');
   await tap('[data-tac=confirm]');
   const after=await state();
   assert.equal(after.book.counts['pack-lantern-1-gleam'],1);
   assert.equal(after.actors.hero.slots[0],3);
   await p.reload();await p.locator('#tactics').waitFor();
   assert.deepEqual(await state(),after);
   assert.deepEqual(errors,[]);
   console.log('PASS spell drawer, target preview, confirmation and identical combat resume offline.');
 }catch(e){
   console.error((await p.locator('body').innerText()).slice(-425));throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
