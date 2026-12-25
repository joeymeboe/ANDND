// Exercise the assembled phone client against a disposable offline desktop.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {assemble}=require('../game/build.cjs');
async function check(browser,url,width){
 const p=await browser.newPage({viewport:{width,height:width===320?640:844},isMobile:true,hasTouch:true,offline:true});
 p.setDefaultTimeout(3500);
 const errors=[],calls=[],play='1'.repeat(32),stamp='2'.repeat(64),follow='3'.repeat(32);
 const label='Light · Action · 1 hour',choice='local-light',actor='ally',base={play,stamp,actor};
 const view={name:'Ada',role:'wizard',sheet:{creator:2,level:1},stamp,actor,revision:6,place:'The pier',
   text:'A lantern hangs beside the door.',journal:[],facts:[],actions:[{id:choice,verb:'ability',label}]};
 const text='A shadow <img src=x onerror=alert(1)> & a lantern.';
 const explain={kind:'explain',text},suggest={...explain,choice,label};
 let mode=1,result=explain,ref,pending=false,submitted=0,quick=0;
 const count=op=>calls.filter(c=>c.op===op).length;
 p.on('pageerror',e=>errors.push(e));
 await p.exposeFunction('fixture',q=>{
   if(q.op==='hello')return {status:'ready',dm:48,reasoning:mode,plan:'ready'};
   if(q.op==='resume')return {status:'ok',view};
   calls.push(q);
   if(q.op==='choose')return {status:'ok',view:{...view,stamp:'9'.repeat(64),revision:7,pending:true,
     actions:[{id:'yes',verb:'confirm',label:'Confirm · '+label},{id:'no',verb:'cancel',label:'Cancel'}]}};
   if(q.op==='dm-review'){
     ref={operation:count(q.op).toString(16).padStart(32,'0'),review:'4'.repeat(64)};
     return {status:'dm',dm:{state:'reviewed',used:false,...ref,packet:{question:q.question,facts:[],actions:[label]}}};
   }
   assert.deepEqual(q,{...base,...ref,op:q.op});
   return {status:'dm',dm:q.op==='dm-cancel'?{state:'cancelled',used:true}:pending?{state:'pending',used:true}:
     {state:'complete',used:true,result,...(mode?{follow}:{})}};
 });
 await p.addInitScript(play=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
   window.localAndroid=true;
   window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
     fixture(JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify({id,...r})));return true;
   }};
 },play);
 const tap=id=>p.locator('#'+(id==='back'?'areaBack':'session-'+id)).tap();
 const dm=id=>tap('dm-'+id),box=p.locator('#session-dm-text'),main=p.locator('main');
 const wait=async screen=>{
   await p.waitForFunction(s=>CampaignApp.screen==='session'+s,screen);
   assert(await main.evaluate(m=>m.scrollWidth<=m.clientWidth),screen);
 };
 async function resume(){
   await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());await tap('resume-0');await wait('Play');
 }
 async function send(question,linked=false,next='DMReply'){
   await box.fill(question);await dm('send');await wait(next);
   submitted++;
   assert.equal(count('dm-review'),submitted);assert.equal(count('dm-send'),submitted);
   assert.deepEqual(calls.filter(q=>q.op==='dm-review').at(-1),
     {op:'dm-review',...base,typed:true,question,...(mode?{reasoning:1}:{}),...(linked?{follow}:{})});
   const saved=await p.evaluate(()=>JSON.stringify(localStorage));
   assert(!saved.includes(question)&&!saved.includes(follow));
 }
 await resume();await dm('open');await wait('DMEdit');
 assert.match(await p.locator('#dm-description').innerText(),/knowledge.*recent observations.*choices/);
 await box.fill('What can I see?');
 for(let i=0;i<4;i++){
   await dm('quick-'+i);await wait('DMLocal');await tap('back');quick++;
   assert.equal(await box.inputValue(),'What can I see?');
 }
 await tap('back');await wait('Play');await dm('open');assert.equal(calls.length,0);
 await send('What can I see?');
 assert((await main.innerText()).includes(text));assert.equal(await main.locator('img,#session-dm-action').count(),0);
 await dm('follow');await box.fill('Why?');await dm('quick-0');await tap('back');quick++;
 await tap('back');await wait('DMReply');await dm('follow');assert.equal(await box.inputValue(),'Why?');
 result=suggest;await send('Why?',true);
 await dm('action');await wait('DMAction');await tap('back');await wait('DMReply');
 await dm('follow');await box.fill('Another topic');await dm('new');assert.equal(await box.inputValue(),'Another topic');
 await send('Another topic');await dm('action');await dm('decline');await wait('Play');
 assert.equal(count('choose'),0);
 await dm('open');await send('What next?');await dm('action');result={...suggest,label:'Changed'};
 await dm('choose');await wait('DMNotice');assert.match(await main.innerText(),/has changed/);
 assert.equal(count('choose'),0);await dm('reload');await wait('Play');
 pending=true;await dm('open');await send('Any news?',false,'DMWait');await dm('cancel');await wait('DMNotice');
 assert.equal(count('dm-cancel'),1);await dm('leave');pending=false;
 result=suggest;await dm('open');await send('Any advice?');await dm('action');await dm('choose');await wait('Play');
 assert((await main.innerText()).includes('Confirm · '+label));
 assert.deepEqual(calls.filter(c=>c.op==='choose').map(c=>c.choice),[choice]);
 mode=undefined;result={kind:'facts',facts:['A lantern.']};await resume();await dm('open');
 assert.doesNotMatch(await p.locator('#dm-description').innerText(),/recent observations/);
 await send('Legacy question');assert((await main.innerText()).includes('A lantern.'));
 assert.equal(await main.locator('#session-dm-follow').count(),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log(JSON.stringify({width,quick,submitted,linked:calls.filter(c=>c.follow).length,
   reviews:count('dm-review'),sends:count('dm-send'),cancel:count('dm-cancel'),previews:count('choose'),commits:0}));
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dm-phone-')),file=path.join(dir,'app.html');
 let browser;
 try{
   fs.writeFileSync(file,assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   for(const width of [320,390])await check(browser,pathToFileURL(file).href,width);
 }finally{await browser?.close();fs.rmSync(dir,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
