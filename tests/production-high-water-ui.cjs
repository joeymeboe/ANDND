// Verify the actual optional adventure import and the return path on the frozen phone HTML.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const file=path.resolve('ANDND-Play.html');
const digest=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
assert.equal(digest,require('./production-dm-releases.cjs')['0.24'][1]);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const width of [340,390]){
     const p=await browser.newPage({offline:true,viewport:{width,height:740},isMobile:true,hasTouch:true});
     const errors=[];p.on('pageerror',e=>errors.push(e.message));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
     p.setDefaultTimeout(8500);
     const tap=id=>p.locator('#'+id).tap();
     const action=text=>p.locator('.ar-list button').filter({hasText:text}).tap();
     const state=()=>p.evaluate(()=>AreaUI.vault.current);
     const at=id=>p.waitForFunction(where=>AreaUI.vault.current?.play.at.hero===where&&!!Atlas.current, id);
     await p.goto(pathToFileURL(file).href);
     await tap('beginQuest');await tap('pause');await tap('adventures');
     const [input]=await Promise.all([p.waitForEvent('filechooser'),tap('areaImport')]);
     await input.setFiles(path.resolve('examples/High-Water.andnd'));await tap('acceptArea');await at('quay');
     assert.equal(await p.evaluate(()=>Atlas.current.surface.targets.length),0);
     await action('Talk to Ivo');
     if(width===390)await tap('areaGroup');
     await action('Climb to the stable');await at('hayloft');
     const away=await state();
     assert.equal(away.play.at.ally,width===390?'hayloft':'quay');
     await action('Talk to Bea');
     await action('Return to the quay');await at('quay');
     await action('Ring the bell and evacuate');
     const pending=await state();
     assert.equal(pending.play.pending.action.id,'evacuate');
     await p.reload();await p.locator('#choice-0').waitFor();assert.deepEqual(await state(),pending);
     await action('Cancel');await at('quay');await action('Ring the bell and evacuate');
     await tap('choice-0');await at('quay');await action('Talk to Ivo');
     const resolved=await state();
     assert.equal(resolved.play.ending,'evacuate');assert(!resolved.play.cleared&&!resolved.board);
     assert.match(resolved.play.history.at(-1).line,/last cart/);
     assert.equal(await p.locator('.ar-list button').filter({hasText:'Ring the bell'}).count(),0);
     assert.deepEqual(errors,[]);
     console.log('PASS',width,'px',width===390?'together':'apart','import, hidden stairs, both crossings, pending ending reload, cancel, confirm, changed dialogue and no combat grant.');
     await p.close();
   }
   console.log('HTML SHA-256',digest);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
