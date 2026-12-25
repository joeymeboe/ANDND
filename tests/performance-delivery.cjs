// Real recorder, sender and server on loopback with disposable key and synthetic rows.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),tls=require('node:tls');
const A=require('node:assert/strict'),{once}=require('node:events'),{randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {serve}=require('../campaign/session-zero44.cjs'),{summary}=require('../tools/performance-report.cjs');
async function main(){
 process.umask(0o077);
 const dir=fs.mkdtempSync(path.resolve('private/performance-test-'));
 const file=f=>path.join(dir,f),address='127.0.0.1',performanceDir=file('stats');
 const token=randomBytes(32).toString('hex'),id=()=>randomBytes(16).toString('hex');
 let server;
 try{
   const [bin,...args]=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:['/usr/bin/host-spawn','-no-pty','/usr/bin/openssl'];
   execFileSync(bin,[...args,'req','-x509','-nodes','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
     '-days','1','-subj','/CN=Fixture','-addext','subjectAltName=IP:'+address,'-keyout',file('key'),'-out',file('cert')],{stdio:'ignore'});
   const cert=fs.readFileSync(file('cert')),key=fs.readFileSync(file('key'));
   server=serve({dir,cert,key,address,peer:address,performanceDir},{handle:q=>({resumed:q.op==='resume'})},()=>true,null,{handle:()=>({})});
   server.listen(0,address);await once(server,'listening');
   function wire(request,auth=token,nonce=id()){
     return new Promise((resolve,reject)=>{
       const s=tls.connect({host:address,port:server.address().port,ca:cert},()=>{
         s.write(JSON.stringify({id:nonce,request,token:auth})+'\n');
       });
       let raw='';
       s.on('error',reject).on('data',chunk=>raw+=chunk).on('end',()=>resolve(JSON.parse(raw)));
       s.setTimeout(3000,()=>s.destroy(Error('Fixture timeout')));
     });
   }
   const hello={op:'hello',version:44},row=Array(80).fill(0),packet={op:'performance',v:1,report:[1,1,[row]]};
   A.equal((await wire(hello)).performance,undefined);
   A.equal((await wire(packet)).status,'unavailable');
   A.equal((await wire({...hello,performance:1})).performance,1);
   A.equal((await wire(packet,randomBytes(32).toString('hex'))).status,'denied');
   const bad=[{...packet,save:'private'}, {...packet,v:2},...[[1,1,[]],[1,5,[row]],[1,1,Array(25).fill(row)],
     [1,1,[row.slice(1)]],...[{},'private',-2,0.2,2147483648,null].map(x=>[1,1,[[x,...row.slice(1)]]])].map(report=>({...packet,report}))];
   for(const q of bad)A.equal((await wire(q)).status,'unavailable');
   A(!fs.existsSync(performanceDir));
   const event=[1,0,11,50,400,1,2,50,50],v2=[2,6,[row],[event]],modern={...packet,report:v2};
   A.equal((await wire(modern)).status,'unavailable');
   A.equal((await wire({...hello,performance:1,perfSchema:2})).perfSchema,2);
   const malformed=[[2,1,[row],[],1],[2,0,[row],[]],[2,9,[row],[]],[2,5,[row],Array(97).fill(event)],
     [2,5,[],[]],...[event.slice(1),...['text',-1,97,-1,48,9,64,-2,2147483648].map((n,i)=>event.with(i,n))]
       .map(e=>[2,5,[row],[e]])];
   for(const report of malformed)A.equal((await wire({...packet,report})).status,'unavailable');
   A.equal((await wire(modern)).received,1);
   A.equal((await wire(modern)).received,1);
   const receipts=fs.readdirSync(performanceDir).filter(n=>n.endsWith('.json'));
   A.equal(receipts.length,1);
   A.deepEqual(JSON.parse(fs.readFileSync(path.join(performanceDir,receipts[0]))),v2);
   await new Promise(resolve=>setImmediate(resolve));
   const summaryFile=path.join(performanceDir,receipts[0]+'.summary');
   A.match(fs.readFileSync(summaryFile,'utf8'),/Cause unresolved/);
   fs.unlinkSync(summaryFile);
   summary(performanceDir,1,false,{rebuild:true});
   A.match(fs.readFileSync(summaryFile,'utf8'),/Cause unresolved/);
   A.equal((await wire({...hello,performance:1})).perfSchema,undefined);
   A.equal((await wire(modern)).status,'unavailable');
   const storage=new Map(),sent=[];
   let lastNonce,clock=10,frame,hooks,hold=true,cancels=0,inflight;
   function boot(){
     const timers=new Map();
     const c=vm.createContext({document:{hidden:false,getElementById(){},addEventListener(){}},addEventListener(){},innerWidth:320,
       performance:{now:()=>clock},requestAnimationFrame(fn){frame=fn},cancelAnimationFrame(){},
       localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
       DMLink:{token:id},setTimeout(fn,d){timers.set(fn,d);return fn},clearTimeout(fn){timers.delete(fn)},
       HouseOffline(h){hooks=h;return {refresh(){},kick(){},suspend(){},route:(q,s,host)=>host()}}});
     c.window=c;
     for(const f of ['perf-delivery','walk-debug','zero-link44'])vm.runInContext(fs.readFileSync('game/'+f+'.js','utf8').replace('__PERF_BUILD__','165'),c);
     const link=c.ZeroConnect44({ready:()=>true,cancel(){cancels++},send(n,raw){
       const q=JSON.parse(raw);sent.push(q);lastNonce=n;
       inflight=wire(q,token,n).then(reply=>{if(q.op!=='performance'||!hold)c.andndZeroReply(n,JSON.stringify(reply))});
       return true;
     }});
     async function fire(){
       await new Promise(resolve=>setImmediate(resolve));
       const fn=[...timers].find(([fn])=>fn.name==='drain')?.[0];A(fn);timers.delete(fn);
       fn();await inflight;await new Promise(resolve=>setImmediate(resolve));
     }
     return {c,link,fire};
   }
   const first=boot(),trace=first.c.WalkDebug.trace;
   trace.start(10,355,0,0,3);trace.progress(1,1);trace.landing();trace.end();
   for(let i=0;i<140;i++){clock+=16;frame()}
   A.equal(first.c.PerfDelivery.status().pending,1);A.equal(sent.length,0);
   const {c,link,fire}=boot(),out=c.PerfDelivery;
   A.equal(out.status().pending,1);
   for(const r of malformed)A.equal(out.enqueue(r),false);
   A.equal(out.enqueue([1,2,[['private',...row.slice(1)]]]),false);
   await fire();A.equal(sent.length,0);
   link.show({review(){}});await inflight;A(link.linked());
   await fire();A.equal(sent.at(-1).report[1],2);A.equal(out.status().pending,1);
   await hooks.exchange({op:'sync',v:2});A.equal(cancels,1);
   await fire();await link.content({op:'content-index'});A.equal(cancels,2);
   await fire();const viewReply=await link.play({op:'resume'},new AbortController().signal,()=>{});
   A.equal(viewReply.resumed,true);A.equal(cancels,3);
   hold=false;await fire();
   A.equal(out.status().pending,0);A(out.status().last>0);
   const captured=sent.find(q=>q.op==='performance').report;
   hold=true;out.enqueue(captured);await fire();
   A.equal(out.status().pending,1);
   out.enabled(false);A.equal(cancels,4);A.equal(out.status().pending,0);
   A.equal(out.enqueue(packet.report),false);
   out.enabled(true);
   A.equal(fs.readdirSync(performanceDir).filter(n=>n.endsWith('.json')).length,2);
   const legacy='andnd.performance.v1',current='andnd.performance.v2';
   storage.set('save-fixture','untouched');
   storage.set(legacy,JSON.stringify([[1,2,captured[2]]]));
   const migrated=boot(),sender=migrated.c.PerfDelivery;
   A(!storage.has(legacy));A(storage.has(current));A.equal(sender.status().pending,1);
   hold=false;migrated.link.show({review(){}});await inflight;await migrated.fire();
   A.equal(sent.at(-1).report[0],1);A.equal(sender.status().pending,0);
   A.equal(boot().c.PerfDelivery.status().last,sender.status().last);
   const view=summary(performanceDir);
   A.match(view,/post-walk/);A.match(view,/165 .*summary/);A.match(view,/drawMaxUs/);A.match(view,/Unavailable throughout .*maxGpuUs/);
   sender.enabled(false);
   const old=boot(),oldOut=old.c.PerfDelivery;
   oldOut.enqueue(v2);oldOut.enqueue(packet.report);
   old.link.show({review(){}});await inflight;oldOut.connected(1);
   await old.fire();A.equal(sent.at(-1).report[0],1);
   const count=sent.length;
   await old.fire();A.equal(sent.length,count);
   A.equal(oldOut.status().state,'incompatible');A.equal(oldOut.status().pending,1);
   oldOut.connected(2);await old.fire();A.equal(oldOut.status().pending,0);
   oldOut.enabled(false);
   const incident=boot();
   A(incident.c.WalkDebug.manual());A(!incident.c.WalkDebug.manual());
   await incident.fire();A.equal(incident.c.PerfDelivery.status().state,'offline');
   const replay=boot(),pending=replay.c.PerfDelivery;
   A.equal(pending.status().pending,1);
   replay.link.show({review(){}});await inflight;
   hold=true;await replay.fire();
   const manual=sent.at(-1).report;
   A.equal(manual[1],5);
   A(manual[2].every(r=>r.length===80&&r.every(Number.isInteger)));
   await hooks.exchange({op:'sync',v:2});
   A.equal(pending.status().delivered,0);A.equal(pending.status().state,'paused');
   hold=false;await replay.fire();
   A.deepEqual(sent.at(-1).report,manual);
   A.equal(pending.status().delivered,1);A.equal(pending.status().pending,0);
   const files=fs.readdirSync(performanceDir).filter(f=>/^[a-f0-9]{64}\.json$/.test(f));
   A.equal(files.filter(f=>fs.readFileSync(path.join(performanceDir,f),'utf8')===JSON.stringify(manual)).length,1);
   pending.enabled(false);
   const full=boot();
   full.c.localStorage.setItem=()=>{throw Error('quota')};
   A(full.c.PerfDelivery.enqueue(v2));A(full.c.PerfDelivery.status().temporary);
   A.equal(full.c.PerfDelivery.status().pending,1);full.c.PerfDelivery.enabled(false);
   // A response for the wrong request or a negative receipt is not delivery.
   const rejected=boot(),refused=rejected.c.PerfDelivery;
   refused.enqueue(v2);rejected.link.show({review(){}});await inflight;
   hold=true;await rejected.fire();
   const wrong=id();
   rejected.c.andndZeroReply(wrong,JSON.stringify({id:wrong,status:'performance',received:1}));
   A.equal(refused.status().state,'sending');
   rejected.c.andndZeroReply(lastNonce,JSON.stringify({id:lastNonce,status:'unavailable'}));
   await new Promise(resolve=>setImmediate(resolve));
   A.equal(refused.status().state,'failed');A.equal(refused.status().delivered,0);
   A.equal(refused.status().pending,1);A.equal(refused.status().last,0);
   refused.enabled(false);
   for(let i=0;i<10;i++)out.enqueue(packet.report);
   A.equal(out.status().losses,4);
   A.equal(boot().c.PerfDelivery.status().losses,4);
   A.equal(storage.get('save-fixture'),'untouched');
   A.equal(out.status().pending,6);out.enabled(false);
   for(let i=0;i<66;i++){
     row[0]=i;A.equal((await wire(packet)).received,1);
   }
   A.equal(fs.readdirSync(performanceDir).filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).length,64);
   await new Promise(resolve=>setImmediate(resolve));
   const retained=fs.readdirSync(performanceDir);
   A.deepEqual(retained.filter(f=>f.endsWith('.summary')).sort(),
     retained.filter(f=>f.endsWith('.json')).map(f=>f+'.summary').sort());
   console.log(JSON.stringify({recorder:'post-walk',transport:'loopback TLS',schemas:[1,2],legacy:'migrated and delivered',manual:'restart and lost reply, one receipt',wrongReceipt:'ignored',refusal:'failed, 0 delivered',quota:'memory only',evictions:4,preemptions:cancels,rejected:bad.length+malformed.length,cap:64,outbox:6,summary:view}));
 }finally{server?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1});
