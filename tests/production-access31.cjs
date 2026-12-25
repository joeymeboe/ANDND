'use strict';
const a=require('node:assert/strict');
const {bind,hash}=require('../campaign/room-access31.cjs');
const {party}=require('../campaign/room-party31.cjs');
const frame={feet:5,extent:[4,2],origin:[20,40],pixelSize:[20,20],residual:.4,tolerance:1};
const plan={format:'andnd.survey.1',feet:5,outside:'quay',floors:[
 {frame,key:{A:'room',B:'bay',C:'box'},rows:['AABC','AAB#'],barriers:[],solids:[]},
 {frame,key:{D:'path',E:'loft'},rows:['DD#E','DDEE'],barriers:[],solids:[]}],
 connections:[
 {route:'entry',kind:'exterior',from:null,to:[0,0,0],out:[-1,0],mark:[10,30]},
 {route:'gate',kind:'concealed',from:[0,1,0],to:[0,2,0]},
 {route:'shutter',kind:'door',from:[0,2,0],to:[0,3,0]},
 {route:'climb',kind:'stairs',from:[0,2,1],to:[1,1,0],
   lower:[[3.2,1.1],[3.5,1.4]],upper:[[2.2,.4],[2.5,.5]]},
 {route:'turn',kind:'landing',from:[1,1,0],to:[1,2,1],via:[1,2,0],mark:[60,40]}]};
const doc={entry:'quay',places:['quay','room','bay','box','path','loft'].map(id=>({id})),
 routes:[['entry','quay','room'],['gate','room','bay'],['shutter','bay','box'],
 ['climb','bay','path'],['turn','path','loft']].map(([id,from,to])=>({id,from,to,back:'Back',needs:id==='gate'?['found']:[]}))};
const register={geometry:hash(plan),document:hash(doc),use:'named-review',offset:[10,20],
 thresholds:[{route:'entry',kind:'exterior',endpoints:['quay','room'],from:null,to:[0,0,0],mark:[10,30]},
 {route:'turn',kind:'landing',endpoints:['path','loft'],from:[1,1,0],to:[1,2,1],via:[1,2,0],mark:[60,40]}]};
const reader=bind(plan,doc,register),m=party(reader);
const ok=()=>new Set(doc.routes.map(q=>q.id)),none=()=>new Set(),lead=who=>who==='hero'?ok():none();
const actual={revision:0,actor:'hero',place:'path',at:[1,0,0]};
const request=reader.approach(actual,'turn',ok());
a.equal(request.walkFeet,5);
a.equal(request.segment.crossingFeet,null);a.equal(request.segment.tactical,false);
a.equal(request.segment.mode,'named');a(!request.path.some(p=>p[1]===2));
a.throws(()=>reader.scene.approach(actual,'turn',ok()));
const missing=bind(plan,doc,{...register,thresholds:[]});
a.throws(()=>missing.approach(actual,'turn',ok()));a(!missing.available('quay',ok()).length);
a.throws(()=>reader.approach({...actual,at:[1,2,0]},'turn',ok()));
a.throws(()=>reader.settle({...actual,actor:'ally'},request,ok()));
a.throws(()=>reader.settle(actual,request,none()));
a.throws(()=>reader.settle(actual,{...request,walkFeet:0},ok()));
for(const change of [r=>r.offset[1]+=2,r=>r.thresholds[1].via[1]++,r=>r.thresholds[1].endpoints.reverse(),
   r=>r.thresholds.push(r.thresholds[0]),r=>r.thresholds[0].mark[0]++,r=>r.use='play',r=>r.document='']){
 const r=structuredClone(register);change(r);
 a.throws(()=>bind(plan,doc,r));
}
const outside={place:'quay',at:null};
const start={actor:'hero',revision:0,party:{hero:outside,ally:outside}};
const go=(s,route,mode='together',seat)=>m.settle(s,m.prepare(s,{route,mode,seat},ok),ok);
const enter=go(start,'entry'),staged=go(enter,'gate');
a.throws(()=>go(staged,'shutter'));
const solo={route:'shutter',mode:'wait'},door=m.prepare(staged,solo,lead);
a.deepEqual(door.next.party.ally,staged.party.ally);a.deepEqual(go(door.next,'shutter','wait').party,staged.party);
a.throws(()=>m.settle(staged,door,none));
a.throws(()=>m.prepare(start,{route:'entry',mode:'together'},lead));
a.throws(()=>m.prepare(start,{route:'entry',mode:'auto'},ok));
a.throws(()=>m.settle(door.next,door,lead));
a.throws(()=>m.settle(staged,{...door,steps:[{}]},lead));
a.throws(()=>go(staged,'gate','together',[0,1,0]));
const select={...staged,actor:'ally'},up=go(select,'climb'),into=go(up,'turn'),back=go(into,'turn');
a.equal(into.party.ally.place,'loft');a.deepEqual(back.party,up.party);
a.deepEqual(go(enter,'entry').party,start.party);
a.throws(()=>go(door.next,'shutter','together'));
a.throws(()=>go({...door.next,party:{...door.next.party,ally:staged.party.hero}},'shutter','wait'));
console.log('PASS isolated thresholds, reserved-cell exclusion, known walk and unknown crossing distance, both directions and unchanged strict API.');
console.log('PASS explicit waiting and grouping, actor switch, seating, stale state, tampering, revoked grant, per-actor permission and full-room refusal.');
