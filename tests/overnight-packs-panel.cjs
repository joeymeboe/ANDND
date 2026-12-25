// Real panel, verifier, installer and campaign skin with a disposable
// in-memory transport. No credentials, network, bookmarks or native app.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {resolve}=require('../campaign/content-packs/compat.cjs');
function release(revision){
 const {bundle,policy}=build('panel',{revision});
 const {digest:set,indexDigest,index,publicObjects}=resolve(bundle,policy);
 return {ticket:{set,indexDigest,campaign:index.campaign},index:require('../campaign/game-runtime.cjs').Area.canonical(index),publicObjects};
}
async function check(browser,width){
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e));
 page.setDefaultTimeout(3000);
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<div id="areaRoot"><main class="ar-page"><div class="ar-inner"><header><h1>Game content</h1><button>Back</button></header></div></main></div>');
 const file=s=>path.resolve(__dirname,'../game',s);
 for(const name of ['campaign.css','content-packs/panel.css'])await page.addStyleTag({path:file(name)});
 for(const name of ['area.js','content-packs/compat.js','content-packs/install.js','content-packs/panel.js'])
   await page.addScriptTag({path:file(name)});
 await page.evaluate(sets=>{
   const store=new Map(),accepted=new Set();
   const env=window.env={online:false,version:0,mode:'ok',calls:[],backs:0};
   const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
   const exchange=async q=>{
     env.calls.push(q.op);
     const {ticket,index,publicObjects}=sets[env.version];
     if(q.op==='content-index')return env.mode==='update'?{state:'update'}:{state:'offer',ticket,index};
     if(q.op==='content-read'){
       if(env.mode==='hold')await new Promise(resolve=>env.resume=resolve);
       if(env.mode==='stale')return {state:'stale'};
       return {...q,state:'chunk',data:btoa(publicObjects[q.digest].slice(q.offset))};
     }
     if(q.op==='content-receipt')accepted.add(q.set);
     if(!['content-status','content-receipt'].includes(q.op))throw Error('Unexpected operation');
     return {...q,state:accepted.has(q.set)?'installed':'pending'};
   };
   const installer=ContentPackInstaller(Area,{storage,exchange});
   env.mount=()=>{
     const panel=ContentPackPanel({installer,online:()=>env.online,back(){env.backs++;panel.remove()}});
     env.panel=panel;document.querySelector('.ar-inner').append(panel);
     document.querySelector('header button').onclick=panel.back;
   };
   env.mount();
 },[release(1),release(2)]);
 const text=q=>page.locator('.pack-status').getByText(q).waitFor();
 const tap=name=>page.getByRole('button',{name}).tap();
 const fit=async()=>assert(await page.locator('main').evaluate(m=>m.scrollWidth<=m.clientWidth&&
   [...m.querySelectorAll('summary,button')].every(b=>!b.getClientRects().length||b.getBoundingClientRect().height>=44)));
 const capture=async step=>{
   if(!process.argv.includes('--screens'))return;
   await page.locator('main').evaluate(m=>m.scrollTop=0);
   await page.screenshot({path:path.resolve(__dirname,'../evidence/production/spells/overnight/packs-panel',width+'-'+step+'.png')});
 };
 const state=async patch=>page.evaluate(p=>{Object.assign(env,p);env.panel.refresh()},patch);
 const counts=()=>page.evaluate(()=>({backs:env.backs,index:env.calls.filter(x=>x==='content-index').length,
   reads:env.calls.filter(x=>x==='content-read').length,acks:env.calls.filter(x=>x==='content-receipt').length}));
 await text(/Offline/);await tap('Check connection');assert.equal((await counts()).index,0);
 await state({online:true,mode:'update'});await tap('Check for content');await text(/newer version/);
 await state({mode:'hold'});await tap('Retry');
 const first=page.locator('.pack-list summary').first();
 await first.tap();await fit();await capture('offer');
 const info=await page.locator('details[open]').first().innerText();
 assert.match(info,/Harbor Almanac/);assert.match(info,/Levels 1–2 · Revision 1 · \d+ B/);
 assert.equal((await counts()).reads,0);
 await tap(/Download set/);await page.waitForFunction(()=>!!env.resume);
 await fit();await capture('transfer');assert.equal(await page.locator('progress').count(),1);
 await tap('Cancel download');await page.evaluate(()=>env.resume());await text(/cancelled/);
 assert.equal((await counts()).acks,0);
 await state({mode:'ok'});await tap('Retry');await tap(/Download set/);await text(/Content installed/);
 await tap('Back');assert.equal((await counts()).backs,1);
 await page.evaluate(()=>{env.online=false;env.mount()});
 await text(/Offline/);
 for(const row of await page.locator('.pack-list summary').all())await row.tap();
 await fit();await capture('offline');
 const offline=await page.locator('.pack-panel').innerText();
 for(const detail of ['Spell level 1 · 60 ft','New Dawn','Arcana · Stealth'])assert(offline.includes(detail));
 assert.equal(await page.locator('.pack-swatches span').count(),2);
 await state({online:true,version:1,mode:'stale'});await tap('Check for content');await tap(/Download set/);
 await text(/offer changed/);assert.equal((await counts()).acks,1);
 await state({mode:'ok'});await tap('Retry');await tap(/Download set/);await text(/Content installed/);
 await page.locator('.pack-prior>summary').tap();await fit();
 await tap('Use previous set');await text(/Previous set restored/);
 await page.locator('.ar-rule summary').first().tap();
 assert.match(await page.locator('.ar-rule details[open]').innerText(),/Revision 1/);
 await tap('Back');
 assert.deepEqual(await counts(),{backs:2,index:5,reads:10,acks:2});assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,...await counts()}));await page.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{for(const width of [320,390])await check(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
