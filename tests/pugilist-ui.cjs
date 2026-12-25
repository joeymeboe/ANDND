// Isolated, offline full source-to-play journey. No saves or documents are taken from the phone.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
 const errors=[];
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('network')});
 const tap=async selector=>{
   await p.locator(selector).tap();assert.deepEqual(errors,[]);
   if(await p.evaluate(()=>!!Bell.failed))throw Error('Save failed');
 };
 const state=()=>p.evaluate(()=>Bell.state);
 const tac=id=>tap('[data-tac="'+id+'"]');
 const reload=async()=>{
   const before=await state();await p.reload();
   await p.locator('#opening').waitFor({state:'hidden'});
   assert.deepEqual(await state(),before);
 };
 try{
   await p.addInitScript(()=>{
     const orig=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=87,a):orig(a);
   });
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   await tap('.creation summary');
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
   await chooser.setFiles(path.resolve(process.argv[2]));
   await tap('#useIndependent');
   await tap('#removeOptions');assert.equal(await p.locator('#pickPugilist').count(),0);
   const [reopen]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
   await reopen.setFiles(path.resolve(process.argv[2]));await tap('#pickPugilist');
   await tap('#beginQuest');await reload();
   const hero=(await state()).actors.hero;
   assert.deepEqual([hero.cls,hero.hp,hero.moxie,hero.wind],['pugilist',38,3,0]);
   await tap('#interact');await tap('#accept');await tap('#interact');await tap('#questFight');await tap('[data-exp=engage]');
   await tap('[data-q="0"][data-r="0"]');await tac('confirm');
   await tac('more');await tac('choose-haymaker');await tap('[data-unit=wolf]');await tac('confirm');
   await tap('[data-unit=wolf]');await tac('confirm');
   await tac('more');await tac('choose-one-two');await tap('[data-unit=wolf]');await reload();
   assert.equal((await state()).actors.hero.moxie,3);await tac('cancel');
   await tac('more');await tac('choose-one-two');await tap('[data-unit=wolf]');await tac('confirm');
   const end=await state();assert.equal(end.actors.hero.moxie,2);assert.equal(end.result,'victory');
   console.log('PASS two import paths, unarmed build, spend-free preview and cancel, saved combination, one Moxie spent and victory.');
   await tap('#return');await tap('[data-exp=tower]');await tap('[data-exp=home]');await tap('#interact');await tap('#finish');await tap('#reward');
   await tap('#applyLevel');await reload();
   assert.equal((await state()).actors.hero.level,6);
   await tap('#sheet');await tap('#rest');await tap('#shortRest');await tap('#takeShort');
   if(await p.locator('#endRest').isVisible())await tap('#endRest');
   await reload();
   const final=(await state()).actors.hero;
   assert.deepEqual([final.moxie,final.hp,final.custom.revision,final.cls],[4,45,35,'pugilist']);
   assert.deepEqual(errors,[]);
   console.log('PASS quest return, level 6, short rest, 4 Moxie, 45 HP, identical reload without reopening the source.');
 }catch(e){console.error(errors,(await p.locator('body').innerText()).slice(-620));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
