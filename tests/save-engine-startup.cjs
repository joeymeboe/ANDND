'use strict';
// Run the unmodified Home, Resume and local worker router. Keep replies
// controllable so a second slot can stay blocked until after the first play.
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const first='a'.repeat(32),last='b'.repeat(32),orphan='c'.repeat(32);
const key='andnd.campaign.bookmarks.1';
const turn=()=>new Promise(resolve=>setTimeout(resolve,5));
async function run(innerWidth,mode){
 const messages=[],bookmarks=new Map([[key,JSON.stringify([first,last])]]);
 const document=new EventTarget();
 let bridge,campaign,screen;
 class Worker{
   constructor(){bridge=this}
   postMessage(m){messages.push(m)}
 }
 const ui={show(name){campaign.cleanup();screen=name},button:x=>x,page:x=>x,homePage:x=>x,esc:x=>x,copy:x=>x,note:x=>x};
 const context=vm.createContext({innerWidth,performance,setTimeout,clearTimeout,AbortController,Event,document,
   location:{origin:'https://appassets.androidplatform.net'},Worker,indexedDB:{},Area:{valid:A.ok},
   DMLink:{hex:x=>/^[a-f0-9]{32}$/.test(x)},OptionalRulesUI:()=>({act:()=>false}),
   CampaignCreator:()=>({act:()=>false,clear(){}}),
   localStorage:{getItem:k=>bookmarks.get(k)??null,setItem:(k,v)=>bookmarks.set(k,v)}});
 document.getElementById=id=>screen==='sessionHome'&&id==='session-new'?{}:null;
 for(const f of ['house-offline','session-ui'])vm.runInContext(fs.readFileSync('game/'+f+'.js','utf8'),context);
 const local=context.HouseOffline({online:()=>false,notify(){}});
 context.DMConnect={local,linked:()=>false,available:true,playable:id=>local.local(id),recovery:()=>null,
   status:()=>'',play:(q,s)=>local.route(q,s,()=>A.fail('host accessed'))};
 campaign=context.CampaignUI(ui);campaign.home();
 const reply=(m,v)=>bridge.onmessage({data:{id:m.id,ok:true,ready:true,extended:true,...v}});
 const status=m=>reply(m,{status:{ready:true,state:'synced',pending:0}});
 const scans=()=>messages.filter(m=>m.op==='status');
 const plays=()=>messages.filter(m=>m.op==='play');
 campaign.act('resume-0');campaign.act('resume-0');
 if(mode==='cancel')campaign.act('earlier');
 if(mode==='switch')campaign.act('resume-1');
 document.dispatchEvent(new Event('house-bookmarks'));
 reply(messages[0],{value:[first,last,orphan]});
 await turn();
 const chosen=mode==='switch'?last:first;
 A.equal(scans()[0].play,chosen);
 status(scans()[0]);await turn();
 if(mode==='cancel'){A.equal(plays().length,0);A.equal(screen,'sessionEarlier')}
 else{
   A.equal(plays().length,1);A.equal(plays()[0].play,chosen);
   A.equal(plays()[0].command.width,innerWidth);
   A.equal(screen,'sessionWait');A.ok(messages.indexOf(plays()[0])<messages.indexOf(scans()[1]));
 }
 status(scans()[1]);await turn();
 A.equal(scans()[2].play,orphan);
 if(mode==='cancel')reply(scans()[2],{ok:false,reason:'LOCAL_READ'});
 else status(scans()[2]);
 await local.loaded();
 A.equal(scans().length,3);
 A.deepEqual(JSON.parse(bookmarks.get(key)),mode==='cancel'?[first,last]:[first,last,orphan]);
 A.equal(local.needsCopy(),false);
 if(mode==='cancel')A.match(local.label(orphan),/unavailable/);
 campaign.cleanup();
}
(async()=>{
 for(const width of [320,390])for(const mode of ['open','cancel','switch'])await run(width,mode);
 console.log('PASS Home and Resume at 320/390, selected first, repeat tap, changed slot, cancellation, orphan recovery and damaged orphan');
})().catch(e=>{console.error(e);process.exitCode=1});

// Deterministic cache lifecycle with deferred storage, no network or clock.
async function cacheLifecycle(){
 const play=first,build='fixture',generation='generation';
 let reads=0,primes=0,captures=0,hot=false,late;
 const value={ledger:{},dice:{}};
 const record={build,text:JSON.stringify(['andnd.house.loading.1',build,generation,play,value])};
 const timers=new Map(),results=[];
 const context=vm.createContext({TextEncoder,crypto:{subtle:{verify:async()=>true}},
   setTimeout:(fn,ms)=>{timers.set(ms,fn);return ms},clearTimeout:ms=>timers.delete(ms),
   indexedDB:{open(){
     const req={result:{transaction(){
       const tx={objectStore:()=>({get(key){
         const finish=()=>queueMicrotask(()=>tx.oncomplete());
         if(key===play&&++reads===1)late=finish;else finish();
         return {result:key===play?record:{}};
       }})};
       return tx;
     }}};
     queueMicrotask(()=>req.onsuccess());return req;
   }}});
 const runtime={prime(){primes++;hot=true;return 'head'},hasHead:()=>hot,
   captureHead:()=> 'head',capture(){captures++}};
 const cache=vm.runInContext(fs.readFileSync('campaign/offline/loading.js','utf8')+'\nLoadingCheckpoints',context)(build,generation);
 const stage=(n,r)=>{if(n===7&&r)results.push(r)};
 const attempt=cache.load(runtime,play,stage);
 await new Promise(resolve=>setImmediate(resolve));
 timers.get(1000)();await attempt;late();
 await new Promise(resolve=>setImmediate(resolve));
 A.equal(primes,0);A.deepEqual(results,[6]);
 await cache.load(runtime,play,stage);
 await cache.load(runtime,play,stage);
 A.equal(reads,2);A.equal(primes,1);
 cache.save(runtime,play,'raw',true);await timers.get(0)();
 A.equal(captures,0);
 hot=false;await cache.load(runtime,play,stage);
 A.equal(reads,3);A.equal(primes,2);A.deepEqual(results,[6,7,7]);
 console.log('PASS late completion ignored, retry, warm hit, no duplicate capture and evicted head reload');
}
cacheLifecycle().catch(e=>{console.error(e);process.exitCode=1});
