'use strict';
// Synthetic records only. Real Chromium strict transactions, no installed profiles,
// bridge, release, network, or gameplay pack. Desktop parity is in offline-snapshot.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const {hash,slice}=require('../campaign/offline/sync/common.cjs');
function damagedPrefix(){
 const play='a'.repeat(32),generation=hash('scope'),dm={rules:generation,revision:generation,ruleEffects:1};
 let raw=null;
 const phone=require('../campaign/offline/sync/phone.cjs').open({dm,generation,page:1024,
   store:{read:()=>raw,write:(_,prior,next)=>{assert.equal(prior,raw);raw=next}}});
 const text='a'.repeat(1040),bad='b'.repeat(1024);
 const first={state:'checkpoint',...slice(text,0,1024),data:bad,partHash:hash(bad)};
 assert(phone.receive(phone.request(play),first));
 const partial=raw,q=phone.request(play);
 assert.equal(q.offset,1024);
 const reply={state:'checkpoint',...slice(text,1024,1024)};
 assert.throws(()=>phone.receive(q,reply),e=>e.resetPartial===true);
 assert.equal(phone.request(play).offset,0);
 return {partial,reset:raw,q,reply};
}
async function test(){
 const fixture=damagedPrefix();
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 try{
   const page=await browser.newPage();
   await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<title>fixture</title>'}));
   await page.goto('https://fixture.invalid/');
   const source=name=>fs.readFileSync(require.resolve('../campaign/offline/'+name+'.js'),'utf8');
   const worker=source('worker').replace(' let queue=Promise.resolve();',
     ' globalThis.hooks={transaction,dispatch,journal,select,backup}; return;');
   const result=await page.evaluate(async({worker,outbox,fixture})=>{
     const check=(x,label)=>{if(!x)throw Error(label)};
     const rejects=async(fn,label)=>{try{await fn()}catch{return}throw Error(label)};
     const id=n=>n.toString(16).repeat(32),a=id(10),b=id(11),c=id(12),p=id(1);
     const app={extended:true,close(){},sync:({store})=>({
       status(play){
         const raw=store.read(play);
         if(raw==='broken')throw Error('bad seal');
         return {ready:true};
       },
       receive(){
         store.write(a,fixture.partial,fixture.reset);
         throw Object.assign(Error('damaged prefix'),{resetPartial:true});
       }
     })};
     globalThis.HouseRuntime={pack:{generation:'test',identity:{}}};
     globalThis.HouseInstall={load:async()=>app};
     new Function('LoadingCheckpoints','loadingBuild',outbox+'\n'+worker)(()=>({}),1);
     const {transaction,dispatch,journal,select,backup}=hooks;
     const put=(...pairs)=>transaction(true,s=>{for(const [k,v] of pairs)s.put(v,k)});
     const get=k=>transaction(false,(s,done)=>{const r=s.get(k);r.onsuccess=()=>done(r.result)});
     let fail=true,abortPage=false,pins=0,parts=0,reads=0,partReads=0;
     const proto=IDBObjectStore.prototype,{put:write,get:read}=proto;
     proto.put=function(v,k){
       if(k[1]==='rescue-146'){
         pins++;
         if(fail&&k[0]===b){this.transaction.abort();return}
       }
       if(k[1]==='snapshot-page'){
         parts++;
         if(abortPage&&parts===2){this.transaction.abort();return}
       }
       return write.call(this,v,k);
     };
     proto.get=function(k){
       if(k===p||k[0]===p&&k[1]===1)reads++;
       if(k[1]==='snapshot-page')partReads++;
       return read.call(this,k);
     };
     await put([a,fixture.partial],[[a,1],fixture.partial],[[a,'before-144'],'prior'],[[a,'before-shared-world-1'],'older'],[b,'one'],[[b,1],'broken'],[[c,2],'old']);
     const load=()=>dispatch({op:'load'});
     check((await load()).value.length===3,'isolated rescue failure');
     const change={a:'one',b:'broken',before:'one',after:'two'};
     await rejects(()=>journal(b,change),'unprotected update');
     check(await get(b)==='one','unprotected mutation');
     await rejects(()=>journal(c),'missing pair');
     await rejects(()=>journal(c,{before:null,after:'overwrite'}),'orphan write');
     check(await get([c,2])==='old'&&!await get(c),'generation retained');
     check(select(b,'one','broken')==='one','valid primary');
     check(select(b,'broken','one')==='one','valid mirror');
     await rejects(()=>select(b,'one','two'),'divergent heads');
     await rejects(()=>dispatch({play:a,op:'receive',request:fixture.q,reply:fixture.reply}),'retry signal');
     check(await get(a)===fixture.reset&&await get([a,1])===fixture.reset&&await get([a,2])===fixture.partial,'reset durability');
     const v2=play=>get([play,'before-save-engine-v2']);
     check(await v2(a)===fixture.partial,'first receipt pin');
     await journal(a,{a:fixture.reset,b:fixture.reset,before:fixture.reset,after:'newer'});
     check(await v2(a)===fixture.partial&&await get([a,2])===fixture.reset,'pre-V2 survives rotation');
     fail=false;await load();const initial=pins;await load();
     check(pins===initial,'warm pin rewrite');
     await journal(b,change);
     check((await get([b,'rescue-146'])).records[1]==='broken'&&await get([b,'before-144'])==='one','raw preservation');
     check((await v2(b)).ref==='before-144','same bytes shared');
     const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),
       x=>x.toString(16).padStart(2,'0')).join('');
     const random=Array.from(crypto.getRandomValues(new Uint8Array(61000)),x=>x.toString(16).padStart(2,'0')).join('');
     const row={base:null,after:'first'},data={play:p,local:{play:p,digest:'first',revision:1,prefs:{revision:0},random},
       queue:[row],reports:[]};
     const sealed=async d=>JSON.stringify({data:d,seal:await hash(JSON.stringify(d))});
     const raw=await sealed(data);
     await journal(p,{before:null,after:raw});
     check((await v2(p)).created===true,'new slot marker');
     const request=async()=> (await dispatch({op:'request',play:p,snapshot:true})).value;
     const receive=(request,reply)=>dispatch({op:'receive',play:p,snapshot:true,request,reply});
     abortPage=true;
     await rejects(request,'interrupted stage');
     check(!await get([p,'snapshot-1']),'partial job');
     const keys=await transaction(false,(s,done)=>{const r=s.getAllKeys();r.onsuccess=()=>done(r.result)});
     check(!keys.some(k=>k[1]==='snapshot-page'),'orphan part');
     abortPage=false;parts=0;
     let q=await request();
     const written=parts;
     check(written>=3&&written===Math.ceil(q.total/q.page),'staged pages');
     const flight=[p,'snapshot-1'],job=await get(flight);
     check(!job.text,'compact cursor');
     reads=0;partReads=0;
     while(q.offset+q.data.length<q.total){
       const r={state:'more',transfer:q.transfer,play:p,offset:q.offset+q.page};
       await receive(q,r);
       await rejects(()=>receive(q,r),'duplicate cursor');
       q=await request();
       check(q.offset===r.offset,'resume offset');
     }
     check(reads===0&&parts===written&&partReads===written-1,'middle touches');
     const middleJournalReads=reads;
     const pageKey=[p,'snapshot-page',q.transfer,q.offset];
     await transaction(true,s=>s.delete(pageKey));
     const retry=await request();
     check(retry.offset===q.offset&&retry.transfer===q.transfer&&retry.data===q.data,'missing page restored');
     const damaged=await get(pageKey);
     await put([pageKey,{...damaged,data:'!'+damaged.data.slice(1)}]);
     check((await request()).data===q.data&&await get(p)===raw,'same-size corruption repaired');
     const receipt={...job,state:'backed',play:p};
     const superseded=await backup.receive(q,receipt,()=>raw);
     await put([flight,{...superseded.flight,offset:0}]);
     await rejects(()=>journal(p,{a:raw,b:raw,before:raw,after:superseded.after,background:true,flight:superseded.flight}),'superseded cursor');
     check(await get(p)===raw&&await get([p,1])===raw,'receipt transaction rollback');
     await put([flight,superseded.flight]);
     const newer={...data,local:{...data.local,revision:2,digest:'second'},queue:[row,{base:'first',after:'second'}]};
     const latest=await sealed(newer);
     const stale=await backup.receive(q,receipt,()=>raw);
     await journal(p,{a:raw,b:raw,before:raw,after:latest});
     check(!await journal(p,{a:raw,b:raw,before:raw,after:stale.after,background:true,flight:stale.flight}),'stale compare');
     check((await request()).data===q.data,'lost receipt');
     await rejects(()=>receive(q,{...receipt,proof:'wrong'}),'bad proof');
     await receive(q,receipt);
     await rejects(()=>receive(q,receipt),'duplicate ack');
     const saved=JSON.parse(await get(p)).data;
     check(saved.local.digest==='second'&&saved.queue.length===1&&saved.confirmed.length===1,'newer move');
     check(!await get(flight)&&!await get([p,'snapshot-page',q.transfer,0]),'atomic cleanup');
     const text='a'.repeat(81920),transfer=await hash(text);
     await put([flight,{kind:'rescue',offset:40960,codec:'json',text,transfer}]);
     const legacy=await request();
     check(legacy.transfer===transfer&&legacy.offset===40960&&legacy.data===text.slice(40960),'legacy flight');
     await receive(legacy,{state:'rescued',play:p,transfer});
     check(await get([p,'rescued-146'])===transfer&&!await get(flight),'rescue cleanup');
     const next=await request();
     const post={...newer,local:{...newer.local,digest:'third',revision:3},confirmed:[row],lastBackup:'first',
       queue:[newer.queue[1],{base:'second',after:'third'}]};
     const prior=await get(p),advanced=await sealed(post);
     await journal(p,{a:prior,b:prior,before:prior,after:advanced});
     await transaction(true,s=>s.delete([p,'snapshot-page',next.transfer,next.offset]));
     const replacement=await request();
     check(replacement.transfer!==next.transfer&&(await get(flight)).count===2&&await get(p)===advanced,'regenerate newer target');
     return {warmPinWrites:pins-initial,middleJournalReads,immutablePages:written,retainedSuffix:saved.queue.length};
   },{worker,outbox:source('sync/snapshot-worker'),fixture});
   console.log(result);
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
