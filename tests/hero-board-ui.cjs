// A player can start Beacon Watch from a draft without replacing the Bell Lane quest.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 p.setDefaultTimeout(6500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('network')});
 const tap=async selector=>{await p.locator(selector).tap();assert.deepEqual(errors,[])};
 const board=()=>p.evaluate(()=>AreaUI.vault.current.board);
 try{
   await p.addInitScript(()=>{
     const orig=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):orig(a);
   });
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   await tap('.creation summary');
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
   await chooser.setFiles(path.resolve(process.argv[2]));
   await tap('#pickPugilist');await tap('#saveBuildDraft');
   await tap('#adventures');await tap('#areaBuild');
   await p.locator('.sq-board canvas').waitFor();
   const s=await board();assert.equal(s.actors.hero.cls,'pugilist');
   assert.equal(await p.evaluate(()=>Bell.state==null),true);
   await tap('[data-sq=engage]');
   assert.equal((await board()).battle.active,'hero');
   await tap('[data-tac=more]');await tap('[data-tac=choose-brace]');await tap('[data-tac=confirm]');
   const done=await board();assert.equal(done.actors.hero.moxie,2);assert(done.actors.hero.tempHp>=8);
   await p.evaluate(()=>localStorage.removeItem(PartyLedger.key));
   await p.reload();await p.locator('#tactics').waitFor();assert.deepEqual(await board(),done);
   const proof=await p.evaluate(async()=>{
     const current=AreaUI.vault.current,slot=Area.copy(current);
     const saved=await AreaStore.backup(current);
     const portable=await AreaStore.restore(saved,undefined,[current.area]);
     if(AreaStore.needsPassword(saved)||Area.canonical(portable)!==Area.canonical(current))throw Error('Portable hero changed');
     slot.board.actors.hero.moxie++;
     let rejected=false;
     try{Square.validate(slot.area.encounter.map,slot.board)}catch{rejected=true}
     const alien=Area.copy(current);
     alien.board.heroBuild.custom.revision++;
     let denied=false;
     try{Square.validate(alien.area.encounter.map,alien.board)}catch{denied=true}
     return [rejected,denied,Bell.state==null];
   });
   assert.deepEqual(proof,[true,true,true]);
   console.log('PASS draft to 3D Beacon Watch, Moxie and temporary HP, reload and password-free restoration after draft removal, altered state and pack denied. Bell Lane untouched.');
 }catch(e){console.error(errors,(await p.locator('body').innerText()).slice(-450));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
