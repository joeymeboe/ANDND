// No transport, player data or timers outside the VM. The separate journey
// checks the real worker. Drive edge states of the actual link and scheduler.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const play='a'.repeat(32),generation='fixture';
const step=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({reserved=false,conflict=false,interrupt=null}={}){
 const items=new Map([['andnd.campaign.bookmarks.1',JSON.stringify([play])]]);
 if(reserved)items.set('andnd.house.local.2.'+play,'1');
 const timers=new Map(),events=new EventTarget(),sent=[],batches=[],offsets=[];
 let offset=0;
 let now=0,i=0,modern=false,status=conflict?{state:'conflict',ready:true,pending:1}:
   {state:'incompatible',ready:false,pending:0};
 class Worker{
   postMessage({id,op,command,batch,reply}){
     let value;
     if(op==='load')value=[play];
     else if(op==='request'){
       batches.push(batch);value={op:'sync',kind:'get',offset};
     }else if(op==='receive'){
       if(reply.total)offset+=reply.data.length;
       value=!!reply.total&&offset<reply.total;
       if(!value&&reply.state==='checkpoint')status={state:'synced',ready:true,pending:0};
     }else if(op==='play'){
       assert.equal(command.op,'resume');assert(status.ready);value='on phone';
     }else assert.equal(op,'status');
     queueMicrotask(()=>this.onmessage({data:{id,generation,ready:true,extended:true,ok:true,status,value}}));
   }
 }
 const env={location:{origin:'https://appassets.androidplatform.net'},innerWidth:320,Worker,indexedDB:{},
   localStorage:{getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v)},
   DMLink:{token:()=>String(++i).padStart(32,'0'),hex:()=>true},document:new EventTarget(),window:events,
   performance:{now:()=>now},setTimeout(fn,ms){timers.set(++i,{fn,at:now+ms});return i},
   clearTimeout(id){timers.delete(id)}};
 const connect=vm.runInNewContext(['house-offline.js','zero-link44.js'].map(file=>
   fs.readFileSync(require.resolve('../game/'+file),'utf8')).join('\n')+'\nZeroConnect44',env);
 const link=connect({ready:()=>true,cancel(){},send(id,raw){
   const {op,offset}=JSON.parse(raw);sent.push(op);
   if(op==='sync'&&interrupt){
     offsets.push(offset);
     if(offset&&interrupt.down)return false;
     if(offset&&interrupt.stuck)return true;
   }
   const r=op==='hello'?{status:'ready',sync:2,manifest:{generation},dm:48,...(modern?{batch:1}:{})}:
     op==='sync'?{status:'sync',sync:{state:modern?'checkpoint':'incompatible'}}:{status:'ok',view:'on desktop'};
   if(op==='sync'&&interrupt)Object.assign(r.sync,{offset,total:80052,data:'a'.repeat(offset?39092:40960)});
   queueMicrotask(()=>events.andndZeroReply(id,JSON.stringify({...r,id})));return true;
 }});
 async function tick(ms=2000){
   const stop=now+ms;
   for(let limit=20;limit;limit--){
     const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
     if(!next||next[1].at>stop){now=stop;return}
     const [key,{fn,at}]=next;
     timers.delete(key);now=at;fn();await step();
   }
   assert.fail('Scheduler did not become idle');
 }
 return {link,tick,sent,batches,offsets,events,upgrade(){modern=true},
   resume:signal=>link.play({op:'resume',play},signal||new AbortController().signal,()=>{})};
}
async function main(){
 // The desktop can answer every handshake while the second page fails.
 // Wait only for real progress. Keep the first page across automatic retry.
 for(const interrupt of [{down:true},{stuck:true}]){
   const test=fixture({interrupt});test.upgrade();await test.link.local.loaded();
   test.link.refresh();await test.tick(30);
   const labels=[];test.link.watch(()=>labels.push(test.link.status()));
   let released=false;
   const waiting=assert.rejects(test.resume(),/IMPORT_INTERRUPTED/).then(()=>{released=true});
   await step();await test.tick(100);
   assert(labels.some(s=>s.includes('51%')));
   assert.equal(released,!!interrupt.down);
   for(let i=0;i<4;i++)await test.tick(8000);
   assert(released);await waiting;
   assert(!test.link.local.local(play));assert(!test.sent.includes('resume'));
   if(interrupt.stuck)test.events.dispatchEvent(new Event('offline'));
   for(let i=0;i<10;i++)await test.tick(9000);
   assert(test.offsets.length<12,'handshakes must not reset copy retry delay');
   interrupt.down=interrupt.stuck=false;
   test.events.dispatchEvent(new Event('online'));
   // A silent bridge may still have one unanswered request in flight.
   // Let its normal watchdog expire and the next retry run.
   await test.tick(32000);
   if(!test.link.local.local(play))await test.tick(60000);
   assert(test.link.local.local(play));assert(test.offsets.slice(1).every(n=>n===40960));
   assert.equal(await test.resume(),'on phone');
 }
 console.log('PASS dropped and stalled second page, bounded resume, retry from 51%, automatic local recovery');
 const f=fixture();await f.link.local.loaded();
 f.link.refresh();await f.tick(30);
 const pending=f.resume();await step();assert.deepEqual(f.sent,['hello']);
 await f.tick();assert.equal(await pending,'on desktop');
 assert.deepEqual(f.sent,['hello','sync','resume']);
 assert.match(f.link.local.label(play),/desktop only/);
 f.link.local.flush(play);f.events.dispatchEvent(new Event('offline'));
 f.upgrade();f.events.dispatchEvent(new Event('online'));
 f.link.show({review(){}});await step();
 const back=new AbortController(),cancelled=f.resume(back.signal);
 await step();back.abort();await assert.rejects(cancelled,/Interrupted/);
 await f.tick();assert.deepEqual(f.batches,[false,true]);
 assert.equal(await f.resume(),'on phone');
 assert(f.link.canAsk(play));
 await f.tick(91000);assert.deepEqual(f.sent,['hello','sync','resume','hello','sync','hello','hello']);
 f.events.dispatchEvent(new Event('offline'));assert.equal(await f.resume(),'on phone');assert(!f.link.canAsk(play));
 const g=fixture({reserved:true});await g.link.local.loaded();g.link.refresh();await g.tick();
 await assert.rejects(g.resume(),/LOCAL_SAVE/);assert.deepEqual(g.sent,['hello']);assert(!g.link.canAsk(play));
 const h=fixture({conflict:true});await h.link.local.loaded();h.link.refresh();await h.tick();
 assert(h.link.local.conflict(play));await assert.rejects(h.resume(),/FORK/);
 assert.deepEqual(h.sent,['hello']);assert(!h.link.canAsk(play));
 console.log('PASS explicit legacy response, interrupted resume, automatic upgrade, two quiet probes, offline resume, reserved save and conflict protection');
}
main().catch(e=>{console.error(e);process.exitCode=1});
