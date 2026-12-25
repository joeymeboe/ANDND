// Optional, offline device test. The private recipe contains only paths to
// prepared .andnd examples and short lists of UI choices. Never log its data.
// AREA_PRIVATE_RECIPE=... node tests/android-area-private.cjs emulator-#### OLD.apk NEW.apk --fresh
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {guard,launch,dismissTutorial,read,wait,tap,stop,slots,runFixture}=require('./android-controls.cjs');
const {adb,shell,userFiles,saves,prefs}=require('./android-area.cjs');
const {openDoc,screen,sq}=require('./android-area-play.cjs');

async function loadDocument(source,name){
 const real=fs.realpathSync(source);
 assert(real.startsWith(fs.realpathSync('private/campaigns')+path.sep)&&real.endsWith('.andnd'));
 assert.match(name,/^[a-z]+\.json$/);
 const where='/sdcard/Download/'+name;
 assert(!userFiles().includes(name));
 const bytes=fs.readFileSync(real);
 assert(bytes.length>0&&bytes.length<=2097152);
 execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),
   ['-s',process.argv[2],'shell','-T','cat > '+where],{input:bytes,timeout:12000});
 assert(bytes.equals(adb('exec-out','cat',where)));
 shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+where);
 await delay(900);
}
async function choose([verb,id]){
 const choice=await read(`(()=>{
   const b=AreaUI.vault.current;
   return AreaPlay.options(b.area,b.play).findIndex(o=>o.verb===${JSON.stringify(verb)}&&o.id===${JSON.stringify(id)});
 })()`);
 assert(choice>=0);
 const prior=await read('AreaUI.vault.current.play.revision');
 await tap('choice-'+choice);
 await wait('AreaUI.vault.current.play.revision==='+String(prior+1));
 assert(await read('AreaUI.vault.current.play.at.hero===AreaUI.vault.current.play.at.ally'));
}
async function restart(view){
 const before=await saves();
 const data=await read('AreaUI.vault.data');
 await stop();await screen(view);
 assert.deepEqual(await saves(),before);
 assert.deepEqual(await read('AreaUI.vault.data'),data);
}

async function isolated(){
 let phase='guard',number=0;
 try {
   assert(!process.env.BELL_QA_SHOTS);
   const next=path.basename(process.argv[4]||'')==='ANDND-0.16.apk';
   if(next)guard('0.15','0.16');else guard('0.14','0.15');
   assert.equal(adb('emu','avd','name').toString().split(/\r?\n/)[0],
     next?'ANDND_TEST_AREA15_9':'ANDND_TEST_AREA15_4');
   assert.equal(shell('settings','get','global','wifi_on'),'0');
   const recipe=JSON.parse(fs.readFileSync(process.env.AREA_PRIVATE_RECIPE));
   assert(recipe.length>0&&recipe.length<=5);
   phase='cold start';
   await launch();await dismissTutorial();await screen('shelf');
   assert(!(await slots()).some(Boolean));
   assert(!(await saves()).some(Boolean));
   const updates=prefs();
   for(const {file,choices,passage} of recipe){
     const name='sample'+String.fromCharCode(97+number)+'.json';
     number++;
     phase='stage';
     const before=await saves();
     await loadDocument(file,name);
     phase='preview';
     await openDoc('areaImport',name);await screen('preview');
     assert.deepEqual(before,await saves());
     phase='accept';
     await tap('acceptArea');await screen('read');
     assert.equal(await read('AreaUI.vault.data.slots.length'),number);
     phase='reload';
     await restart('read');
     console.log('PASS isolated campaign',number,'preview, activation and exact resume');
     if(choices?.length){
       phase='group';
       if(!await read('AreaUI.vault.current.play.grouped'))await tap('areaGroup');
       assert(await read('AreaUI.vault.current.play.grouped'));
       for(const choice of choices){phase='action';await choose(choice)}
       phase='group reload';await restart('read');
       console.log('PASS isolated grouped travel, both actors and exact resume');
     }
     if(passage){
       phase='encounter';await tap('areaBoard');await screen('board');
       phase='crossing';await sq('go-'+passage);
       await wait('!!AreaUI.vault.current.board.battle&&!AreaUI.vault.current.board.walk');
       phase='battle resume';await restart('board');
       assert(await read('!!AreaUI.vault.current.board.battle'));
       console.log('PASS isolated map, combat entry and unchanged battle across force-stop');
       assert.equal(number,recipe.length);
     }
     if(number<recipe.length){await tap('areaMenu');await tap('areaHome');await screen('shelf')}
   }
   assert.equal(prefs(),updates);
   assert(!(await slots()).some(Boolean));
   console.log('PASS isolated profile, updater and Bell Lane untouched. No screenshots or external calls.');
 }catch{
   // Never let the generic error handler record view text or exception data.
   process.exitCode=1;
   console.log('FAIL isolated test',number,phase);
 }
}
if(require.main===module)runFixture(isolated);
