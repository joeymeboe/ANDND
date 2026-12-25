'use strict';
// Isolated Chromium only. A fresh context owns the signed data and synthetic
// party. No writes to deployment paths or persistent browser profiles.
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const root=path.resolve(__dirname,'../../..'),mod=name=>require(path.join(root,name));
const url='https://appassets.androidplatform.net/ANDND-Play.html',origin=new URL(url).origin;
const api=mod('campaign/offline/pack/index.cjs');
function prior(){
 const name=path.join(root,'private/architecture-audit/5.3/inventory/prior.json');
 assert.equal(fs.realpathSync(name),name);
 const text=fs.readFileSync(name,'utf8');
 assert.equal(require('node:crypto').createHash('sha256').update(text).digest('hex'),'9e223eeaaf65fb8693e30d1cb7c61e925f89090c08a16d0026b970bf6589d796');
 return text;
}
function makeSave({play='5'.repeat(32),width=390,seed=2,draft,campaign,commands=[]}={}){
 const K=mod('campaign/game-runtime.cjs').Characters.house43.creator;
 const dm=mod('campaign/dm-house43.cjs').open(),generation=api.generation;
 const engine=mod('campaign/offline/sync/engine.cjs').bind(dm,generation);
 let raw=null;
 const phone=mod('campaign/offline/sync/phone.cjs').open({dm,generation,store:{
  read:id=>{assert.equal(id,play);return raw},write:(id,expected,value)=>{assert.equal(id,play);assert.equal(expected,raw);raw=value}
 }});
 draft??=K.party(K.adjust({...K.defaults('mystic'),picks:{'mystic-order':['faceless'],'mystic-disciplines':['exp-soul-reaper']}}),K.defaults('pugilist'));
 let cp=phone.commit({op:'new',play,operation:'1'.repeat(32),seed,width,draft,...(campaign?{campaign}:{})});
 for(const [n,select] of commands.entries()){
  const {view,stamp}=engine.inspect(cp),choice=select(view);
  assert(view.actions.some(r=>r.id===choice));
  cp=phone.commit({op:'choose',play,operation:(n+2).toString(16).padStart(32,'0'),width,choice,stamp});
 }
 return raw;
}
async function prepare(){
 const html=mod('game/build.cjs').assemble(),worker=mod('campaign/offline/build-worker.cjs').build(),pack=api.compile();
 async function install(browser,{raw=prior(),width=390,height=844,baseOnly=false,setup}={}){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',isMobile:true,hasTouch:true,viewport:{width,height}});
  try{
   await context.route('**/*',r=>{
    const u=r.request().url();
    if(u===url)return r.fulfill({contentType:'text/html',body:html});
    if(u===origin+'/house-worker.js')return r.fulfill({contentType:'text/javascript',body:worker});
    if(u===origin+'/fixture')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic bootstrap</title>'});
    return r.abort();
   });
   const init=await context.newPage();await init.goto(origin+'/fixture');
   await init.evaluate(async({manifest,raw})=>{
    const w=new Worker('/house-worker.js');let id=0;
    window.submit=m=>new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Worker preparation timeout')),30000);
     w.onerror=()=>{clearTimeout(timer);reject(Error('Worker preparation failed'))};
     w.onmessage=({data})=>{clearTimeout(timer);data.ok?resolve(data):reject(Error(data.reason))};
     w.postMessage({...m,id:++id});
    });
    window.append=chunks=>window.submit({op:'append',manifest,chunks}).then(r=>r.ready);
    await window.submit({op:'offset',manifest});
    if(raw){
     const {play}=JSON.parse(raw).data;
     await new Promise((resolve,reject)=>{
      const req=indexedDB.open('andnd.house.saves.2',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('plays');
      req.onerror=()=>reject(Error('IDB failed'));
      req.onsuccess=()=>{
       const db=req.result,tx=db.transaction('plays','readwrite',{durability:'strict'}),s=tx.objectStore('plays');
       s.add(raw,play);s.add(raw,[play,1]);
       tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(Error('fixture write'));
      };
     });
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    }
   },{manifest:pack.manifest,raw});
   if(baseOnly){
    const manifest={...pack.manifest,files:pack.manifest.files.slice(0,69),size:12424456,generation:mod('campaign/offline/pack/read.cjs').journalGeneration};
    const base=pack.bytes.subarray(0,manifest.size);
    assert.equal(require('node:crypto').createHash('sha256').update(base).digest('hex'),manifest.generation);
    await init.evaluate(({manifest,body})=>new Promise((resolve,reject)=>{
     const db=indexedDB.open('andnd.house.packs.2',1);
     db.onsuccess=()=>{
      const tx=db.result.transaction('packs','readwrite',{durability:'strict'}),s=tx.objectStore('packs');
      const bytes=Uint8Array.from(atob(body),x=>x.charCodeAt(0));
      s.add({bytes,manifest},[manifest.generation,'verified']);
      s.add({offset:manifest.size,stamp:'1'.repeat(32)},[manifest.generation,'progress']);
      tx.oncomplete=()=>{db.result.close();resolve()};tx.onabort=()=>reject(Error('base storage'));
     };
    }),{manifest,body:base.toString('base64')});
   }
   let ready=baseOnly;
   for(let pos=0;!baseOnly&&pos<pack.manifest.size;){
    const chunks=[];
    while(pos<pack.manifest.size&&chunks.length<16){
     chunks.push(api.chunk(pack,api.generation,pos));pos+=api.chunkSize;
    }
    ready=await init.evaluate(chunks=>window.append(chunks),chunks);
   }
   assert(ready);await init.close();
   if(setup)await setup(context);
   else await context.addInitScript(()=>{window.ZeroLink={ready:()=>true,cancel(){},send(){return false}}});
   const page=await context.newPage();page.setDefaultTimeout(30000);
   await page.goto(url);
   await page.waitForFunction(()=>typeof DMConnect!=='undefined'&&DMConnect.local?.ready);
   return {context,page,play:raw&&JSON.parse(raw).data.play};
  }catch(e){await context.close();throw e}
 }
 return {html,worker,pack,install,makeSave,prior};
}
module.exports={prepare,prior,makeSave,url};
if(require.main===module)(async()=>{
 const kit=await prepare();
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const {context,page,play}=await kit.install(browser);
  assert(await page.evaluate(id=>DMConnect.playable(id),play));
  console.log('Ready',kit.html.length,kit.worker.length,kit.pack.manifest.files.length);
  await context.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e).slice(0,350));process.exitCode=1});
