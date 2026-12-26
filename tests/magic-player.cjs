// Deterministic clock and local, pre-authorized geometry only.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=require('../game/magic-player.js');
const out=path.join(__dirname,'../evidence/production/animation-engine/v1');
const evidence={};
const game=Object.freeze({hp:19,slots:1,decision:'ordinary',rolled:4});
function run(interval){
  let time=0,next=0,frames=[],max=0;
  const jobs=new Map(),trace=[];
  const c=P.timeline({now:()=>time,request:f=>{jobs.set(++next,f);max=Math.max(max,jobs.size);return next},
    cancel:i=>jobs.delete(i),paint:items=>{frames=items},
    edge:(track,item,phase,at)=>trace.push([at,track,item.id,phase])});
  function advance(until){
    while(time<until){
      time=Math.min(time+interval,until);
      const todo=Array.from(jobs.values());
      jobs.clear();todo.forEach(fn=>fn());
    }
  }
  const track='resolved',initial=JSON.stringify(game);
  const item=(id,duration)=>Object.freeze({id,duration});
  c.play(track,[[item('cast',185),item('rim',210)],[item('flight',390)],[item('impact',120)]]);
  c.play('fixture',[[item('marker',2000)]]);
  advance(105);assert.equal(frames.length,3);
  c.pause();assert.equal(jobs.size,0);advance(275);c.resume();
  advance(441);
  assert.deepEqual(frames.map(f=>f.item.id),['flight','marker']);
  c.cancel('fixture');assert.equal(frames.length,1);
  advance(910);assert(!c.pending&&!c.size&&!jobs.size&&!frames.length);
  c.play(track,[[item('volley',600)],[item('follow',200)]]);
  advance(1210);
  assert.equal(frames[0].t,.5);
  const stale=Array.from(jobs.values())[0];
  c.skip(track);assert(!jobs.size&&!c.pending&&!frames.length);
  c.dispose();stale();assert(!c.size&&!jobs.size&&!frames.length);
  assert.equal(max,1);
  assert.equal(initial,JSON.stringify(game));
  return trace;
}
const slow=run(71),fast=run(8);
assert.deepEqual(slow,fast);
assert.deepEqual(slow.filter(x=>x[3]==='finish').map(x=>x[0]),[185,210,600,720]);
assert(!slow.some(x=>x[2]==='follow'&&x[3]==='start'));
assert.equal(slow.filter(x=>x[2]==='impact'&&x[3]==='start').length,1);
evidence.clock={intervalsMs:[8,71],identical:true,trace:slow,gameUnchanged:true,callbacks:0};
const f={width:320,height:130,points:[[40,45],[90,85],[60,40]],actors:[2]};
const p=P.projection(f,160,65);
assert.deepEqual(p.path(['actor',{point:0},{point:1}]),[{x:30,y:20},{x:20,y:22.5},{x:45,y:42.5}]);
assert.equal(p.path([{point:0},{point:8}]),null);
assert.equal(p.point('target'),null);
assert.equal(P.projection(null,160,65),null);
const tools=P.layers(1000);
assert.equal(tools.bytes,1024);
for(let i=0;i<80;i++)assert.equal(tools.particle(1,i,2,.5),i<64);
tools.reset();
assert(tools.particle(1,2,3,1));
tools.dispose();
assert.equal(tools.bytes,0);
assert(!tools.particle(0,0,1,1));
evidence.pool={peak:tools.peak,attempts:80,retainedBytes:tools.bytes};
assert.equal(P.seed('abcdef0176543210'),0xdd99dd11);
if(!process.argv.includes('--check-only'))
  fs.writeFileSync(path.join(out,'chat2-clock.json'),JSON.stringify(evidence,null,2)+'\n');
console.log('PASS paired timeline, interruption, parallel marker, projection and allocation cap');
