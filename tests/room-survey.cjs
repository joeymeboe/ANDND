// Original two-floor fixture. No reader data or source images.
'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/room-survey.cjs');
const {render,object}=require('../campaign/room-survey-mesh.cjs');
const frame={feet:5,extent:[4,3],origin:[21,11],pixelSize:[17,19],residual:1,tolerance:2};
const sample={format:'andnd.survey.1',feet:5,outside:'shore',
 floors:[{frame,key:{A:'west',B:'east'},rows:['AABB','AABB','AAB#'],barriers:[[[0,0],[1,0]]],solids:[[0,2,'desk']]},
   {frame,key:{C:'loft',D:'store'},rows:['CCC#','CC#D','CCDD'],barriers:[],solids:[]}],
 connections:[
  {route:'front',kind:'exterior',from:null,to:[0,0,1],out:[-1,0]},
  {route:'door',kind:'concealed',from:[0,1,1],to:[0,2,1],width:.5,shift:.115},
  {route:'rise',kind:'stairs',from:[0,2,2],to:[1,2,0],lower:[[3.2,2.5],[3.7,2.5]],upper:[[3.3,.5],[3.6,.5]]},
  {route:'narrow',kind:'landing',from:[1,1,1],via:[1,2,1],to:[1,2,2]}]};
const doc={entry:'shore',places:['shore','west','east','loft','store'].map(id=>({id})),
 routes:[['front','shore','west'],['door','west','east'],['rise','east','loft'],['narrow','loft','store']]
  .map(([id,from,to])=>({id,from,to,back:'Return',needs:id==='door'?['permit']:[]}))};
const scene=compile(sample,doc);
const allowed=new Set(doc.routes.map(e=>e.id));
const denied=new Set(['front']);
const s={actor:'ally',place:'west',at:[0,0,0],revision:1};
assert.deepEqual(scene.get(s.at).center,[29.5,20.5]);
assert.deepEqual(scene.route(s.at,[0,1,0]),[s.at,[0,0,1],[0,1,1],[0,1,0]]);
assert.throws(()=>scene.route(s.at,[0,2,1]));
assert.throws(()=>scene.route(s.at,[0,0,2]));
assert.throws(()=>scene.approach(s,'door',denied));
const attempt=scene.approach(s,'door',allowed);
assert.equal(attempt.walkFeet,10);
assert.throws(()=>scene.settle({...s,actor:'hero'},attempt,allowed));
assert.throws(()=>scene.settle({...s,revision:2},attempt,allowed));
assert.throws(()=>scene.settle(s,attempt,denied));
assert.throws(()=>scene.settle(s,{...attempt,walkFeet:0},allowed));
const destination=scene.settle(s,attempt,allowed);
assert.deepEqual(destination,{place:'east',at:[0,2,1],actor:'ally',revision:2});
assert.throws(()=>scene.settle(destination,attempt,allowed));
const use=(p,route)=>scene.settle(p,scene.approach(p,route,allowed),allowed);
const next=use(destination,'rise');
assert.deepEqual(next.at,[1,2,0]);assert.throws(()=>use(next,'narrow'));
const back=use(use(next,'rise'),'door');
assert.deepEqual(back.at,[0,1,1]);assert.equal(back.actor,'ally');
assert.equal(use(back,'front').at,null);
const west=render(scene,0,{place:'west',routes:allowed});
const east=render(scene,0,{place:'east',routes:allowed});
const target=m=>m.targets.find(t=>t.route==='door');
assert.deepEqual(target(west).center,target(east).center);
assert.deepEqual(target(west).center,[2,1.615,.08]);
assert(!target(render(scene,0,{place:'west',routes:denied})));
assert.equal(render(scene,1,{place:'loft',routes:allowed}).targets.find(t=>t.route==='narrow').held,true);
const obj=object(east);
assert.equal(obj.split('\nf ').length-1,east.faces.length);assert.doesNotMatch(obj,/NaN|Infinity/);
const changes=[
 d=>d.floors[1].frame.feet=1,d=>d.floors[0].frame.residual=3,
 d=>d.floors[0].rows.pop(),d=>d.floors[0].key.A='east',
 d=>d.floors[1].rows[2]='CCDD?',d=>d.floors[0].solids.push([0,2,'crate']),
 d=>d.floors[0].solids.push([2,1,'crate']),d=>d.floors[0].barriers.push([[0,0],[0,1]]),
 d=>d.connections[0].out=[1,0],d=>d.connections[1].shift=1,d=>d.connections[1].from=[0,1,0],
 d=>d.connections[2].upper[0]=[2.1,.2],d=>d.connections[2].lower[0]=[3,NaN],
 d=>d.connections[3].via=[1,2,2],d=>d.connections.push(d.connections[0]),d=>d.connections.pop()];
for(const edit of changes){
 const bad=structuredClone(sample);edit(bad);assert.throws(()=>compile(bad,doc));
}
console.log('PASS surveyed two-floor controls, 10 ft same-room approach, offset reciprocal door centers, stairs, named exit, hidden opening, blocked corner and no double commit.');
console.log('PASS',changes.length,'malformed surveys rejected. Actor, revision, permission and cost changes also rejected unchanged.');
