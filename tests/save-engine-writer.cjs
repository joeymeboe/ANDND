'use strict';
// Disposable Chromium origin. Run the actual router, walks, strict journal
// and snapshot outbox with a deterministic synthetic gameplay reducer.
const fs=require('node:fs'),{chromium}=require('playwright');
async function test(){
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 try{
   const page=await browser.newPage();
   await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<title>fixture</title>'}));
   await page.goto('https://fixture.invalid/');
   const source=name=>fs.readFileSync(require.resolve('../campaign/offline/'+name+'.js'),'utf8');
   const worker=source('worker').replace(' async function journal(play,change){',
     ' async function journal(play,change){ await barrier(play,change);')
     .replace(' let queue=Promise.resolve();',' hooks({journal,transaction,heads}); let queue=Promise.resolve();');
   const summary=await page.evaluate(async({worker,outbox})=>{
     let stage='boot';
     const timeout=new Promise((_,fail)=>setTimeout(()=>fail(Error('Stalled '+stage)),10000));
     async function run(){
       const check=(x,why)=>{if(!x)throw Error(why)};
       const play='1'.repeat(32),second='2'.repeat(32);
       const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),
         v=>v.toString(16).padStart(2,'0')).join('');
       const seal=async data=>JSON.stringify({data,seal:await hash(JSON.stringify(data))});
       const read=raw=>typeof raw==='string'?JSON.parse(raw).data:raw;
       let first=null,api,counter=0,seq=0,reads=0,started,release,quota=false;
       const writes=[],events=[],pending=new Map();
       function stall(background=false){
         let wake;
         started=new Promise(r=>{wake=r});
         const wait=new Promise(r=>{release=r});
         first=async change=>{
           if(!!change.background!==background)return;
           first=null;wake();await wait;
         };
       }
       async function barrier(id,change){
         if(!change){reads++;return}
         if(!change.background)writes.push(read(change.after).local.revision);
         if(first)await first(change);
         if(quota)throw Error('LOCAL_QUOTA');
       }
       const view=n=>({revision:n,stamp:'v'+n,actor:'hero',actions:[{id:'act',verb:'look'}],
         frame:{floor:{world:[0,0,0],offset:[0,0,0]}}});
       const WaypointTree={read({revision:n}){
         const points=[[n,0,0],[n+1,0,0],[n+2,0,0]];
         return {points,here:points[0],targets:new Map([[points[1].join(),{path:[1],choice:'step'}],
           [points[2].join(),{path:[1,2],choice:'step'}]])};
       }};
       const app={extended:true,close(){},sync({store}){
         let future;
         const load=()=>read(store.read(play));
         function advance(data){
           const prev=data?.local,revision=(prev?.revision??0)+1;
           const local={play,digest:'d'+revision,revision,prefs:{revision:0}};
           return Object.freeze({...data,play,local,reports:[],queue:[...data?.queue??[],{base:prev?.digest??null,after:local.digest}]});
         }
         return {
           status(id){
             const pending=read(store.read(id))?.queue.length??0;
             return {ready:true,state:pending?'pending':'synced',pending};
           },
           receive(request,reply){
             check(!store.live&&reply.state==='checkpoint','expected sealed transfer');
             store.write(request.play,store.read(request.play),reply.raw);
             return false;
           },
           play(q){
             const data=future?.at(-1)??load();
             check(store.live&&!data?.conflict,'expected playable live store');
             if(q.op==='resume')return view(data.local.revision);
             check(!data||q.stamp==='v'+data.local.revision,'stale stamp');
             const result=advance(data);
             if(future)future.push(result);
             else store.write(play,store.read(play),result);
             return view(result.local.revision);
           },
           begin(){
             future=[];
             return {publish(n){store.write(play,store.read(play),future.splice(0,n).at(-1))},close(){future=null}};
           },
           arrival(_,n){return view((future[n-1]??load()).local.revision)},
           encodeLocal:(_,v)=>seal(v),
           prepareReceipt(id,before,after){
             check(id===play&&read(before).local.digest===read(after).local.digest,'wrong base');
             return data=>({...read(after),local:data.local,queue:data.queue.slice(read(before).queue.length),synced:false});
           }
         };
       }};
       const send=data=>globalThis.onmessage({data});
       function post(data){
         if(data.status)check(data.status.seq>seq&&(seq=data.status.seq),'status sequence');
         if(data.saveState){
           check(!data.value&&!data.change,'leaked view');
           events.push(data.status);return;
         }
         const {id}=data;
         if(data.arrival){send({op:'land',id,at:data.arrival,version:0});return}
         if(data.rows)return;
         if(data.accepted)send({op:'reach',id,count:data.accepted,end:true,accepted:true,version:0});
         pending.get(id)(data);pending.delete(id);
       }
       function open(){
         seq=0;
         new Function('LoadingCheckpoints','loadingBuild','postMessage','WaypointTree','barrier','hooks',
           outbox+'\n'+worker)(()=>({save(){},load(){}}),1,post,WaypointTree,barrier,x=>api=x);
       }
       globalThis.HouseInstall={load:async()=>app};globalThis.HouseRuntime={pack:{generation:'test',identity:{}}};
       const call=(op,extra={})=>new Promise(resolve=>{
         const id=++counter;stage=id+' '+op;
         pending.set(id,resolve);
         send({id,play,op,acquiring:true,...extra});
         if(extra.stop)send({id,op:'reach',count:1,end:true});
       });
       const act=(op,n,stop=false)=>call('play',{stop,command:{op,play,width:320,operation:'a'.repeat(32),
         stamp:'v'+n,target:2,choice:op==='walk'?'step':'act'}});
       const get=key=>api.transaction(false,(s,done)=>{const q=s.get(key);q.onsuccess=()=>done(q.result)});
       open();stall();
       check((await act('new',0)).status.saving,'new blocked');await started;
       const initial=reads,draining=call('retrySave');
       check((await act('choose',1)).value.revision===2,'action stalled');
       const walk=await act('walk',2);
       check(walk.accepted===2&&walk.value.revision===4&&walk.status.saving,'landing');
       check((await act('walk',4,true)).value.revision===5,'stop');
       check((await act('choose',5)).value.revision===6,'immediate choice');
       const hotReads=reads-initial;
       check(hotReads===0&&writes.join()==='1'&&!await get(play),'hot read or concurrent write');
       check(!(await call('play',{play:second,command:{op:'new'}})).ok,'slot replacement');
       release();
       check(!(await draining).status.saving&&writes.join()==='1,6','drain order');
       const raw=await get(play);
       check(raw===await get([play,1])&&read(raw).queue.length===6&&read(await get([play,2])).local.revision===1,'mirror');
       open();
       check((await act('resume')).value.revision===6,'cold restore');
       const request=(await call('request',{snapshot:true})).value;
       const job=await get([play,'snapshot-1']);
       const reply={...job,play,state:'backed'};
       stall(true);
       const ack=call('receive',{snapshot:true,request,reply});await started;
       check((await act('choose',6)).value.revision===7,'backup blocked play');
       release();
       check((await ack).status.pending===1,'late ack');
       check((await call('retrySave')).status.pending===1,'lost suffix');
       const prefix=await get(play);
       check(read(prefix).local.revision===7&&read(prefix).queue.length===1,'persisted suffix');
       check((await call('receive',{snapshot:true,request,reply})).retry,'duplicate ack');
       quota=true;
       check((await act('choose',7)).status.saving,'quota before acceptance');
       const failed=await call('retrySave');
       check(!failed.ok&&failed.status.saveError==='LOCAL_QUOTA'&&await get(play)===prefix,'quota recovery');
       check(!(await act('choose',8)).ok&&events.at(-1).saveError==='LOCAL_QUOTA','blocked while failed');
       check((await act('resume')).value.revision===8,'lost memory');
       quota=false;
       check((await call('retrySave')).ok&&!events.at(-1).saving,'retry');
       open();
       check((await act('resume')).value.revision===8,'retry cold restore');
       // An incoming checkpoint may install an inactive slot. It must
       // never displace a locally displayed campaign without a choice.
       const download=async id=>{
         const data={play:id,local:{play:id,digest:'remote'},queue:[],reports:[]};
         return call('receive',{play:id,request:{play:id,kind:'get'},reply:{state:'checkpoint',raw:await seal(data)}});
       };
       check((await download(second)).ok&&read(await get(second)).local.digest==='remote','inactive import');
       const clean=await get(play);
       check((await download(play)).ok,'active conflict');
       const conflict=read(await get(play));
       check(conflict.local.revision===8&&conflict.conflict.digest==='remote'&&conflict.queue.length===2,'preserve both branches');
       check(!(await act('choose',8)).ok,'unresolved conflict');
       // Start a separate crash-recovery case from the last clean save.
       await api.transaction(true,s=>{s.put(clean,play);s.put(clean,[play,1])});
       open();
       check((await act('resume')).value.revision===8,'external-write setup');
       await api.transaction(true,s=>s.put(raw,[play,1]));
       check((await act('choose',8)).status.saving,'stale disk blocked acceptance');
       const stale=await call('retrySave');
       check(!stale.ok&&stale.status.saveError==='LOCAL_STORAGE'&&read(await get(play)).local.revision===8&&
         await get([play,1])===raw,'external writer overwrite');
       return {writes,hotReads,accepted:walk.value.revision,recovered:8,notices:events.length,duplicateRejected:true};
     }
     return Promise.race([timeout,run()]);
   },{worker,outbox:source('sync/snapshot-worker')});
   console.log(summary);
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
