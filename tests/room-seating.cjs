// A fabricated two-floor inn tests paired endpoints and one-seat side rooms.
'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/room-survey.cjs');
const {aperture,staging}=require('../campaign/room-seating.cjs');
const {render}=require('../campaign/room-survey-mesh.cjs');
const frame={feet:5,extent:[4,2],origin:[20,40],pixelSize:[20,20],residual:.4,tolerance:1};
const plan={format:'andnd.survey.1',feet:5,outside:'wharf',floors:[
 {frame,key:{A:'porch',B:'hall',C:'box'},rows:['AABC','AAB#'],barriers:[],solids:[[1,1,'stool']]},
 {frame,key:{D:'room',E:'store'},rows:['DD#E','DDEE'],barriers:[],solids:[]}],
 connections:[
 {route:'front',kind:'exterior',from:null,to:[0,0,0],out:[-1,0]},
 {route:'gate',kind:'concealed',from:[0,1,0],to:[0,2,0]},
 {route:'shutter',kind:'door',from:[0,2,0],to:[0,3,0]},
 {route:'climb',kind:'stairs',from:[0,2,1],to:[1,1,0],
   lower:[[3.2,1.1],[3.5,1.4]],upper:[[2.2,.4],[2.5,.5]]},
 {route:'turn',kind:'landing',from:[1,1,0],to:[1,2,1],via:[1,2,0],mark:[60,40]}]};
const doc={entry:'wharf',places:['wharf','porch','hall','box','room','store'].map(id=>({id})),
 routes:[['front','wharf','porch'],['gate','porch','hall'],['shutter','hall','box'],
 ['climb','hall','room'],['turn','room','store']].map(([id,from,to])=>({id,from,to,back:'Back',needs:id==='gate'?['found']:[]}))};
const scene=compile(plan,doc),m=staging(scene),ok=new Set(doc.routes.map(x=>x.id));
const start={revision:1,actor:'hero',grouped:true,positions:{hero:[0,1,0],ally:[0,0,0]}};
const act=(s,id)=>m.settle(s,m.prepare(s,id,ok),ok);
const run=m.prepare(start,'gate',ok),next=m.settle(start,run,ok);
assert.deepEqual(next.positions,{hero:[0,2,0],ally:[0,2,1]});
assert.deepEqual(act(next,'gate').positions,start.positions);
assert.throws(()=>act(next,'shutter'));
const split={...next,grouped:false};
const boxed=act(split,'shutter');
assert.deepEqual(boxed.positions,{hero:[0,3,0],ally:[0,2,1]});
assert.deepEqual(act(boxed,'shutter').positions,split.positions);
assert.throws(()=>act({...boxed,positions:{...boxed.positions,ally:[0,2,0]}},'shutter'));
assert.throws(()=>m.settle(next,run,ok));
assert.throws(()=>m.settle(start,run,new Set()));
assert.throws(()=>m.settle({...start,revision:2},run,ok));
assert.throws(()=>m.settle({...start,grouped:false},run,ok));
const altered=structuredClone(run);altered.after.positions.ally=[0,1,0];
assert.throws(()=>m.settle(start,altered,ok));
for(const ally of [[0,1,0],[0,1,1],[0,2,0],[0,0,1],[0,9,8]])
 assert.throws(()=>act({...start,positions:{...start.positions,ally}},'gate'));
const upstairs=act({...next,actor:'ally'},'climb');
assert.equal(upstairs.actor,'ally');
assert.deepEqual(act(upstairs,'climb').positions,next.positions);
assert.throws(()=>act(upstairs,'turn'));
const marker=aperture(scene,'turn',[10,20]);
assert.equal(marker.traces.length,2);
assert.deepEqual(marker.center,[2.5,1,.062]);
const target=place=>render(scene,1,{place,routes:ok},{heldOffset:[10,20]}).targets.find(t=>t.route==='turn');
for(const place of ['room','store']){
 assert.deepEqual(target(place).center,marker.center);
 assert(target(place).held);
 assert(!render(scene,1,{place,routes:new Set()},{heldOffset:[10,20]}).targets.length);
}
for(const offset of [[0,0],[20,20],[10,10],[10,20.2],null])assert.throws(()=>aperture(scene,'turn',offset));
console.log('PASS reciprocal staged group and solo arrivals, explicit waiting, one-seat refusal, changed revision, permission, position and mode rejected.');
console.log('PASS both marker views agree at the registered seam. No held, occupied, diagonal, obstructed or stale crossing accepted.');
