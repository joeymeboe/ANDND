'use strict';
process.env.ANDND_MYSTIC10='1';
require('./overnight-carry-stage.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {assemble}=require('../game/build.cjs'),{playReply}=require('../campaign/session-zero44.cjs');
const {openCampaigns}=require('../campaign/session-desktop40.cjs'),{Characters:C}=require('../campaign/game-runtime.cjs');
const W=require('../game/carry-weight.js');
let phase='start';
async function test(browser,width,root,url){
 const page=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width,height:width===320?640:844}});
 const db=openCampaigns(path.join(root,String(width)),require('../campaign/dm-house43.cjs').open(),C.house43);
 let view;const errors=[];
 page.on('pageerror',e=>errors.push(e.name));page.setDefaultTimeout(4000);
 try{
   await page.exposeFunction('fixture',(id,q)=>{
     if(q.op==='hello'){
       assert.equal(q.ruleEffects,1);
       return {id,status:'ready',rules:1,ruleEffects:Number(db.ruleEffects)};
     }
     const reply=JSON.parse(playReply(db,id,q));view=reply.view;return reply;
   });
   await page.addInitScript(()=>{
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
       fixture(id,JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify(r)));return true;
     }};
   });
   const field=k=>page.locator('#session-'+k),tap=k=>field(k).tap();
   const screen=name=>page.waitForFunction(n=>CampaignApp.screen===n,name);
   const fit=async()=>assert(await page.evaluate(()=>[...document.querySelectorAll('.ar-page,.cr-panel')].every(el=>el.scrollWidth<=el.clientWidth+1)));
   phase='rules';await page.goto(url);await page.waitForFunction(()=>DMConnect.ruleEffects);
   await tap('new');await tap('optional-rules');
   assert.match(await page.locator('#rules-desc-carry').textContent(),/doubles/);
   await field('rules-value-carry').selectOption('increased');await tap('rules-apply');
   phase='creation';await tap('fighter');await tap('tab-gear');
   const load=await page.locator('.cr-speed').first().textContent();
   assert.match(load,/2×/);await fit();await tap('preview');await screen('sessionReview');
   assert.equal(await page.locator('.cr-speed').first().textContent(),load);
   phase='start';await tap('start');await screen('sessionPlay');
   assert(load.includes(W.format(view.sheet.carry)));
   phase='journal';await tap('journal');await screen('sessionJournal');
   assert((await page.locator('main').innerText()).includes(W.format(view.sheet.carry)));await fit();
   await page.locator('#areaBack').tap();await screen('sessionPlay');
   phase='change';await tap('optional-rules');await field('rules-value-carry').selectOption('unlimited');
   await tap('rules-apply');await screen('sessionPlay');
   assert.match(await field('carry').innerText(),/Unlimited/);
   await tap('action-'+view.actions.findIndex(a=>a.verb==='switch'));
   await page.waitForFunction(()=>document.getElementById('session-carry')?.textContent.includes('Unweighed'));
   assert.equal(view.actor,'ally');assert.equal(view.sheet.carry.limit,null);
   await fit();assert.deepEqual(errors,[]);
   console.log('PASS',width,'creator, review, journal, Back, setting change, second actor and incomplete load');
 }finally{await page.close();db.close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'carry-client-'));let browser;
 try{
   const file=path.join(root,'client.html');fs.writeFileSync(file,assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   for(const w of [320,390])await test(browser,w,root,pathToFileURL(file).href);
 }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error('HOLD',phase,e.name,e.stack.match(/overnight-carry-phone\.cjs:\d+/g));process.exitCode=1});
