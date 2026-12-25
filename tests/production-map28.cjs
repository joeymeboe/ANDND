// Public original passage fixture. No map or player records needed.
'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/room-survey.cjs');
const {propose,verify,previewOtherLead}=require('../campaign/map-audit28.cjs');
const plane={format:'andnd.survey.1',feet:5,outside:'street',
 floors:[{frame:{feet:5,extent:[4,2],origin:[20,40],pixelSize:[20,20],residual:0,tolerance:1},
   rows:['AAAA','BBBC'],key:{A:'aisle',B:'shop',C:'nook'},solids:[],barriers:[]}],
 connections:[
   {route:'out',kind:'exterior',from:null,to:[0,1,0],out:[0,-1]},
   {route:'west',kind:'door',from:[0,0,0],to:[0,0,1]},
   {route:'east',kind:'door',from:[0,2,0],to:[0,2,1]},
   {route:'window',kind:'concealed',from:[0,3,0],to:[0,3,1]}]};
const area={entry:'street',places:['street','aisle','shop','nook'].map(id=>({id})),
 routes:plane.connections.map(({route:id})=>({id,from:id==='out'?'street':'aisle',
   to:id==='out'?'aisle':id==='window'?'nook':'shop',back:'Back',needs:id==='window'?['known']:[]}))};
const scene=compile(plane,area);
const allow=new Set(area.routes.map(r=>r.id)),deny=new Set();
const seats=(lead,second)=>({revision:1,actor:'hero',positions:{hero:[0,lead,0],ally:[0,second,0]}});
const attempt=(start,id,mode)=>propose(scene,start,id,allow,allow,mode);
assert.equal(attempt(seats(1,0),'out','pair').hold,'geometry');
assert.equal(attempt(seats(3,2),'window','pair').hold,'capacity');
for(const mode of ['pair','wait','threshold'])
 assert.equal(attempt(seats(1,0),'west',mode).hold,'approach','No passing through a companion');
const trapped=attempt(seats(2,3),'east','pair');
assert.deepEqual(trapped,{hold:'return',alternateSeat:true});
const ok=attempt(seats(2,1),'east','pair');
verify(scene,seats(2,1),ok,allow,allow);
assert.equal(ok.stepFeet,0);assert.equal(ok.across.grouped,true);
const single=attempt(seats(3,2),'window','wait');
verify(scene,seats(3,2),single,allow,allow);
assert.equal(single.across.grouped,false);
assert.deepEqual(single.across.positions.ally,[0,2,0]);
const start=seats(0,1);
assert.equal(attempt(start,'east','wait').hold,'approach');
const plan=attempt(start,'east','threshold');
verify(scene,start,plan,allow,allow);
assert.deepEqual(plan.across.positions.ally,[0,3,0]);
assert.deepEqual(plan.home.at(-1),start.positions);
assert.equal(plan.stepFeet,40); // eight independent 5-foot moves, no estimate for crossing
for(const [forward,reverse] of [[allow,deny],[deny,allow]]){
 assert.equal(propose(scene,start,'east',forward,reverse,'threshold').hold,'permission');
 assert.throws(()=>verify(scene,start,plan,forward,reverse));
}
for(const change of [p=>p.stepFeet++,p=>p.home.pop(),p=>p.out.splice(1,1),
 p=>p.across.grouped=true,p=>p.back.positions.hero=[0,1,0],p=>p.mode='pair']){
 const changed=structuredClone(plan);change(changed);
 assert.throws(()=>verify(scene,start,changed,allow,allow));
}
assert.throws(()=>verify(scene,{...start,revision:2},plan,allow,allow));
assert.throws(()=>attempt(seats(1,1),'east','pair'));
assert.throws(()=>attempt(seats(1,3),'east','pair'));
assert.throws(()=>attempt(seats(1,0),'west','auto'));
console.log('PASS Cardinal steps, approach order, paired return, dedicated one-seat wait, threshold wait and reunion.');
console.log('PASS No automatic split, skipped occupied square, altered path, stale transfer, exterior, denied direction or unreviewed reverse seating.');

// The same narrow aisle with a nontrivial approach. The first available
// reverse seat changes order and would trap one traveler behind the other.
const before=structuredClone(start);
assert.deepEqual(attempt(start,'east','pair'),{hold:'return',alternateSeat:true});
const restored=propose(scene,start,'east',allow,allow,'pair','restore-seat');
verify(scene,start,restored,allow,allow,'restore-seat');
assert.deepEqual(restored.back.positions,restored.out.at(-1));
assert.deepEqual(restored.home,restored.out.slice().reverse());
assert.equal(restored.stepFeet,40);assert.deepEqual(start,before);
assert.throws(()=>verify(scene,start,restored,allow,allow)); // never implicitly enable a policy
assert.throws(()=>verify(scene,start,restored,allow,deny,'restore-seat'));
assert.throws(()=>propose(scene,start,'east',allow,allow,'wait','restore-seat'));
assert.equal(propose(scene,seats(3,2),'window',allow,allow,'pair','restore-seat').hold,'capacity');
assert.equal(propose(scene,seats(1,0),'out',allow,allow,'pair','restore-seat').hold,'geometry');
for(const mutate of [r=>r.back.positions.ally=[0,1,0],r=>r.back.positions.ally=r.back.positions.hero,
 r=>r.out.reverse(),r=>r.home.splice(1,1),r=>r.start.revision++,r=>r.policy='default']){
 const altered=structuredClone(restored);mutate(altered);
 assert.throws(()=>verify(scene,start,altered,allow,allow,'restore-seat'));
}
assert.equal(attempt(start,'east','pair').hold,'return');
const control=(place,at)=>{
 const position={place,at,revision:6,actor:'ally'};
 return {idx:2,position,choices:['west'],req:scene.approach(position,'west',new Set(['west']))};
};
const records=[control('aisle',[0,1,0]),control('shop',[0,0,1])];
const blocked=seats(1,0),swap=previewOtherLead(scene,blocked,'west',records);
assert(swap.reviewOnly);assert.equal(swap.originalActor,'hero');
assert.equal(swap.path.start.actor,'ally');
assert.deepEqual(swap.path.out,[blocked.positions]); // the companion already occupies the opening
assert.deepEqual(swap.path.home.at(-1),blocked.positions);
assert.deepEqual(blocked,seats(1,0));
assert.equal(attempt(blocked,'west','pair').hold,'approach');
for(const mutate of [r=>r.pop(),r=>r[0].choices=[],r=>r[1].choices=[],r=>r[1].idx++,
 r=>r[0].position.actor='hero',r=>r[1].position.actor='hero']){
 const changed=structuredClone(records);mutate(changed);
 assert.equal(previewOtherLead(scene,blocked,'west',changed).hold,'independent controls');
}
const changed=structuredClone(records);changed[0].req.walkFeet=0;
assert.throws(()=>previewOtherLead(scene,blocked,'west',changed));
console.log('PASS Explicit return-seat alternative retraces every step and preserves the original default refusal.');
console.log('PASS Companion-first preview preserves both positions and requires independent directional controls for that actor in one review sequence.');
