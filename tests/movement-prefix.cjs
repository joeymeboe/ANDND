'use strict';
// Exercise the actual worker coordinator with deterministic step offers.
// Real store/reader parity and WebView coverage are separate checks.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../campaign/offline/worker.js'),'utf8');
const travel=require('../game/room-travel.js'),tree=require('../game/waypoint-tree.js');
const body=source.slice(source.indexOf(' let shown=null;'),source.indexOf(' async function session(m)'));
const build=Function('WaypointTree','phone','journal','postMessage','working',`
  const check=x=>{if(!x)throw Error('Rejected')};
  ${body}
  return {walk,ticket,trips,show:v=>shown={view:v,play:'play',width:320}};
`);
const length=72,points=Array.from({length:length+1},(_,i)=>[i,0,0]);
function view(n,full=false){
  const party=[{point:n,slot:'hero'}],choice='step'+n;
  const routes=n===length?[]:[{choice,path:points.slice(n+1).map(p=>p[0])}];
  if(n<length-1)routes.unshift({choice,path:[n+1]});
  const f={floor:{world:[0,0,0],offset:[0,0]},actors:[n],walk:{v:1,key:'1'.repeat(16),party,routes},...(full?{orbit:{points}}:{points})};
  return {stamp:'s'+n,revision:n,actor:'hero',actions:[{id:choice,verb:'step'}],
    ...(full?{frame:f}:{stepReceipt:f})};
}
async function run(mode){
 const working={text:'0'},saved={a:'0',b:'0',before:'0'},writes=[],limits=[],used=[];
 let head=0,published=0,durable='0',clock;
 const batch={
   close(){},
   publish(count){published+=count;assert(published<=head);working.text=String(published)}
 };
 const phone={
   begin:()=>batch,arrival:(b,n)=>view(published+n,true),
   play(q,o){
     assert.equal(q.stamp,'s'+head);assert.equal(q.choice,'step'+head);
     used.push(q.operation);const v=view(++head,!o.stride);
     if(head===2){
       if(mode==='alter')v.stepReceipt.walk.routes.shift();
       if(mode==='pause')v.pending=true;
       if(mode==='actor')v.actor='ally';
       if(mode==='room')v.stepReceipt.walk.key='2'.repeat(16);
       if(mode==='stale')v.revision--;
       if(mode==='stop')clock.advance(1,true);
     }
     if(head===6&&mode==='sealed')clock.advance(4,true);
     if(head===7&&mode==='long')clock.advance(6,true);
     return v;
   }
 };
 const api=build(tree,phone,async(play,c)=>{
   assert.equal(c.before,durable);assert.equal(c.a,durable);assert.equal(c.b,durable);
   writes.push(c.after);durable=c.after;
 },m=>{limits.push(m.limit);clock.advance(m.limit,true)},working);
 api.show(view(0,true));
 clock=api.ticket();api.trips.set(12,clock);
 const action={q:{play:'play',width:320,stamp:'s0',choice:'step0',operation:'a'.repeat(32)},options:{}};
 if(mode==='old')action.q.stamp='other';
 if(mode==='complete')clock.advance(length,true);
 if(mode==='sealed'||mode==='long'||mode==='alter')clock.advance(4,false);
 if(mode==='old'||mode==='stale'||mode==='other'){
   await assert.rejects(api.walk('play',12,mode==='other'?7:length,action,saved));
   assert.equal(published,0);return;
 }
 const outcome=await api.walk('play',12,length,action,saved);
 const n=mode==='complete'?length:mode==='sealed'?4:mode==='long'?6:mode==='stop'?1:2;
 assert.equal(published,n);assert.equal(outcome.revision,n);
 assert.equal(outcome.trail.length,n-1);
 assert.equal(new Set(used).size,head);
 assert.deepEqual(writes,mode==='sealed'||mode==='long'?['4']:[]);
 assert.deepEqual(limits,['complete','sealed','long','stop'].includes(mode)?[]:[2]);
}
// Two approaches, a confirmed door and two further local steps. The
// local coordinates in the second room start over at zero.
async function crossing(mode){
 const through=mode.startsWith('buddy');
 const interrupt=mode==='before-flight'||mode==='mid-flight';
 const stairs=interrupt||mode==='stairs'||mode==='wrong-deck';
 const target={...(stairs?{deck:'upper'}:{}),room:'2'.repeat(16),cell:[5,0]},path=[1,2,3,4,5].map(x=>[x,0,0]);
 if(stairs)for(const p of path.slice(2))p[2]=2.5;
 function frame(n,short=false){
   const after=through?3:4,x=n-(n>=after&&!through?1:0),offset=n>=after?3:0,choice='step'+n;
   const points=[[x-offset+.5,.5,0],[x-offset+1.5,.5,0]];
   // The party member on square two allows transit but prevents stopping there.
   const routes=x===2||x===5||through&&x===1?[]:[{choice,path:[1]}];
   const walk={v:1,key:offset?target.room:'1'.repeat(16),party:[{point:0,slot:'hero'}],routes};
   const floor={world:[10,20,30],key:'floor',offset:[offset,0],passages:[{id:'go'+n,path:path.slice(x,3)}],
     waypoints:[{...target,via:'go0',path}]};
   if(stairs&&n>=after){floor.world=[13,20,32.5];floor.offset=[0,0]}
   if(mode==='gate'&&x===2)delete floor.passages;
   const actions=routes.map(r=>({verb:'step',id:r.choice}));
   if(!short&&x<3)actions.push({verb:'go',id:'go'+n});
   const v={actor:'hero',revision:n,stamp:'s'+n,actions};
   if(n===after-1)return {...v,pending:true,actions:[{verb:'confirm',id:'yes'},{verb:'cancel',id:'no'}]};
   if(mode==='fight'&&n===4)return {...v,encounter:true};
   return short?{...v,stepReceipt:{walk,actors:[0],points}}:{...v,frame:{walk,actors:[0],floor,orbit:{points}}};
 }
 let head=0,published=0,clock;
 const working={text:'0'},writes=[],limits=[];
 const batch={close(){},publish(n){published+=n;working.text=String(published)}};
 const phone={begin:()=>batch,arrival:(b,n)=>frame(published+n),play(q,o){
   assert.equal(q.stamp,'s'+head);
   assert.equal(q.choice,(through?['step0','go1','yes']:['step0','step1','go2','yes','step4','step5'])[head]);
   const v=frame(++head,o.stride);
   if(head===5&&mode==='stop')clock.advance(2,true);
   if(head===5&&mode==='landed')clock.advance(3,true);
   if(head===6&&mode==='checkpoint')clock.advance(5,true);
   return v;
 }};
 const api=build(tree,phone,async(_,c)=>writes.push(c.after),m=>{
   limits.push(m.limit);clock.advance(m.limit,true);
 },working);
 api.show(frame(0));clock=api.ticket();api.trips.set(1,clock);
 const action={q:{play:'play',width:320,stamp:'s0',choice:'go0',operation:'a'.repeat(32)},options:{}};
 if(interrupt){
   const line=travel.timeline([0,0,0],path,[{from:path[1],to:path[2],kind:'stairs'}]);
   const [a,b]=line.landings.slice(2);
   const distance=mode==='before-flight'?a:(a+b)/2;
   const reached=travel.reached(line.landings,distance);
   assert.equal(reached,2);
   clock.advance(reached,true);
 }else if(stairs)clock.advance(5,true);
 if(mode==='wrong-deck'){
   await assert.rejects(api.walk('play',1,{...target,deck:'lower'},action,{}));
   assert.equal(head,0);return;
 }
 if(mode==='checkpoint')clock.advance(4,false);
 if(mode==='door'||through)clock.advance(mode==='buddy-stop'?2:3,true);
 if(mode==='wrong'){
   await assert.rejects(api.walk('play',1,{...target,cell:[4,0]},action,{}));
   assert.equal(head,0);return;
 }
 const result=await api.walk('play',1,mode==='door'||through?{passage:true}:target,action,{});
 const expected=through?(mode==='buddy-stop'?1:3):interrupt||mode==='stop'||mode==='gate'?2:(stairs||mode==='checkpoint')?6:4;
 assert.equal(published,expected);assert.equal(result.revision,expected);
 assert.deepEqual(result.trail.map(r=>r.stepReceipt&&r.revision),Array.from({length:expected-1},(_,i)=>i+1));
 assert.deepEqual(writes,mode==='checkpoint'?['5']:[]);
 assert.deepEqual(limits,mode==='fight'?[3]:mode==='gate'?[2]:[]);
}
(async()=>{
 for(const mode of ['stairs','before-flight','mid-flight','wrong-deck','wrong','door','buddy','buddy-stop','stop','landed','gate','fight','checkpoint'])await crossing(mode);
 for(const m of ['complete','sealed','old','stale','other','stop','pause','alter','actor','room','long'])await run(m);
 console.log('PASS 72 landings, sealed Stop, stairs, deck binding, floor door, waypoint, stopped prefix, fight, stale inputs, wrong endpoint and door, Stop, pending, changed offer, actor, room, grouped checkpoint');
})().catch(e=>{console.error(e);process.exitCode=1});
