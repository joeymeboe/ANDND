'use strict';
// Two disposable installations of the approved pilot with an in-process
// desktop. No game files, peer identities or installed phone data reused.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {fixture}=require('./overnight-packs-host-fixture.cjs');
async function run(browser,width,actor){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-client-'));
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:844}});
 const f=fixture(tmp),calls=[],errors=[];
 let lost=false,deny=true;
 try{
   page.setDefaultTimeout(3500);
   page.on('pageerror',e=>errors.push(e));
   await page.exposeFunction('exchange',q=>{
     if(q.op!=='content-play')return f.handle(q);
     calls.push(q);
     if(deny)return {state:'denied'};
     const reply=f.handle(q);
     if(lost&&q.task==='choose'){lost=false;throw Error('Lost acknowledgement')}
     return reply;
   });
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<div id="areaRoot"><main class="ar-page"><div class="ar-inner"><header><h1>Game content</h1><button>Back</button></header></div></main></div>');
   const file=name=>path.resolve(__dirname,'../game',name);
   for(const name of ['campaign.css','content-packs/play.css'])await page.addStyleTag({path:file(name)});
   for(const name of ['area.js','content-packs/compat.js','content-packs/install.js','content-packs/play.js'])
     await page.addScriptTag({path:file(name)});
   await page.evaluate(async()=>{
     const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
     const installer=ContentPackInstaller(Area,{exchange,storage});
     await installer.install(await installer.check(),()=>{});
     const panel=ContentPackPlay({request:exchange,installed:installer.read(),back(){panel.dispose();panel.remove()}});
     document.querySelector('.ar-inner').append(panel);
     document.querySelector('header button').onclick=panel.back;
     await panel.ready;
   });
   const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'});
   const fit=async()=>{
     await page.waitForFunction(()=>!document.querySelector('.pack-play [inert]'));
     assert.equal(await page.locator('main').evaluate(m=>m.scrollWidth<=m.clientWidth),true);
   };
   const tap=async name=>{await btn(name).tap();await fit()};
   const text=()=>page.locator('.pack-play').innerText();
   assert.deepEqual(calls.map(c=>c.task),['options']);
   assert.equal(await btn('New party').count(),0);
   deny=false;
   await tap('Try again');await tap('New party');
   const pick=(label,value)=>page.getByLabel(label).selectOption(value);
   await pick('Class for',actor);
   assert.equal(await page.locator('select').nth(1).inputValue(),'');
   await pick(/Hero class|Ally class/,f.ids.class);
   await pick('Background',f.ids.background);
   await tap('Insight');assert.equal(await btn('Review party').isDisabled(),true);
   await tap('Medicine');await tap('Review party');await tap('Back');
   assert.equal(await btn('Medicine').getAttribute('aria-pressed'),'true');
   await tap('Review party');assert.equal(calls.length,2);
   await tap('Start campaign');
   assert.deepEqual(calls.at(-1).draft,{actor,cls:f.ids.class,skills:['Insight','Medicine'],background:f.ids.background,spell:f.ids.spell});
   if(actor==='hero')await tap('Switch character');
   assert.doesNotMatch(await text(),/Harbor Mosaic/);
   await tap(/^Ember Spiral/);await tap('Back');
   assert.match(await text(),/slots · 2/);
   await tap(/^Ember Spiral/);await tap(/^Confirm · Ember Spiral/);
   assert.match(await text(),/slots · 1/);
   assert.match(await text(),/Spell attack hit/);
   await tap('Switch character');
   assert.match(await text(),/Dawn Tender/);
   await page.locator('summary').tap();assert.match(await text(),/Reef Courier/);
   lost=true;
   await tap(/^New Dawn ·/);const before=calls.length;
   await tap('Reopen save');assert.equal(calls.length,before+1);assert.equal(calls.at(-1).task,'resume');
   assert.match(await text(),/HP 6 \/ 8/);
   await tap('Advance to level 2');
   await tap('Harbor gate');
   assert.equal(await page.locator('.pp-map>*').count(),2);
   for(const step of ['east','east','south'])await tap('Step '+step+' · 5 ft');
   await tap('Return · Harbor gate');
   await tap('Back');await tap('Resume campaign 1');
   assert.match(await text(),/Level 2/i);
   await tap('Back');await tap('Back');
   assert.equal(await page.locator('.pack-play').count(),0);
   assert.deepEqual(errors,[]);
   console.log({actor,width,requests:calls.length});
 }finally{f.close();await page.close();fs.rmSync(tmp,{recursive:true,force:true})}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{await run(browser,320,'hero');await run(browser,390,'ally')}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
