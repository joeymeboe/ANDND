// Disposable numeric fixtures. No network, private reports or game storage.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict');
const {diagnosis,resumeTimelines,validPerformance}=require('../campaign/session-zero44.cjs');
const {timeline,groups,proposals}=require('../tools/performance-report.cjs');
const source=fs.readFileSync(require.resolve('../game/walk-debug.js'),'utf8');
const storage=new Map([['save','synthetic']]);
function boot(){
 let t=0,writes=0,inputs=0;
 const frames=new Set(),jobs=new Set(),reports=[],hooks={};
 const c=vm.createContext({
   performance:{now:()=>t},innerWidth:390,document:{hidden:false,addEventListener(){}},
   addEventListener(k,f){hooks[k]=f},
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>{writes++;storage.set(k,v)},removeItem:k=>storage.delete(k)},
   PerfDelivery:{enabled(){},enqueue(r){reports.push(JSON.parse(JSON.stringify(r)));return true}},
   requestAnimationFrame(fn){frames.add(fn);return fn},cancelAnimationFrame(fn){frames.delete(fn)},
   setTimeout(fn){jobs.add(fn);return fn},clearTimeout(fn){jobs.delete(fn)}
 });
 vm.runInContext(source.replace('__PERF_BUILD__','167'),c);
 function flush(set){
   const pending=[...set];set.clear();
   for(const fn of pending)fn();
 }
 return {d:c.WalkDebug,get writes(){return writes},reports,
   tick(n){t+=n;flush(frames);flush(jobs)},advance(n){t+=n},
   input(){hooks.pointerdown({type:'pointerdown',isTrusted:true,timeStamp:t});inputs++},get inputs(){return inputs}};
}
let x=boot(),a=x.d.resume();
a.wait();a.step(11,1,0,90);x.tick(540);
x=boot();x.tick(5);
A.match(x.d.lastResume(),/Interrupted.*Replaying history/);
A.equal(x.reports.at(-1)[1],8);
a=x.d.resume(true);a.wait();a.step(4,11);x.advance(500);a.finish(2);x.tick(1);
A.match(x.d.lastResume(),/^Failed.*Downloading from desktop/);
a=x.d.resume(true);a.wait();a.step(7,4);x.advance(40);
a.step(9,9);x.advance(10);a.step(16);x.advance(120);
let enabled=false;
a.displayed(()=>true,()=>enabled,14);
x.tick(30);x.tick(80);
A(x.d.resuming);
enabled=true;x.tick(600);
A.match(x.d.lastResume(),/Ready · 880 ms.*\n.*First frame 280 ms.*\nOutdated checkpoint/);
A.match(x.d.lastResume(),/Last interruption · Failed/);
const report=x.reports.at(-1),events=report[3];
A(validPerformance(report));
A(proposals(report).includes('resume'));
const cases=[[62,'combat'],[76,'arrival'],[67,'sync'],[66,'save'],[34,'input']];
for(const [stage,kind] of cases){
 const failure=[2,7,report[2],[[1,0,stage,10,11,2,21,-1,-1],[2,0,stage,13,14,2,21,-1,-1]]];
 A.deepEqual(proposals(failure),[kind]);
}
A.throws(()=>proposals([...report,'unapproved']));
A.match(diagnosis(report),/control activation 600 ms/);
A.match(timeline(events),/recovered copy/);
A.match(timeline(events),/pending decision/);
x.input();A(x.d.manual());A(!x.d.manual());
A(x.reports.at(-1)[3].some(e=>e[2]===19));
for(const [code,label] of [[7,'checkpoint validation'],[11,'history replay'],[16,'world preparation'],[17,'first frame'],[8,'journal read']]){
 const rows=[[1,0,1,10,1000,1,0,-1,-1],[2,1,code,20,990,1,0,-1,-1],
   [3,1,18,1000,1000,1,12,-1,-1],[4,1,67,0,1500,8,48,-1,-1]];
 const r=[2,6,report[2],rows];
 A(diagnosis(r).includes(label+' 970 ms'));
 A.equal(resumeTimelines(rows)[0].total,990);
 rows.push([5,1,16,400,870,1,0,-1,-1]);
 A.match(diagnosis(r),/cause unresolved.*overlap/);
 rows[1][1]=99;
 A.match(diagnosis(r),/Incomplete event history/);
}
for(const [code,label] of [[61,'rendering'],[72,'storage'],[76,'deferred input']]){
 A(diagnosis([2,7,report[2],[[1,0,code,0,840,1,0,-1,-1]]]).includes(label+' 840 ms'));
}
A.match(diagnosis([1,1,[Array(80).fill(0)]]),/unresolved/);
A(!validPerformance([...report,'unapproved']));
A(!validPerformance([2,1,report[2],[[...events[0],0]]]));
A(!validPerformance([2,1,report[2],[events[0].with(8,'unapproved')]]));
function example(build,n){
 const row=Array(80).fill(0);row[54]=build;row[60]=32;row[61]=8;row[62]=240;row[51]=390;
 const end=100+n+100*(build-165);
 return [2,6,[row],[[1,0,1,0,end,1,0,-1,-1],[2,1,8,0,5,1,0,-1,-1],
 [3,1,10,5,8,1,0,140000,-1],[4,1,11,8,end,1,1,25,25],[5,1,18,end,end,1,12,-1,-1]]];
}
const matched=[165,166].flatMap(b=>[1,2,3].map(n=>example(b,n)));
const trend=groups([...matched,matched[0]]);
A.match(trend,/165 · n=3 · median 102 ms/);A.match(trend,/change 100 ms vs 165/);
A.match(groups([matched[0]]),/sparse/);
const off=boot();off.d.toggle();
A.equal(off.d.resume(),undefined);
A(!storage.has('andnd.performance.resume.2'));A.equal(storage.get('save'),'synthetic');
const on=boot();on.d.toggle();
function batch(ctx){
 const before=ctx.writes,start=performance.now();
 for(let i=0;i<5000;i++){
   ctx.input();ctx.d.event(34,0,1,41,'unapproved');ctx.d.trace?.draw(1,300,2,1);
 }
 A.equal(ctx.writes,before);
 return +(performance.now()-start).toFixed(3);
}
const cost={off:batch(off),on:batch(on)};
A.equal(off.inputs,on.inputs);A.equal(off.inputs,5000);
on.d.manual();
const bounded=on.reports.at(-1);
A(validPerformance(bounded));A.equal(bounded[3].length,96);
A(!JSON.stringify(bounded).includes('unapproved'));
console.log(JSON.stringify({trend,fixtureCalls:on.inputs,vmElapsedMs:cost,synchronousInputWrites:0,
   events:bounded[3].length,bytes:JSON.stringify(bounded).length,diagnosis:diagnosis(report)}));
