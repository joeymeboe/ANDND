// A suspended trial from the old app must stay untouched at every launch.
// Use WebView's fixed site origin in a disposable, offline Chromium context.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const Trials=require('../game/trials.js');
function oldSaves(){
 const values=new Map([
   ['andnd.spell-practice.v1',JSON.stringify({slots:[2,3,1],sort:'recent'})],
   ['briarwick.hud.v1',JSON.stringify({portrait:{journal:{x:.75,y:.76,scale:1,opacity:.8}},landscape:{}})]
 ]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const hero=Trials.save(storage,null,Trials.create());
 Trials.save(storage,hero,Trials.start(hero.state));
 assert(Trials.load(storage).state.battle);
 return [...values].map(([name,value])=>({name,value}));
}
const resumeLegacyDuel=require('./legacy-duel.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const origin='https://appassets.androidplatform.net',url=origin+'/ANDND-Play.html',errors=[];
   const legacy=oldSaves();
   const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844},
     storageState:{cookies:[],origins:[{origin,localStorage:legacy}]}});
   p.on('pageerror',error=>errors.push(error.message));p.setDefaultTimeout(15000);
   await p.route(url,route=>route.fulfill({path:path.resolve('ANDND-Play.html'),contentType:'text/html; charset=utf-8'}));
   await p.goto(url);
   const tap=id=>p.locator('#'+id).tap();
   const ready=async()=>{
     await p.waitForFunction(()=>document.getElementById('opening').hidden);
     assert.equal(p.url(),url);
     assert.deepEqual(await p.evaluate(keys=>keys.map(name=>({name,value:localStorage.getItem(name)})),
       legacy.map(entry=>entry.name)),legacy,'legacy save bytes changed');
     assert.deepEqual(await p.evaluate(()=>[typeof Trials,typeof Lantern,typeof Travel,typeof Layout]),
       Array(4).fill('undefined'),'retired systems still loaded');
   };
   await ready();
   await tap('pickFighter');
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
   await p.reload();await ready();
   assert.equal(await p.evaluate(()=>paused),'creation');
   await tap('beginQuest');
   assert.deepEqual(await p.evaluate(()=>[paused,Bell.state.scene]),['','street']);
   await tap('interact');
   await p.waitForFunction(()=>Bell.state.walk?.talk);
   await p.reload();await ready();
   await p.waitForFunction(()=>paused==='dialogue');
   await tap('accept');
   await p.reload();await ready();
   assert.deepEqual(await p.evaluate(()=>[paused,story]),['',1]);
   await tap('interact');await resumeLegacyDuel(p);await p.reload();await ready();
   assert.deepEqual(await p.evaluate(()=>[paused,Bell.state.scene]),['','fight']);
   await tap('pause');await tap('retreat');await tap('return');
   await tap('interact');
   const last=await p.evaluate(()=>{
     const s=Bell.state;
     const key=BellSave.key+'.'+(s.revision%2);
     const prior=localStorage.getItem(BellSave.key+'.'+(1-s.revision%2));
     localStorage.setItem(key,'damaged');
     return JSON.parse(JSON.parse(prior).body);
   });
   await p.reload();await ready();
   assert.deepEqual(await p.evaluate(()=>Bell.state),last);
   assert.match(await p.locator('#toast').innerText(),/intact/);
   await p.evaluate(()=>{
     const general=Storage.prototype.setItem;
     Storage.prototype.setItem=function(key,value){
       if(key.startsWith(BellSave.key))throw Error('No more space');
       return general.call(this,key,value);
     };
   });
   await tap('interact');await p.locator('#reloadQuest').waitFor();
   assert.equal(await p.evaluate(()=>Bell.failed),true);
   await Promise.all([p.waitForEvent('load'),tap('reloadQuest')]);await ready();
   assert.equal(await p.evaluate(()=>Bell.failed),false);
   assert.deepEqual(await p.evaluate(()=>Bell.state),last);
   assert.deepEqual(errors,[]);
   console.log('PASS quest-only startup with legacy saves intact, resumed approach and fight, recovered damaged slot and denied write');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
