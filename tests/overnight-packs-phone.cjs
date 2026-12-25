'use strict';
// Exercise the release asset and authenticated-operation boundary on a throwaway origin.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {open}=require('../campaign/content-packs/transfer.cjs');
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'game-content-'));
 const peer='4'.repeat(64),dir=path.join(root,'catalog');
 let desk=open(dir),browser;
 try{
   assert.deepEqual(desk.handle(peer,{op:'content-index'}),{state:'empty'});
   assert(!fs.existsSync(dir));
   const {bundle,policy}=build(1,{stage:4,revision:1});
   const pack=desk.approve(bundle,policy);
   const set=pack.digest,indexDigest=pack.indexDigest,receipt={op:'content-status',set,indexDigest};
   assert.equal(desk.handle(peer,{op:'content-index',policy}).state,'denied');
   assert.equal(desk.handle(peer,{op:'content-read',set,offset:0,digest:Object.keys(bundle.objects)[0]}).state,'denied');
   assert.equal(desk.handle(peer,{...receipt,op:'content-receipt',indexDigest:'7'.repeat(64)}).state,'stale');
   const html=path.join(root,'app.html');
   fs.writeFileSync(html,assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   const p=await browser.newPage({viewport:{width:320,height:660},isMobile:true,hasTouch:true,offline:true});
   const errors=[],ops=[];
   p.on('pageerror',e=>errors.push(e));
   p.setDefaultTimeout(3200);
   let support=1;
   await p.exposeFunction('fixture',q=>{
     if(q.op==='hello'){
       assert.equal(q.packs,1);assert.equal(q.magicBattle,1);
       return {status:'ready',packs:support};
     }
     ops.push(q.op);
     return {status:'content',content:desk.handle(peer,q)};
   });
   await p.addInitScript(()=>{
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
       fixture(JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify({id,...r})));return true;
     }};
   });
   const enter=async()=>{
     await p.goto(pathToFileURL(html).href);
     await p.waitForFunction(()=>DMConnect.linked());
     await p.locator('#session-content').tap();
     await p.locator('#session-packs').waitFor();
   };
   try{
     await enter();assert.deepEqual(ops,[]);
     await p.getByRole('button',{name:'Check for content'}).tap();
     await p.getByRole('button',{name:/Download set/}).tap();
     await p.getByText(/Content installed/).waitFor();
     await p.locator('#areaBack').tap();
     await p.locator('#session-content').waitFor();
     assert.equal(ops.filter(op=>op==='content-receipt').length,1);
     assert(ops.every(op=>op.startsWith('content-')));
     desk.close();desk=open(dir);
     assert.equal(desk.handle(peer,receipt).state,'installed');
     assert.equal(desk.handle('7'.repeat(64),receipt).state,'pending');
     const count=ops.length;support=0;
     await p.setViewportSize({width:390,height:810});await enter();
     await p.getByText(/Offline\. Browse downloaded/).waitFor();
     assert.equal(await p.locator('#session-packs h2').first().textContent(),'pilot');
     assert.equal(ops.length,count);
     assert.equal(await p.evaluate(()=>localStorage.getItem('andnd.campaign.bookmarks.1')),null);
     assert.deepEqual(errors,[]);
     desk.withdraw(set);assert.equal(desk.handle(peer,receipt).state,'stale');
     assert.equal(desk.load(set),null);assert.throws(()=>desk.activate(set));
     console.log('PASS assembled download, one durable ack, no game commands, prior host, offline browse and withdrawal',ops.length);
   }catch(e){console.error(errors,ops,(await p.locator('main').innerText()).slice(0,360));throw e}
 }finally{desk.close();await browser?.close();fs.rmSync(root,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
