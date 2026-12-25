'use strict';
// A closed VM with the signed-worker source and the compiled generation.
// Both directions cross a string boundary. Never emit party or room data.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const P=require('../campaign/offline/pack/index.cjs'),bundle=require('../campaign/offline/runtime/bundle.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sync-join-'));
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const {zeroTier}=require('../campaign/reply-limits.cjs');
let sync,store,desktop;
try{
 const pack=P.compile(),generation=P.generation;
 const dm=require('../campaign/dm-house43.cjs').open(),play='3'.repeat(32);
 sync=require('../campaign/offline/sync/desktop.cjs').open({dm,generation,directory:dir});
 desktop=require('../campaign/session-desktop40.cjs').openCampaigns(dir,dm,C.house43);
 store=require('../campaign/offline/sync/sqlite.cjs').open(path.join(dir,'worker'));
 const handle=q=>desktop.handle(q,false,false,zeroTier,false,true,true);
 const initial=handle({op:'new',play,width:320,draft:K.party(K.defaults('fighter'),K.defaults('wizard'))});
 const context=vm.createContext({TextEncoder,TextDecoder,atob,btoa,crypto:globalThis.crypto,play,generation,store,
   payload:pack.bytes,manifestText:JSON.stringify(pack.manifest),exchange:q=>JSON.stringify(sync.handle(JSON.parse(q)))});
 const src=bundle.build();
 vm.runInContext('globalThis.structuredClone=x=>x===undefined?x:JSON.parse(JSON.stringify(x));'+src,context);
 const run=s=>vm.runInContext(s,context);
 run(`const runtime=HouseRuntime.install(new Uint8Array(payload),JSON.parse(manifestText));
   const phone=runtime.sync({generation,store});
   function reconcile(id){let n=0;for(;;){
     const q=phone.request(id),r=JSON.parse(exchange(JSON.stringify(q)));
     if(!phone.receive(q,r))break;
     if(++n>30)throw Error('No progress');
   }}
   reconcile(play);
   const v=phone.play({op:'resume',play,width:320});`);
 A.equal(run('v.stamp'),initial.stamp);
 run(`const moved=phone.play({op:'choose',play,width:320,operation:'a'.repeat(32),stamp:v.stamp,choice:v.actions.find(a=>a.verb==='go').id});
   reconcile(play)`);
 const after=handle({op:'resume',width:320,play});
 A.equal(run('moved.stamp'),after.stamp);A(after.pending);
 A.equal(run("phone.status(play).state"),'synced');
 context.partyText=JSON.stringify(K.party(K.defaults('wizard'),K.defaults('fighter')));
 run(`const second='6'.repeat(32);
   const off=phone.play({op:'new',play:second,width:390,operation:'7'.repeat(32),draft:JSON.parse(partyText)});
   reconcile(second)`);
 A.equal(run('off.stamp'),handle({op:'resume',play:'6'.repeat(32),width:390}).stamp);
 console.log(JSON.stringify({worker:'ok',reader:dm.revision,generation,steps:after.revision}));
}catch(e){
 console.error(e.name,e.stack.split('\n').filter(x=>x.trim().startsWith('at ')).slice(0,8).map(x=>x.slice(0,140)));process.exitCode=1;
}finally{store?.close();sync?.close();desktop?.close();fs.rmSync(dir,{recursive:true,force:true})}
