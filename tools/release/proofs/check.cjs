'use strict';
const assert=require('node:assert/strict');
const ms=n=>Math.round(n*10)/10;
const equal=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5;
const between=(p,a,b)=>p>=a&&p<=b;
// Published 0.165–0.169 proofs used a combined landing and disk receipt.
// A missing V3 observation must never select that legacy check.
const legacy=new Set([
 '2d1687128992b0dba8ea1995fb1d3159b2e5e7c172ea2b253cd8bdc87544f741',
 '7eb31345c173de3242a62d826c7d5a454a3ca852cd41c9633c576938a6a87638',
 'ca00c552950b0b10b07b007bf3031b8e81d9fbabc6891c756260357d9518ab07',
 '619dc895422e2bf7b186d01a9c23a4cf4d49d8c209b738ad1c23950697faa658',
 '13f344252bf1d7cd1e285444303b718f41615cc620523d5fbae1a587825902dc'
]);
function localSaves(row){
 const {play,initialPending,start,n,end}=row;
 assert(/^[0-9a-f]{32}$/.test(play));
 assert(Number.isSafeInteger(initialPending)&&initialPending>=0);
 const worker=row.logs.moves.find(m=>m.op==='walk').worker;
 assert(Number.isSafeInteger(worker)&&worker>0);
 let seq=0,id=0;
 function verify({views,moves},expected){
   const commands=moves.filter(m=>m.op==='walk');
   assert.equal(commands.length,expected.length);
   const replies=views.filter(v=>v.rev!=null||v.accepted!=null||v.durable!=null);
   assert.deepEqual(replies.map(v=>[v.rev,v.accepted]),expected);
   for(const [i,r] of replies.entries()){
     const command=commands[i];
     assert(Number.isSafeInteger(command.id)&&command.id>id);
     id=command.id;
     assert(command.play===play&&command.worker===worker&&r.worker===worker&&r.id===id);
     assert(r.ok===true&&r.durable===undefined&&r.saveState===undefined&&r.status?.saving===true);
     assert.equal(r.status.pending,initialPending+r.rev-start.rev);
     const finish=moves.find(m=>m.id===id&&(r.accepted==null?m.op==='reach'&&m.end:m.op==='land'));
     assert(finish?.worker===worker&&command.t<=finish.t&&finish.t<=r.t);
     if(r.accepted!=null)assert(finish.at===r.accepted&&finish.version===r.version);
   }
   // Offline decisions only append to the queue. One clean notice may
   // confirm multiple accepted replies if the writer coalesced them.
   const last=replies.at(-1);
   let clean=false;
   for(const v of views){
     assert(v.ok!==false&&v.limit==null);
     if(!v.saveState&&v.status==null)continue;
     assert.equal(v.worker,worker);
     const s=v.status;
     assert(Number.isSafeInteger(s?.seq)&&s.seq>seq);
     seq=s.seq;
     assert(s.ready===true&&s.saveError===null&&typeof s.saving==='boolean');
     if(v.saveState){
       assert(v.saveState===true&&v.play===play&&v.id==null&&v.rev==null);
       clean=!s.saving&&s.seq>last.status.seq&&v.t>=last.t&&s.pending===last.status.pending;
     }
   }
   assert(clean,'Missing clean phone commit after final live reply');
 }
 verify(row.logs,[[start.rev+n,n],[end.rev,2]]);
 if(row.mode==='free')verify(row.stopLog,[[row.stopped.rev,undefined]]);
}
module.exports=function check(row,movement=true){
 const {kind,n,width,path,start,logs:l,dispatch:s,end,mode}=row;
 const {inputs,trace,frames,tasks,long,views,moves,landing}=l;
 const idle=trace[landing],down=inputs.at(-2),up=inputs.at(-1);
 const next=trace.find(b=>b.t>=up.t&&b.stride&&!equal(b.p,idle.p));
 const first=frames.find(f=>f.raf===up.raf);
 const at=t=>ms(t-idle.t),until=tasks.at(-1).next+1000;
 const gaps=frames.slice(1).map((f,i)=>({from:at(frames[i].t),to:at(f.t),ms:ms(f.t-frames[i].t)}))
     .filter(f=>f.to>=0&&f.from<at(until)).sort((a,b)=>b.ms-a.ms);
 const pending=long.filter(o=>o.t+o.duration>=idle.t&&o.t<=until).map(o=>[at(o.t),o.duration]);
 const px=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 const prev=trace[trace.indexOf(next)-1];
 const turn=mode==='free';
 const summary={kind,client:row.client,worker:row.worker,down:at(s.down),up:at(s.up),received:[at(down.t),at(up.t)],queue:[ms(down.t-down.event),ms(up.t-up.event)],
   command:at(moves.find(m=>m.op==='walk'&&m.t>=up.t)?.t),next:at(next?.t),fromRelease:ms(next?.t-s.up),onFirst:next?.raf===first?.raf,
   px:next?ms(px(next.xy,prev.xy)):null,
   tasks:tasks.map(r=>({at:at(r.t),handler:ms(r.done-r.t),decode:ms(r.decoded-r.t),wireTerrain:r.wireTerrain,pack:r.wirePack,orders:r.orders,omitted:r.reused?.length,chart:r.reused?.some(p=>p.join(".")==="chart.chart.floors.0.cells"),blitAfter:ms(trace.find(b=>b.t>=r.t)?.t-r.t),next:ms(r.next-r.t),frame:ms(r.frame-r.t),terrain:r.terrainIdentity,controls:r.controls})),
   gaps:gaps.slice(0,3),stalls:pending,nFrames:gaps.length,through:at(until),idleDrift:ms(Math.max(...trace.slice(landing).filter(r=>r.t<up.t).map(r=>px(r.xy,idle.xy)))),
   moved:end.at,cold:row.cold?.rev,stop:row.stopped?.rev,actions:row.count,matchedOffers:row.checks?.filter(Boolean).length};
 assert(end.retained&&!end.stop&&end.mode===mode);
 assert.equal(end.rev,start.rev+n+2);
 assert.deepEqual(end.at,path.at(-1));
 assert.equal(path.length,n+3);
 assert(trace.slice(0,landing).some(t=>t.stride));
 assert.equal(row.cpu,1);
 assert.deepEqual(row.initial,start);
 assert.deepEqual(l.errors,[]);assert(!views.some(v=>v.ok===false||v.limit!=null));
 assert.equal(start.pace,row.rate===3?'3':null);assert.equal(start.fast,row.rate!==1);
 assert.equal(inputs.length,turn?6:4);assert(inputs.every(i=>i.trusted&&i.board));
 assert(!idle.stride&&!idle.stop&&idle.mounted&&equal(idle.p,path[n])&&s.t===idle.t&&s.board);
 assert(s.down>=s.t&&s.down<s.up&&down.t<up.t);
 if(movement)assert(Math.abs(s.down-s.t-150)<8);
 assert(Number.isSafeInteger(start.rev)&&typeof start.stamp==='string'&&start.stamp.length>0);
 assert(typeof row.cold.stamp==='string'&&row.cold.stamp.length>0);
 assert.deepEqual(moves.filter(m=>['land','walk','extend','redirect'].includes(m.op)).map(m=>m.op),
     turn?['walk','redirect','land','walk','land']:['walk','land','walk','land']);
 if(legacy.has(row.worker))assert.deepEqual(views.filter(v=>v.rev).map(v=>[v.rev,v.durable]),[[start.rev+n,n],[start.rev+n+2,2]]);
 else localSaves(row);
 assert.equal(tasks.length,2);assert(frames.at(-1).t>=until);
 if(row.count){assert.equal(row.checks.length,row.count);assert(row.checks.every(Boolean))}else assert(row.noActionsHidden);
 for(const task of tasks){
   assert(task.controls.board&&task.controls.stop&&task.controls.camera===mode);
   assert.equal(task.terrainIdentity,true);
   assert(task.reused.some(path=>path.join('.')==='frame.orbit.terrain'));
   assert(!task.wireTerrain&&task.wirePack);
 }
 assert.equal(tasks.at(-1).controls.walking,false);
 assert.equal(+tasks.at(-1).controls.actions,row.count);
 assert(next.mounted&&next.stop&&(!movement||summary.onFirst)&&px(next.xy,prev.xy)>0&&next.xy.every((v,i)=>between(v,0,i?width===320?700:844:width)));
 assert(next.p.slice(0,2).reduce((acc,x,i)=>acc+(x-idle.p[i])*(path[n+1][i]-idle.p[i]),0)>0);
 assert(equal(trace.at(-1).p,end.at)&&!trace.at(-1).stride);
 for(const t of trace.slice(0,landing).filter(t=>t.stride)){
   const d=t.phase/(Math.PI*2),i=Math.floor(d);
   assert(d<=n&&t.mounted&&t.stop);
   assert(equal(t.p,path[i].map((v,k)=>v+(path[i+1][k]-v)*(d-i))));
 }
 if(turn){
   for(const t of trace.concat(row.stopLog.trace))assert.deepEqual(t.cam,trace[0].cam);
   assert(row.stopped.rev>end.rev&&row.stopped.rev<end.rev+4&&!row.stopped.stop);
   assert(equal(row.stopped.at,path[n+2-(row.stopped.rev-end.rev)]));
   const {inputs:events,moves:stopMoves}=row.stopLog;
   assert(events.every(i=>i.trusted));
   assert.deepEqual(events.map(i=>i.type),Array(row.count?4:2).fill(['pointerdown','pointerup']).flat());
   if(row.count)assert(events[2].target==='oh-close'&&events[3].target==='oh-close');
   assert(events.slice(-4,-2).every(i=>i.board)&&events.slice(-2).every(i=>i.target.includes('oh-stop')));
   assert.deepEqual(stopMoves.map(m=>m.op),['walk','reach']);
   assert(stopMoves[1].end&&stopMoves[1].count===row.stopped.rev-end.rev);
 }else{
   assert(summary.idleDrift<2);
   for(const t of trace.slice(landing))assert.deepEqual(t.cam.slice(1),idle.cam.slice(1));
 }
 if(row.cpu===1)for(const k of ['rev','at','pace','fast','stamp'])assert.deepEqual(row.cold[k],(row.stopped??end)[k]);
 if(!movement)return summary;
 assert.deepEqual(pending,[],'long tasks across landing, both replies and idle');
 assert(gaps[0].ms<50,'frame gap >=50 ms');
 assert(summary.queue.every(ms=>ms>=0&&ms<50),'input queued >=50 ms');
 return summary;
}
