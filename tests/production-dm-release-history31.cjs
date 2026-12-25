// Isolate the long-play gap across both signed HTML documents. All requests
// are fulfilled from local pins. No device, Android files or player profiles.
'use strict';
const a=require('node:assert/strict'),{chromium}=require('playwright');
const signed=require('./pinned-android-html.cjs'),pins=require('./production-dm-releases.cjs');
const history=require('./production-dm-history31.cjs');
const docs=new Map(['0.30','0.31'].map(v=>[v,signed(v)]));
const url='https://appassets.androidplatform.net/ANDND-Play.html';
let stage='start';
async function test(){
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const ctx=await b.newContext({isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',viewport:{width:360,height:740}});
  let current,p,other=0;
  const visited=[];
  await ctx.route('**/*',async route=>{
    const r=route.request();
    if(r.url()!==url||!r.isNavigationRequest()){other++;return route.abort()}
    visited.push(current);
    await route.fulfill({status:200,contentType:'text/html',body:docs.get(current)});
  });
  const open=async v=>{
    current=v;p=await ctx.newPage();p.on('pageerror',()=>other++);
    await p.goto(url);
    a(await p.evaluate(v=>document.documentElement.outerHTML.includes('ANDND · '+v),v));
    await p.waitForFunction(()=>!!AreaUI.vault,null,{timeout:6000});
  };
  const invoke=(mode,s=null)=>p.evaluate('('+history.run.toString()+')(Area,AreaPlay,AreaStore,Square,AreaUI.vault,'+JSON.stringify(mode)+','+JSON.stringify(s)+')');
  stage='old';
  await open('0.30');
  for(const id of ['beginQuest','pause','adventures','ferry'])await p.locator('#'+id).tap({timeout:8000});
  await p.waitForFunction(()=>AreaUI.vault.data.slots.length===1);
  const one=await invoke('write',history.sample());
  a.equal(one.neighbors.length,1);a.equal(one.history,515);
  const archive=await p.evaluate(()=>AreaStore.backup(AreaUI.vault.data.slots.at(-1),'synthetic test example'));
  await p.close();
  stage='upgrade';await open('0.31');a.deepEqual(await invoke('read'),one);
  const restored=await p.evaluate(async a=>{
     const slot=AreaUI.vault.data.slots.at(-1);
     const dest=await AreaStore.restore(a,'synthetic test example',[slot.area]);
     return Area.hash(Area.canonical(dest));
  },archive);
  a.equal(restored,one.walk);
  stage='reject';
  const result=await p.evaluate('('+history.recover.toString()+')(Area,AreaStore,AreaUI.vault)');
  a.deepEqual(result,{restored:one.walk,refused:3});
  a.deepEqual(await invoke('finish'),one);await p.close();
  stage='cold';
  await open('0.31');
  const after=await p.evaluate(()=>AreaUI.vault.data.slots.map(x=>Area.hash(Area.canonical(AreaStore.inspect(x,true)))));
  a.deepEqual(after,[...one.neighbors,one.finish]);
  a.equal(await p.evaluate(()=>AreaUI.vault.data.active),one.selected);
  a.deepEqual(visited,['0.30','0.31','0.31']);a.equal(other,0);
  for(const [v] of docs)console.log('PASS',v,'signed APK',pins[v][0],'HTML',pins[v][1]);
  console.log('PASS 515 receipts, encrypted 0.30 backup on 0.31 and new round trip, three refused imports, original selection and neighbor, one landing, cold reopen',one.walk,one.finish);
  console.log('Signed HTML under isolated Chromium. Zero external requests. Native Android export and upgrade have separate receipts.');
 }finally{await b.close()}
}
test().catch(e=>{console.error('STOP',stage,e.name,(e.stack||'').split('\n').slice(1,5).map(s=>s.match(/:(\d+):\d+/)?.[1]));process.exitCode=1});
