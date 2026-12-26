'use strict';
// Deterministic synthetic DOM + production event recorder. No storage, clock,
// WebView, worker, network or credentials from the actual device.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {stages,reasons}=require('../tools/diagnostics-coverage.cjs');
const source=name=>fs.readFileSync('game/'+name+'.js','utf8').replace('__PERF_BUILD__','166');
function harness(saved=new Map()){
 const listeners={},frames=new Set(),timers=new Map(),sent=[];
 let clock=10;
 const on=(type,fn)=>(listeners[type]??=[]).push(fn);
 const fire=(type,data={})=>(listeners[type]||[]).forEach(fn=>fn({type,timeStamp:clock,isTrusted:true,...data}));
 const c=vm.createContext({document:{hidden:false,addEventListener:on,getElementById(){}},addEventListener:on,
   innerWidth:390,performance:{now:()=>clock,timeOrigin:0},requestAnimationFrame(fn){frames.add(fn);return fn},
   cancelAnimationFrame:fn=>frames.delete(fn),setTimeout(fn,ms=0){timers.set(fn,clock+ms);return fn},clearTimeout:fn=>timers.delete(fn),
   localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
   PerfDelivery:{enabled(){},enqueue(report){sent.push(structuredClone(report));return true}}});
 c.window=c;
 for(const name of ['walk-debug','app-trace'])vm.runInContext(source(name),c);
 const trace=c.AppTrace,debug=c.WalkDebug;
 function frame(ms=16){
   clock+=ms;
   for(const [fn,t] of [...timers])if(clock>=t){timers.delete(fn);fn()}
   for(const fn of [...frames]){frames.delete(fn);fn(clock)}
 }
 const wait=ms=>{while(ms>0){frame(Math.min(16,ms));ms-=16}};
 const capture=()=>{assert(debug.manual());return sent.at(-1)[3]};
 return {c,trace,debug,saved,frame,wait,fire,sent,capture};
}
function records(events,stage,outcome,why){
 return events.filter(e=>e[2]===stage&&(outcome==null||outcome===e[5])&&(why==null||why===e[6]));
}
const reports=[];
function verify(events){
 for(const e of events){
   assert(e.every(Number.isInteger));
   if(e[2]>=32)assert(stages[e[2]],e);
   if(e[6]>=16)assert(reasons[e[6]],e);
 }
 reports.push(events.length);
}
{
 const {trace,fire,wait,frame,c,capture,sent,debug}=harness();
 trace.screen('sessionHome');wait(2000);
 c.document.hidden=true;fire('visibilitychange');frame(45000);
 c.document.hidden=false;fire('visibilitychange');wait(1800);
 assert.equal(sent.length,0,'ordinary idle or background registered as freeze');
 debug.trace.start(2,355,0,1,0);wait(710);debug.trace.landing();debug.trace.end();wait(1800);
 assert(!sent.some(r=>r[1]===1),'healthy walk reported a frame stall');
 for(let i=1;i<=14;i++)trace.host(i);
 for(const name of ['sessionGrowth','sessionReview','sessionPortrait','sessionRules','sessionContent','sessionWait','sessionPlay',
   'sessionJournal','sessionCompanionSheet','sessionArea','sessionDMfixture','sessionRetry','settings','lastResume','SENSITIVE'])trace.screen(name);
 wait(50);
 const events=capture();verify(events);
 for(const stage of [38,41,42,43,44,45,47,48,49,50,52,53,54,69,71,84,85,86,87,88,89,90,91,92,93,94,95,96])
   assert(records(events,stage).length,stages[stage]);
 debug.toggle();const before=sent.length;fire('error');trace.screen('sessionHome');wait(900);assert.equal(sent.length,before);
}
{
 const {trace,fire,wait,sent,frame,capture}=harness();
 trace.screen('sessionHome');wait(60);frame(1200);wait(400);
 assert(sent.some(r=>r[1]===1&&r[2].some(row=>row[4]>=1200)));
 fire('error',{message:'SENSITIVE'});fire('unhandledrejection',{reason:'SENSITIVE'});wait(400);
 const events=capture();verify(events);
 assert.equal(records(events,74,2).length,2);
 assert(!JSON.stringify(sent).includes('SENSITIVE'));
}
{
 const first=harness();first.wait(20);const next=harness(first.saved);
 next.trace.screen('sessionHome');next.wait(600);
 assert(next.sent.some(r=>records(r[3],70,7).length),'unfinished startup must not assert crash');
 const clean=harness(first.saved);clean.trace.screen('sessionHome');clean.wait(500);
 assert.equal(clean.sent.length,0);
}
// Exercise production handlers with injected neighboring state, without a
// campaign or credentials. Each slice must still exist in the shipped client.
function section(name,start,end){
 const s=source(name),i=s.indexOf(start),j=s.indexOf(end,i+1);
 assert(i>=0&&j>i,name+' fixture boundaries changed');return s.slice(i,j);
}
{
 const {c,fire,wait,trace,sent,capture}=harness();
 trace.screen('sessionHome');wait(50);
 for(let i=0;i<3;i++)fire('click',{target:{closest:()=>null}});
 wait(400);assert.equal(sent.length,1);
 for(let i=0;i<5;i++)fire('click',{target:{closest:()=>({tagName:'CANVAS'})}});
 wait(500);assert.equal(sent.length,1,'map multi-tap flagged');
 fire('click',{target:{closest:()=>({disabled:true})}});
 Object.assign(c,{pending:{accepting:true},live:()=>true,stopping:false,paint(){},
   alive:()=>true,drawer:{hidden:true},valid:()=>true,aiming:{targets:new Map()}});
 vm.runInContext(section('minimap','function queueArrival(','function absolute(')+
   section('combat-hud','function select(id)','function aim('),c);
 c.select('SENSITIVE');
 assert(c.queueArrival({marker:'SENSITIVE'}));wait(50);c.queueArrival({});
 wait(1700);trace.settle(c.pending.queued,3,25);wait(400);
 const events=capture();verify(events);
 assert(records(events,34,5,17).length);
 assert(records(events,34,7,37).length);
 assert(records(events,81,5,34).length);
 assert(records(events,76,6,24).length);
 assert(records(events,76,3,25).length);
 assert(records(events,76,4,53).length);
 assert(!JSON.stringify(sent).includes('SENSITIVE'));
}
async function otherRoutes(){
 const {trace,c,wait,frame,fire,capture}=harness();
 trace.screen('sessionHome');wait(50);
 Object.assign(c,{busy:false,disposed:false,online:()=>false,render(){},prefs:{sound:true},lifecycle(){},key:'fixture',
   active:()=>true,ref:{},base:()=>({}),reads:1,call:null,AbortController,receive(){},
   link:{async ask(){wait(220);return {state:'unavailable'}}},broken:false,serial:0,waiting:new Map(),
   worker:{postMessage({id}){wait(190);c.waiting.get(id).resolve()}}});
 vm.runInContext(section('content-packs/panel','async function run(action)','root.refresh=')+
   section('scene-sound','function change(e)',"document.addEventListener('click',change)")+
   section('session-ui','async function exchange(op,','function send(review)')+
   section('house-offline','function call(op,','function mark(play)'),c);
 await c.run('check');c.change({type:'click',target:{closest:()=>({dataset:{mix:'sound'},setAttribute(){}})}});
 assert.equal(c.prefs.sound,false);
 await c.call('request');await c.exchange('dm-status');
 Object.assign(c,{started:c.performance.now(),trace:c.WalkDebug.trace,vertices:30,batches:1,zoomLevel:2,firstDraw:false});
 frame(340);
 vm.runInContext(section('room-orbit','if(trace){\n       const elapsed=performance.now()-started;', 'return drawn;'),c);
 fire('click',{target:{closest:()=>({})},timeStamp:c.performance.now()-330});
 trace.control('session-journal');trace.screen('sessionJournal');frame(410);frame(16);
 const events=capture();verify(events);
 for(const [stage,outcome] of [[41,5],[73,1],[79,1],[67,8],[61,1],[80,4]])assert(records(events,stage,outcome).length,stages[stage]);
 assert(records(events,61,1).some(e=>e[4]-e[3]===340));
 assert(records(events,36,1).some(e=>e[4]-e[3]===426));
}
async function delays(){
 const {trace,c,wait,fire,capture}=harness();
 trace.screen('sessionHome');wait(50);
 const play='0'.repeat(32);
 let worker,message;
 Object.assign(c,{location:{origin:'https://appassets.androidplatform.net'},indexedDB:{},DMLink:{hex:()=>true,token:()=>play},
   Worker:class{
     constructor(){worker=this}
     postMessage(m){
       message=m;
       if(['load','status'].includes(m.op))queueMicrotask(()=>this.onmessage({data:{id:m.id,ok:true,ready:true,value:[],status:{ready:true}}}));
     }
   }});
 c.localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
 vm.runInContext(source('house-offline'),c);
 const local=c.HouseOffline({online:()=>false,notify(){}});
 await local.loaded();
 const fresh='1'.repeat(32),marker='andnd.house.local.2.',writes=[];
 assert.equal(c.localStorage.getItem(marker+play),'1');
 assert.equal(c.localStorage.getItem(marker+fresh),undefined);
 const set=c.localStorage.setItem;
 c.localStorage.setItem=(k,v)=>{
   if(k.startsWith(marker))writes.push(k);
   if(k===marker+fresh){wait(370);throw Error('SENSITIVE')}
   set(k,v);
 };
 const trip=local.travel({op:'walk',play},()=>{},()=>{});
 const id=message.id;
 // 165-shaped wait. A queued action remains deferred despite healthy frames.
 const queued={};trace.defer(queued);wait(5732);
 worker.onmessage({data:{id,ok:true,ready:true,status:{ready:true},value:'ok'}});
 assert.equal(await trip.reply,'ok');trace.settle(queued,1,41);
 // 166 path can extend before its acknowledgement.
 const next=local.travel({op:'walk',play},()=>{},()=>{}),second=message.id;
 assert(next.landing(135,()=>{}));wait(16);
 assert(next.continue(135,[1,2,0]));assert.equal(message.op,'extend');
 wait(1649);
 worker.onmessage({data:{id:second,ok:true,ready:true,status:{ready:true},value:'ok'}});
 assert.equal(await next.reply,'ok');
 assert.deepEqual(writes,[],'walking rewrote an existing ownership marker');
 await assert.rejects(local.route({op:'new',play:fresh}),/LOCAL_SAVE/);
 assert.deepEqual(writes,[marker+fresh]);wait(450);
 Object.assign(c,{flight:null,bridge:{send(){return true}}});
 vm.runInContext(section('zero-link44','function exchange(request,signal)','window.andndZeroReply'),c);
 const reply=c.exchange({op:'play'});wait(940);
 c.flight.finish(JSON.stringify({id:play}));await reply;
 fire('click',{target:{closest:()=>({})}});trace.control('session-inventory');
 const prior={actor:'hero',place:'SENSITIVE',stamp:'abc',actions:[{id:'x',verb:'give',label:'SENSITIVE'}]};
 Object.assign(c,{play,leaving:false,current:prior,returnHud:null,comparisonOrigins:new WeakMap(),confirmation:()=>null,el:()=>true,
   ObjectSession:{inventoryAction:(_,a)=>a.verb==='give'},
   Area:{valid:b=>assert(b)},room:null,inline:false,inInventory:()=>true,holding:false,call:null,
   AbortController,observe(){},creator:{clear(){}},looks:null,display(){},journal(){trace.screen('sessionJournal')},
   link:{async play(){wait(400);return {...prior,actions:[],revision:1,stamp:'def',journal:[]}}}});
 vm.runInContext(section('session-ui','function partyReply(state)','function choose(view,'),c);
 await c.request({op:'choose',stamp:'abc',choice:'x'});wait(50);
 const events=capture();verify(events);
 for(const [stage,duration] of [[65,5732],[66,1665],[68,940],[72,370],[51,400],[76,5732]])
   assert(records(events,stage).some(e=>e[4]-e[3]===duration),stages[stage]);
 assert(records(events,72,2,31).length);
 assert(!records(events,61).length);
 console.log('PASS diagnostics app events, background, interruptions, tap, combat, queue, worker, storage, network, inventory',reports);
}
otherRoutes().then(delays).catch(e=>{console.error(e);process.exitCode=1});
{
 const {trace,debug,wait,sent,c,fire}=harness();
 trace.screen('sessionHome');wait(50);
 const attempt=debug.resume();attempt.wait();attempt.step(11,0,2,400);
 wait(1000);c.document.hidden=true;fire('visibilitychange');wait(8000);
 c.document.hidden=false;fire('visibilitychange');wait(4500);
 assert(!sent.some(r=>r[1]===7));
 wait(1000);
 assert(sent.some(r=>r[1]===7&&records(r[3],25,4,6).length));
 attempt.finish(3);wait(80);
 const index=sent.length;
 assert(debug.manual());assert(!debug.manual());assert.equal(sent.length,index+1);
 trace.screen('sessionPlay');wait(900);
 assert.equal(sent.length,index+2);
 assert.equal(sent[index][1],5);assert.equal(sent[index+1][1],7);
 assert(sent[index+1][2].length<=2&&sent[index+1][3].length<=16);
 assert(records(sent[index+1][3],49).length);
}
