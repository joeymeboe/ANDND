// Actual assembled client, mocked desktop, synthetic party and disposable storage.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const crypto=require('node:crypto');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const overlay=path.resolve(__dirname,'..');
const source=path.resolve(process.env.OPTIONAL_RULES_SOURCE||overlay);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-rules-ui-'));
fs.cpSync(path.join(source,'game'),path.join(tmp,'game'),{recursive:true});
if(overlay!==source)fs.cpSync(path.join(overlay,'game'),path.join(tmp,'game'),{recursive:true});
fs.mkdirSync(path.join(tmp,'android'),{recursive:true});
fs.copyFileSync(path.join(source,'android/AndroidManifest.xml'),path.join(tmp,'android/AndroidManifest.xml'));
if(process.env.OPTIONAL_RULES_MANIFEST){
 const files=fs.readdirSync(path.join(tmp,'game'),{withFileTypes:true}).filter(x=>x.isFile()).map(x=>'game/'+x.name).sort();
 files.push('android/AndroidManifest.xml');
 const data=files.map(file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(tmp,file))).digest('hex')+'  '+file);
 data.push(crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex')+'  tests/optional-rules-ui.cjs');
 fs.writeFileSync(process.env.OPTIONAL_RULES_MANIFEST,data.join('\n')+'\n');
}
const {assemble}=require(path.join(tmp,'game/build.cjs'));
const file=path.join(tmp,'index.html'),url=pathToFileURL(file).href;
fs.writeFileSync(file,assemble());
let phase='browser';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:width===320?568:844},isMobile:true,hasTouch:true,offline:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('network request')});
 page.setDefaultTimeout(5000);
 await page.addInitScript(large=>{
   localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
   window.installRulesMock=()=>{
     const h=window.rulesHarness={calls:[],selection:{},revision:0,capable:true,lost:false,pending:false,projection:'healthy',noStore:false};
     Object.defineProperty(DMConnect,'rules',{configurable:true,get:()=>h.capable});
     Object.defineProperty(DMConnect,'rulesUnavailable',{configurable:true,get:()=>h.noStore});
     Object.assign(DMConnect,{
       available:true,linked:()=>true,recovery:()=>null,close:()=>false,
       async play(q){
         h.calls.push(structuredClone(q));
         if(q.op==='new'){h.selection=structuredClone(q.optionalRules?.values||{});h.revision=0}
         else if(q.op==='rules'){
           if(q.revision!==h.revision||q.stamp!=='0'.repeat(64))throw Error('CAMPAIGN_UNAVAILABLE');
           h.selection=structuredClone(q.values);h.revision++;
           if(h.lost){h.lost=false;throw Error('Interrupted')}
         }else if(q.op!=='resume')throw Error('Unexpected request');
         return {revision:0,stamp:'0'.repeat(64),actor:'hero',name:'Robin',role:'Hero',
           sheet:{level:1},place:'Room',text:'A room. '.repeat(120),actions:[],bag:[],facts:[],journal:[],
           frame:null,chart:null,pending:h.pending,...(h.projection==='unavailable'?{}:{
             rulePreferences:h.projection==='malformed'?{v:1,revision:0,values:{bad:true}}:
               {v:1,revision:h.revision,values:structuredClone(h.selection)}})};
       }
     });
   };
 },width===320);
 const field=id=>page.locator('#session-'+id),tap=id=>field(id).tap();
 const back=()=>page.evaluate(()=>window.briarBack());
 const screen=state=>page.waitForFunction(name=>CampaignApp.screen===name,state);
 const on=async(id,value)=>assert.equal(await field('rules-value-'+id).getAttribute('aria-pressed'),String(value));
 const fits=async()=>{
   assert(await page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   assert.equal(await page.locator('.or-card').count(),9);
 };
 try{
   phase=width+' initial';
   await page.goto(url);await page.evaluate(()=>window.installRulesMock());
   if(process.argv.includes('--edge')){
     await tap('new');await tap('optional-rules');await tap('rules-value-fastRun');await tap('rules-apply');
     await tap('fighter');await field('name').fill('Robin');
     await tap('preview');await screen('sessionReview');
     await page.evaluate(()=>{rulesHarness.capable=false;rulesHarness.noStore=true});
     await tap('start');await screen('sessionReview');
     assert.match(await field('error').textContent(),/cannot access rule preferences/i);
     assert.doesNotMatch(await field('error').textContent(),/update/i);
     await tap('optional-rules');await on('fastRun',true);await back();
     assert.equal(await page.evaluate(()=>rulesHarness.calls.length),0);
     await page.evaluate(()=>{rulesHarness.capable=true;rulesHarness.noStore=false});
     await tap('start');await screen('sessionPlay');
     await field('optional-rules').scrollIntoViewIfNeeded();
     const before=await page.evaluate(()=>document.querySelector('.ar-page').scrollTop);
     assert(before>0);
     await field('optional-rules').focus();await page.keyboard.press('Enter');await screen('sessionRules');
     await field('rules-value-quickRitual').focus();await page.keyboard.press('Space');await on('quickRitual',true);
     await field('rules-apply').focus();await page.keyboard.press('Enter');await screen('sessionPlay');
     assert.equal(await page.evaluate(()=>document.activeElement.id),'session-optional-rules');
     assert((await page.evaluate(()=>document.querySelector('.ar-page').scrollTop))>=before-2);
     assert.equal(await page.evaluate(()=>rulesHarness.calls.filter(q=>q.op==='rules').length),1);
     for(const projection of ['unavailable','malformed']){
       await page.evaluate(projection=>{rulesHarness.projection=projection},projection);
       await tap('home');await tap('resume-0');await screen('sessionPlay');
       await tap('optional-rules');await screen('sessionRules');
       assert.match(await page.locator('.or-intro').innerText(),/examples.*saved preferences are unavailable/i);
       assert.match(await page.locator('.or-reason').innerText(),/could not read/i);
       assert.doesNotMatch(await page.locator('.or-reason').innerText(),/update/i);
       assert(await field('rules-apply').isDisabled());
       await back();await screen('sessionPlay');
       assert.equal(await page.evaluate(()=>rulesHarness.calls.filter(q=>q.op==='rules').length),1);
     }
     await page.evaluate(()=>{rulesHarness.capable=false;rulesHarness.noStore=true});
     await tap('optional-rules');
     assert.match(await page.locator('.or-intro').innerText(),/examples.*saved preferences are unavailable/i);
     assert.match(await page.locator('.or-reason').innerText(),/could not read/i);
     assert.doesNotMatch(await page.locator('.or-reason').innerText(),/update/i);
     assert(await field('rules-apply').isDisabled());await back();
     assert.deepEqual(errors,[]);
     console.log('PASS',width,'px unavailable and malformed preferences, keyboard apply, focus and scroll restoration');
     return;
   }
   await tap('new');await tap('optional-rules');await screen('sessionRules');await fits();
   assert.match(await page.locator('.or-intro').innerText(),/do not affect gameplay yet/i);
   if(process.env.OPTIONAL_RULES_SHOTS){
     await page.screenshot({path:path.join(process.env.OPTIONAL_RULES_SHOTS,'andnd-optional-rules-'+width+'.png'),animations:'disabled'});
   }
   await field('rules-value-carry').selectOption('unlimited');
   await tap('rules-value-fastRun');await on('fastRun',true);
   assert(await page.evaluate(()=>{
     const apply=document.getElementById('session-rules-apply'),r=apply.getBoundingClientRect();
     const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     return !apply.disabled&&r.top>=0&&r.bottom<=innerHeight&&apply.contains(hit);
   }), 'Apply stays visible and tappable after an early change');
   await tap('rules-apply');await screen('sessionNew');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'session-optional-rules');
   await tap('optional-rules');await screen('sessionRules');await on('fastRun',true);
   assert.equal(await field('rules-value-carry').inputValue(),'unlimited');
   await tap('rules-value-quickRitual');await back();await screen('sessionNew');
   await tap('optional-rules');await on('quickRitual',false);await back();

   phase=width+' creator';
   await tap('fighter');await field('name').fill('Robin');
   await tap('optional-rules');await on('fastRun',true);await back();
   await tap('preview');await screen('sessionReview');
   await tap('optional-rules');await tap('rules-value-quickAttune');await tap('rules-apply');
   await screen('sessionReview');await tap('save-draft');
   const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('andnd.campaign.creator.draft.2')));
   assert.deepEqual(saved.body.optionalRules.values,{carry:'unlimited',fastRun:true,quickAttune:true});
   await page.reload();await page.evaluate(()=>window.installRulesMock());
   await tap('new');await tap('resume-draft');await screen('sessionHero');await tap('preview');
   await screen('sessionReview');await tap('optional-rules');await on('quickAttune',true);await back();
   await page.evaluate(()=>rulesHarness.capable=false);await tap('start');
   await screen('sessionReview');
   assert.match(await field('error').textContent(),/update the desktop/i);
   assert.equal(await page.evaluate(()=>rulesHarness.calls.length),0);
   assert.deepEqual((await page.evaluate(()=>JSON.parse(localStorage.getItem('andnd.campaign.creator.draft.2')))).body.optionalRules.values,
     saved.body.optionalRules.values);
   await tap('optional-rules');await on('quickAttune',true);await back();
   await page.evaluate(()=>rulesHarness.capable=true);await tap('start');await screen('sessionPlay');
   const started=await page.evaluate(()=>rulesHarness.calls[0]);
   assert.equal(started.op,'new');assert.deepEqual(started.optionalRules.values,saved.body.optionalRules.values);
   assert(!Object.hasOwn(started.draft,'optionalRules'));

   phase=width+' live edit and recovery';
   await tap('optional-rules');await screen('sessionRules');await fits();await on('fastRun',true);
   await tap('rules-value-quickRitual');await tap('rules-apply');await screen('sessionPlay');
   let calls=await page.evaluate(()=>rulesHarness.calls);
   assert.equal(calls.filter(q=>q.op==='rules').length,1);
   assert.equal(calls.at(-1).values.quickRitual,true);
   await tap('optional-rules');await tap('rules-value-extendedBuffs');
   await page.evaluate(()=>rulesHarness.lost=true);await tap('rules-apply');await screen('sessionRetry');
   await tap('retry');await screen('sessionPlay');
   calls=await page.evaluate(()=>rulesHarness.calls);
   assert.equal(calls.filter(q=>q.op==='rules').length,2);
   assert.equal(calls.at(-1).op,'resume');
   await tap('optional-rules');await on('extendedBuffs',true);
   await tap('rules-reset');await on('fastRun',false);await back();
   await screen('sessionPlay');await tap('optional-rules');await on('fastRun',true);await back();
   await page.evaluate(()=>rulesHarness.capable=false);await tap('optional-rules');
   assert.match(await page.locator('.or-reason').innerText(),/desktop needs an update/i);
   assert(await field('rules-apply').isDisabled());await fits();await back();
   await page.evaluate(()=>{rulesHarness.capable=true;rulesHarness.pending=true});
   await tap('home');await tap('resume-0');await screen('sessionPlay');await tap('optional-rules');
   assert.match(await page.locator('.or-reason').innerText(),/finish the current decision/i);
   assert(await field('rules-apply').isDisabled());await back();
   calls=await page.evaluate(()=>rulesHarness.calls);
   assert.equal(calls.filter(q=>q.op==='rules').length,2);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'px',width===320?'larger text':'standard text','creation, draft, cancel, single apply, lost reply, resume, old host, pending decision');
 }finally{await page.close()}
}
(async()=>{
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   for(const width of process.argv.includes('--edge')?[320]:[320,390])await check(browser,width);
 }finally{await browser?.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error('HOLD',phase,e.stack);process.exitCode=1});
