'use strict';
// First import using the archived signed client and worker. Replace only the
// application assets, then exercise the new offline API with transport denied.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {seed,departure}=require('./world75-house-fixture.cjs');
const {setup}=require('./house42-play.cjs'),{bridge}=require('./local-first-journey.cjs');
const campaign=id=>require('../campaign/'+id+'.cjs');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function journalHash(play){
 const bytes=await new Promise((resolve,reject)=>{
   const db=indexedDB.open('andnd.house.saves.2');
   db.onerror=reject;
   db.onsuccess=()=>{
     const store=db.result.transaction('plays').objectStore('plays');
     const keys=play?[play,[play,1],[play,2],[play,'before-144']]:[];
     const requests=play?keys.map(k=>store.get(k)):[store.getAll()];
     store.transaction.oncomplete=()=>{
      resolve(new TextEncoder().encode(JSON.stringify(requests.map(r=>r.result))));db.result.close();
     };
     store.transaction.onabort=reject;
   };
 });
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join(',');
}
async function run(){
 const pack=campaign('offline/pack/index').compile(),generation=pack.manifest.generation;
 const dm=campaign('dm-house43').open(),engine=campaign('offline/sync/engine').bind(dm,generation);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'world75-house-'));
 let browser,peer,journal,page;
 try{
  journal=campaign('session-journal40').open(dir);
  const {play,revision,stamp,cp}=seed(dm,engine,journal);
  peer=campaign('offline/sync/desktop').open({directory:dir,dm,generation});
  const exchange=setup(pack,{chunks:0,batches:0,acks:0},peer);
  const read=f=>fs.readFileSync(path.resolve(__dirname,'../private/world75/baseline',f),'utf8');
  let html=read('ANDND-Play.html'),worker=read('house-worker.js');
  const original=hash(worker);
  browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):
    r.request().url()===new URL('/house-worker.js',url).href?r.fulfill({contentType:'text/javascript',body:worker}):r.abort());
  page=await ctx.newPage();page.setDefaultTimeout(45000);
  await page.exposeFunction('exchangeFixture',(id,raw)=>{
   const q=JSON.parse(raw),reply=JSON.parse(exchange(id,raw));
   if(q.op==='hello')Object.assign(reply,{batch:1,dm:48});
   return JSON.stringify(reply);
  });
  await page.addInitScript(require('./room-journey.cjs').install);
  await page.addInitScript(bridge,play);
  await page.goto(url);
  await page.waitForFunction(()=>fixture.held==='get'||fixture.fault);
  await page.tap('#session-resume-0');
  await page.evaluate(()=>fixture.release());
  await page.waitForFunction(rev=>fixture.view?.revision===rev,revision);
  assert(await page.evaluate(s=>fixture.view.stamp===s&&!fixture.fault&&!fixture.forbidden,stamp));
  const before=await page.evaluate(journalHash,play);
  await page.close();
  worker=campaign('offline/build-worker').build();
  html='<script>'+fs.readFileSync(path.resolve(__dirname,'../game/house-offline.js'),'utf8')+'</script>';
  page=await ctx.newPage();page.setDefaultTimeout(45000);
  await page.goto(url);
  await page.evaluate(async play=>{
    window.DMLink={hex:(s,n)=>s.length===n&&/^[0-9a-f]+$/.test(s)};
    window.offline=HouseOffline({online:()=>false,notify(){},exchange(){throw Error('offline')}});
    await offline.loaded();
    if(!offline.local(play))throw Error('unavailable');
  },play);
  // Normal boot may pin a rescue copy. The export itself must write nothing.
  const booted=await page.evaluate(journalHash);
  const result=await page.evaluate(async({play,stamp})=>{
    const first=await offline.departure(play,stamp);
    if(!first||await offline.departure(play,'stale')!==null)throw Error('stamp');
    const again=await offline.departure(play);
    if(JSON.stringify(first)!==JSON.stringify(again))throw Error('unstable');
    return JSON.stringify(first);
  },{play,stamp});
  assert.equal(hash(result),hash(JSON.stringify(departure(dm,engine,cp))));
  assert.equal(await page.evaluate(journalHash,play),before);
  assert.equal(await page.evaluate(journalHash),booted);
  // Make a real offline preference change and leave it queued. Departure
  // must read the new stamp without delivering or rewriting that operation.
  const q={play,stamp,op:'rules',operation:'e'.repeat(32),revision:0,width:390,values:{fastRun:true}};
  const updated=engine.entry(cp,q).next;
  const newStamp=await page.evaluate(async q=>(await offline.route(q)).stamp,q);
  const pending=await page.evaluate(journalHash);
  const changed=await page.evaluate(async({play,stamp,newStamp})=>{
    if(await offline.departure(play,stamp)!==null)throw Error('stale preference');
    return JSON.stringify(await offline.departure(play,newStamp));
  },{play,stamp,newStamp});
  assert.equal(hash(changed),hash(JSON.stringify(departure(dm,engine,updated))));
  assert.equal(await page.evaluate(journalHash),pending);
  console.log({original,worker:hash(worker),revision,bytes:result.length,unchanged:true,pendingUnchanged:true});
 }finally{await browser?.close();peer?.close();journal?.close();fs.rmSync(dir,{force:true,recursive:true})}
}
run().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1});
