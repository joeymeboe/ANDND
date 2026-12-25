'use strict';
// Fresh workers across upgrades, plus a repeated warm resume. No host, network, player data or production counters.
const A=require('node:assert/strict'),{chromium}=require('playwright');
const api=require('../campaign/offline/pack/index.cjs'),{setup}=require('./house42-play.cjs');
async function main(){
 const pack=api.compile(),generation=api.generation,exchange=setup(pack,{batches:0,chunks:0,acks:0});
 const dm=require('../campaign/dm-house43.cjs').open(),K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
 const source=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
 const play='a'.repeat(32),id=i=>i.toString(16).padStart(32,'0');
 let raw=null,n=1;
 const phone=require('../campaign/offline/sync/phone.cjs').open({dm,generation,store:{
   read:()=>raw,write:(p,old,text)=>{A.equal(p,play);A.ok(old===raw);raw=text}
 }});
 let cp=phone.commit({op:'new',play,seed:17,width:390,operation:id(n++),draft:K.party(K.defaults('fighter'),K.defaults('wizard'))});
 function advance(count){
   while(count--){
     const {view,stamp}=source.inspect(cp);
     cp=phone.commit({op:'choose',play,operation:id(n++),stamp,width:390,choice:view.actions.find(a=>a.verb==='switch').id});
   }
   return raw;
 }
 const first=advance(12),latest=advance(3);
 const marker='function choose(saved,input,spatial=true,prior=false,recordEngagement=!legacyStance){';
 const {build,policy}=require('../campaign/offline/build-worker.cjs');
 const reader=require('../campaign/offline/runtime/bundle.cjs'),graph=reader.graph();
 const bundle=build(),runtime=reader.assemble(graph);
 const apk=version=>require('node:child_process').execFileSync('unzip',['-p','ANDND-0.'+version+'.apk','assets/house-worker.js'],{encoding:'utf8',maxBuffer:8*1024*1024});
 const legacy=apk(168),v2=apk(169);
 const sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
 function checkSource(worker){
   const source=worker.slice(worker.indexOf("(()=>{'use strict';"),worker.indexOf('\n;\nconst loadingBuild="'));
   A.ok(worker.includes('const loadingBuild="'+sha(source)+'"'));return source;
 }
 const identity=policy(graph);
 A.ok(runtime===checkSource(bundle));
 A.equal(sha(checkSource(legacy)),'30f4c340753979a91eff265cd1f4e5aa16549cce0240a236e91ed6080478dce2');
 A.equal(identity.legacy,sha(checkSource(legacy)),'Review target '+identity.build);
 const prior=checkSource(v2);
 A.equal(sha(prior),'0d16c0ac5bc9c2eb0af8d3697b734b557c23fd1f76e1e2f1185b17a148d5c4e3');
 A.ok(identity.v2&&v2.includes('"build":"'+identity.v2+'"'));
 // Verify the exact APK delta outside the reviewed phone factory and two
 // private envelope accessors. Keep every reducer and shim in the comparison.
 function withoutPhone(text){
   const start=text.indexOf('"campaign/offline/sync/phone.cjs":function(');
   const end=text.indexOf('\n},\n"',start);
   A.ok(start>0&&end>start);
   return text.slice(0,start)+text.slice(end);
 }
 const normalized=runtime.replace("load('campaign/offline/sync/phone.cjs').localData(play,raw)",'JSON.parse(raw).data')
   .replace("load('campaign/offline/sync/phone.cjs').localData(play,options.store.read(play))",'JSON.parse(options.store.read(play)).data');
 A.equal(sha(withoutPhone(prior)),sha(withoutPhone(normalized)));
 const display='game/world72-scenery.js',rules='campaign/dm-house43.cjs';
 function vary(id,same,base=graph){
   const sources=new Map(base.sources);
   A.ok(sources.has(id));
   sources.set(id,sources.get(id)+'\nthrow Error();');
   const x=policy(base),next=policy({...base,sources});
   A.equal(next.build===x.build,same);A.equal(!!next.legacy,same);A.equal(!!next.v2,same);
 }
 vary(display,true);vary('campaign/room-art31.cjs',true);vary(rules,false);
 const imports=structuredClone(graph.imports);
 imports[rules]['./scenery']=display;
 vary(display,false,{...graph,imports});
 // Abort only the candidate replacement transaction, after staging both writes.
 const interrupted=bundle.replace('s.put(record,play);written=true;', "s.put(record,play);s.transaction.abort();postMessage({aborted:true});");
 A.ok(interrupted!==bundle);
 A.ok(bundle.includes(marker));
 const worker=script=>script.replace(marker,marker+'globalThis.counter=(globalThis.counter||0)+1;')+
   '\n;const send=globalThis.postMessage.bind(globalThis);globalThis.postMessage=(m,...args)=>send({...m,calls:globalThis.counter||0},...args);';
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
 try{
   const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url().includes('/house-worker.js')?
     r.fulfill({contentType:'text/javascript',body:worker(({old:legacy,v2,abort:interrupted})[new URL(r.request().url()).search.slice(1)]||bundle)}):r.fulfill({contentType:'text/html',body:'<body></body>'}));
   const page=await ctx.newPage();
   await page.exposeFunction('chunk',offset=>JSON.parse(exchange('fixture',JSON.stringify({op:'house-read',v:2,generation,offset,count:16}))).chunks);
   await page.goto('https://appassets.androidplatform.net/ANDND-Play.html');
   const proof=await page.evaluate(async({play,first,latest,manifest})=>{
     let w,serial=0;
     function cold(version=''){w?.terminate();w=new Worker('/house-worker.js?'+version)}
     const call=(op,data={})=>new Promise((resolve,reject)=>{
       w.onmessage=({data:r})=>r.ok?resolve(r):reject(Error(op+' '+(r.reason||'unavailable')));
       w.onerror=e=>reject(Error(e.message));
       w.postMessage({op,id:++serial,...data});
     });
     cold();await call('load');
     let offset=(await call('offset',{manifest})).value;
     while(offset<manifest.size)offset=(await call('append',{manifest,chunks:await chunk(offset)})).value;
     const open=name=>new Promise((resolve,reject)=>{
       const req=indexedDB.open('andnd.house.'+name);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
     });
     const access=(db,store,key,value)=>new Promise((resolve,reject)=>{
       const tx=db.transaction(store,value===undefined?'readonly':'readwrite'),s=tx.objectStore(store);
       const request=value===undefined?s.get(key):s.put(value,key);
       tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
     });
     const db=await open('saves.2'),journal=(key,value)=>access(db,'plays',key,value);
     async function resume(raw,seed,version='',options={}){
       cold(version);await call('load');
       if(seed){await journal(play,raw);await journal([play,1],raw)}
       await call('status',{play});
       const aborted=version==='abort'&&new Promise((resolve,reject)=>{
         const timer=setTimeout(()=>reject(Error('replacement not attempted')),10000);
         w.addEventListener('message',e=>{if(e.data.aborted){clearTimeout(timer);resolve(true)}});
       });
       const r=await call('play',{play,command:{op:'resume',play,width:390,...options}});
       if(aborted)await aborted;
       if(await journal(play)!==raw||await journal([play,1])!==raw)throw Error('save changed');
       return r;
     }
     const a=await resume(first,true,'old'),cache=await open('loading.1');
     async function point(old,repair=false){
       for(let i=0;i<100;i++){
         const item=await access(cache,'points',play);
         if(item&&item.text!==old&&(!repair||new Uint8Array(item.mac)[0]!==new Uint8Array(after.mac)[0]))return item;
         await new Promise(resolve=>setTimeout(resolve,20));
       }
       throw Error('checkpoint missing');
     }
     const cacheAt=(key,value)=>access(cache,'points',key,value);
     const prev=[play,'previous'],before=await point();
     const aborted=await resume(first,false,'abort');
     if((await cacheAt(play)).text!==before.text||await cacheAt(prev))throw Error('partial rotation');
     const b=await resume(first,false),updated=await point(before.text);
     if((await cacheAt(prev)).text!==before.text||updated.build===before.build)throw Error('legacy not retained');
     const repeat=await resume(first,false);
     const warm=await call('play',{play,command:{op:'resume',play,width:390}});
     const c=await resume(latest,true),after=await point(updated.text);
     if((await cacheAt(prev)).text!==updated.text)throw Error('prior generation lost');
     new Uint8Array(after.mac)[0]^=1;
     await cacheAt(play,after);
     const d=await resume(latest,false);await point(null,true);
     // Compare owner, pack and unknown reader checks with valid test signatures.
     const key=await cacheAt('signing'),bad=[];
     for(const index of [1,2,3]){
       const parts=JSON.parse(updated.text);parts[index]='0'.repeat(parts[index].length);
       const text=JSON.stringify(parts),mac=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text));
       await cacheAt(prev,after);await cacheAt(play,{build:parts[1],text,mac});
       bad.push(await resume(latest,false));
       await point(text);
     }
     await cacheAt(prev,after);await cacheAt(play,before);
     const recovered=await resume(first,true,'',{rollOperation:'f'.repeat(32)});
     await point(before.text);
     await cacheAt(prev,after);
     const v2start=await resume(first,false,'v2');
     const issued=await pointBeforeUpgrade();
     async function pointBeforeUpgrade(){
       const current=await cacheAt(play);
       return current.build===updated.build?point(current.text):current;
     }
     if(issued.build===before.build||issued.build===updated.build)throw Error('missing 0.169 proof');
     const upgraded=await resume(first,false);
     await point(issued.text);
     if((await cacheAt(prev)).text!==issued.text)throw Error('0.169 proof lost');
     const same=(x,y)=>JSON.stringify(x.value)===JSON.stringify(y.value);
     return {calls:[a,aborted,b,repeat,warm,c,d,...bad,recovered,v2start,upgraded].map(x=>x.calls),
       same:[aborted,b,repeat,warm,recovered,v2start,upgraded].every(x=>same(a,x))&&[d,...bad].every(x=>same(c,x)),
       advanced:b.value.stamp!==c.value.stamp,mirrors:true};
   },{play,first,latest,manifest:pack.manifest});
   A.deepEqual(proof,{calls:[12,0,0,0,0,3,3,15,15,15,12,12,0],same:true,advanced:true,mirrors:true});
   console.log('PASS 0.168 and 0.169, aborted migration, upgrade, cold, warm, suffix, fallback, version, pack, owner, recovery',proof);
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack?.slice(-1000));process.exitCode=1});
