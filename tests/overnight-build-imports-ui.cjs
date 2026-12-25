'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const {fixture,pathfinder}=require('./overnight-build-imports.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-build-review-')),root=path.resolve(__dirname,'..');
const patch=path.join(root,'evidence/production/spells/overnight/imports/integration.patch');
const storage='andnd.campaign.creator.draft.2';
async function check(browser,url){
 const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
 const errors=[];
 page.on('request',r=>{if(![url].includes(r.url())&&!/^(data:|blob:)/.test(r.url()))errors.push('network')});
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(3500);
 await page.addInitScript(()=>{
   window.AreaDisk={pick(id){window.request=id;window.returnFile=window.areaDocument;return true}};
 });
 await page.goto(url);
 const get=id=>page.locator('#session-'+id),tap=id=>get(id).tap();
 const read=()=>page.evaluate(key=>localStorage.getItem(key),storage);
 const load=(o,status='ok')=>page.evaluate(([raw,status])=>returnFile(request,status,raw),[JSON.stringify(o),status]);
 const back=()=>page.evaluate(()=>window.briarBack());
 const report=()=>page.locator('.cr-shell').innerText();
 await tap('new');await tap('fighter');await tap('save-draft');
 const saved=await read();assert(saved);
 await get('name').fill('Edited');await tap('check-build');await tap('pick-build');
 await page.evaluate(()=>returnFile('stale','ok','{}'));
 assert.match(await report(),/Waiting/);
 await load({},'cancel');assert.match(await report(),/Choose JSON/);
 await tap('pick-build');await load(pathfinder);assert.match(await report(),/Pathfinder/);
 await tap('pick-build');await load(fixture('fighter'));
 assert.match(await report(),/unverified/);assert.doesNotMatch(await report(),/unsafe|transmit|example|raceid/);
 assert(await page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
 await tap('close-build');assert.equal(await get('name').inputValue(),'Edited');
 await tap('check-build');await tap('pick-build');await back();
 await load(fixture('wizard'));assert.equal(await get('name').inputValue(),'Edited');
 await tap('switch-ally');await tap('check-build');await tap('pick-build');
 await load(fixture('wizard'));
 assert.match(await report(),/Companion/i);assert.match(await report(),/Prepared in file/);
 assert.match(await report(),/Check missing/);
 assert(!await get('save-draft').count());assert(!await get('start').count());
 await back();assert.equal(await get('switch-ally').getAttribute('aria-pressed'),'true');
 assert.equal(saved,await read());assert.deepEqual(errors,[]);
 assert(!await page.evaluate(()=>/foreign|transmit|invalid.example|unknown-pack/.test(JSON.stringify(localStorage))));
 await page.reload();await tap('new');await tap('resume-draft');
 assert.equal(await get('name').inputValue(),JSON.parse(saved).body.hero.value.name);
 console.log('PASS 320, both seats, bounded report, wrong operation, cancel/reselect, stale return, original draft cold restore, no network');
}
(async()=>{
 let browser;
 try{
   for(const f of ['game','android/AndroidManifest.xml'])fs.cpSync(path.join(root,f),path.join(dir,f),{recursive:true});
   if(!fs.readFileSync(path.join(dir,'game/build.cjs'),'utf8').includes("'build-imports'"))
      execFileSync('patch',['--batch','--forward','--fuzz=0','-p1','-i',patch],{cwd:dir,stdio:'inherit'});
   const file=path.join(dir,'app.html');fs.writeFileSync(file,require(path.join(dir,'game/build.cjs')).assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
   await check(browser,pathToFileURL(file).href);
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
