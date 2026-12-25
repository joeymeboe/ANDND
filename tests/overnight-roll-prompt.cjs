'use strict';
// Offline UI race harness. The bridge is a one-use receipt stub. Native
// thresholds and lifecycle are exercised by overnight-roll-prompt-java.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
async function check(browser,width){
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e));page.setDefaultTimeout(3000);
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<div id="areaRoot"><main class="ar-page"><div class="ar-inner"><h1>Check</h1><div id="offer"></div></div></main></div>');
 const file=name=>path.resolve(__dirname,'../game',name);
 for(const name of ['campaign.css','roll-prompt.css','roll-dice.css'])await page.addStyleTag({path:file(name)});
 for(const name of ['roll-prompt.js','roll-dice.js'])await page.addScriptTag({path:file(name)});
 await page.evaluate(()=>{
   const el=document.getElementById('offer');
   const f=window.f={id:null,sent:[],cancelled:[],bridge:true,done:0};
   window.ShakeRoll={
     available:()=>f.bridge,
     arm(id){if(f.id)throw Error('Concurrent sensor');f.id=id;return true},
     disarm(id){if(id===f.id)f.id=null},
     consume(id){if(id!==f.id||!f.fired)return false;f.fired=false;f.id=null;return true}
   };
   f.mount=token=>{
     f.token=token;
     f.handle=RollPrompt.mount(el,{token,current:t=>t===f.token,
       onRoll(t){
         if(f.id)throw Error('Sensor active on dispatch');
         f.sent.push(t);
         return new Promise(resolve=>f.finish=resolve);
       },
       onCancel:t=>f.cancelled.push(t)});
   };
   f.fire=id=>{f.fired=true;RollPrompt.shake(id)};
   f.visibility=hidden=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
     document.dispatchEvent(new Event('visibilitychange'));
   };
   f.show=()=>{
     f.handle.dispose();
     // Fixed public receipt, no draws in the client.
     f.result=RollDice.mount(el,{dice:[{sides:20,face:11,kept:true,group:0}],modifier:2,total:13},
       {onDone:()=>f.done++});
   };
   f.mount('one');
 });
 const roll=page.getByRole('button',{name:'Roll',exact:true});
 const fit=async()=>assert.equal(await page.locator('main').evaluate(el=>el.clientWidth>=el.scrollWidth),true);
 const id=()=>page.evaluate(()=>f.id);
 await fit();assert.equal(await id(),null);
 await page.getByRole('button',{name:/Shake to roll/}).tap();
 assert.match(await id(),/^[a-f0-9]{32}$/);
 await page.evaluate(()=>{document.getElementById('offer').style.marginTop='1200px'});
 await page.waitForFunction(()=>!f.id);
 await page.evaluate(()=>{document.getElementById('offer').style.marginTop='0'});
 await page.waitForFunction(()=>!!f.id);
 await page.evaluate(()=>{
   f.before=f.id;
   f.visibility(true);f.fire(f.before);
   f.visibility(false);f.fire(f.before);
 });
 assert.notEqual(await id(),await page.evaluate(()=>f.before));
 await page.evaluate(()=>{
   f.first=f.id;f.fire(f.first);
   document.querySelector('.roll-prompt .ar-main').click();f.fire(f.first);f.handle.back();
 });
 assert.equal(await id(),null);assert.equal(await roll.isDisabled(),true);
 await page.evaluate(()=>{
   f.visibility(true);f.visibility(false);f.finish();f.show();
   f.visibility(true);f.visibility(false);f.fire(f.first);
 });
 await page.getByText('Total 13').waitFor();await fit();
 assert.equal(await page.evaluate(()=>f.done),1);
 await page.evaluate(()=>{
   f.result.dispose();f.mount('two');f.fire(f.first);
   f.second=f.id;document.querySelector('.roll-prompt .ar-main').click();
   f.fire(f.second);f.finish();f.show();f.result.dispose();f.mount('three');
   f.stale=f.id;f.token='other';f.fire(f.stale);
   document.querySelector('.roll-prompt .ar-main').click();
   f.mount('four');f.fire(f.stale);f.old=f.id;f.handle.back();f.fire(f.old);
 });
 assert.equal(await id(),null);
 await page.evaluate(()=>{f.bridge=false;f.mount('tap')});
 await roll.tap();
 await page.evaluate(()=>{
   f.finish();f.bridge=true;f.mount('failure');
   RollPrompt.unavailable(f.id);
 });
 await roll.tap();
 await page.evaluate(()=>{f.finish();f.mount('detached');document.getElementById('offer').replaceChildren()});
 assert.deepEqual(await page.evaluate(()=>[f.sent,f.cancelled,f.done,f.id]),[['one','two','tap','failure'],['four'],1,null]);
 assert.deepEqual(errors,[]);
 console.log({width,dispatches:4,cancels:1,stale:0,listeners:0});await page.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{for(const width of [320,390])await check(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
