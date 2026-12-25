'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {field,pay,event,cold,none,p,turn,denied}=require('../3/magic-circle.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {wall}=require('../../../campaign/spell-world/space.cjs');
const Stride=require('../../../campaign/spell-world/stride.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/7/mirage-arcane.cjs');
const row=s=>s.wards['ward-4'];
function prepare(k,start=2){
  const tiles=[];
  for(let q=start;q<start+3;q++)for(let r=0;r<3;r++)tiles.push({
    at:p(q,r),source:r===2?'structure':'natural',kind:r?'structure':'natural',
    visuals:{sight:'marsh',sound:'frogs',smell:'peat',touch:'moss'},
    terrain:r===1?'blocked':q===start?'difficult':'normal',base:q===start+1?'difficult':'normal'});
  const a={authorized:true,origin:p(start,0),feet:15,complete:true,surveyed:true,costReviewed:true,
    shapePreserved:true,appearanceReviewed:true,tiles,
    pieces:[{id:'reed',at:p(start,0),illusory:true,removable:true}]};
  const f=field(h,k,7,a,{width:start+5,height:3,seconds:600}),{s,other}=f;
  for(const edge of s.places.room.links)if(edge.to.q===start+1)edge.feet=10;
  s.units[k].instance=1;s.units[other].instance=2;
  s.units.watcher.instance=3;s.units.watcher.position=p(start+2,2);
  return f;
}
function limits(k){
  const f=prepare(k),{a,s,engine,q}=f;
  for(const [record,name,value] of [[a,'feet',5285],[a,'feet',10],[a,'authorized',false],[a,'complete',false],
    [a,'appearanceReviewed',false],[a,'shapePreserved',false],[a,'costReviewed',false],
    [a.tiles[0],'at',a.tiles[1].at],[a.tiles[0],'kind','creature'],[a.tiles[1],'source','creature'],
    [a.tiles[2],'base','difficult'],[a.tiles[0].visuals,'sight','unapproved new words'],
    [a.pieces[0],'illusory',false],[a.pieces[0],'at',p(5,0)],[s.places.room,'authorized',false],
    [s.casters[k].components,'canSpeak',false],[s.casters[k].components,'freeHands',0]]){
    const prior=record[name];record[name]=value;denied(f);record[name]=prior;
  }
  for(const bad of [{rank:6},{rank:8},{point:a.origin},{mode:'ritual'}])assert.throws(()=>engine.quote(s,{...q,...bad}));
  s.blocked=2;denied(f);delete s.blocked;
  const far=prepare(k,80);eq(far.engine.quote(far.s,far.q).seconds,600);
  const quote=engine.quote(s,q);assert(!/marsh|frogs|reed|watcher|structure/.test(JSON.stringify(quote)));
  const {n,report}=pay(f);eq(n.places,s.places);eq(n.units,s.units);
  eq(n.casters[k].components,s.casters[k].components);eq(row(n).until,n.clock+864000);
  s.wards=cold(n.wards);s.clock=n.clock;denied(f);
  return {n,report,other:f.other};
}
function exercise(n,k,other){
  const ev=(s,actor,more={})=>event(s,actor,{caster:k,...more});
  const view=(s,more={})=>h.project(s,ev(s,other,
    {at:p(2,0),kind:'natural',sense:'sight',truesight:false,perceived:true,...more}));
  for(const [sense,image] of Object.entries({sight:'marsh',sound:'frogs',smell:'peat',touch:'moss'})){
    eq(view(n,{sense}),{kind:'natural',sense,image,aware:false});
    const aware=view(n,{sense,truesight:true});
    if(sense==='sight')eq(aware,{aware:true,seeThrough:true});
    else eq(aware,{kind:'natural',sense,image,aware:true});
  }
  eq(view(n,{at:p(2,1)}).kind,'structure');
  eq(view(n,{at:p(2,2),kind:'structure'}).kind,'structure');
  for(const kind of ['creature','object','equipment'])eq(view(n,{at:p(4,2),kind}),null);
  eq(view(n,{at:p(5,0)}),null);
  for(const bad of [{perceived:false},{instance:44},{caster:other},{reviewed:false},{stamp:'old'},{revision:1}])
    assert.throws(()=>view(n,bad));
  const walk=(s,q,r=0)=>h.step(s,ev(s,other,
    {to:p(q,r),kind:'walk',contactFree:true,permitted:true}),none);
  const take=s=>h.take(s,ev(s,other,{item:'reed',accessible:true,interactionApproved:true}));
  const start=turn(n,other),original=cold(start);
  assert.throws(()=>take(start));assert.throws(()=>walk(start,3));
  const blocked=wall(start,start.revision,'barrier',{place:'room',edges:[[p(1,0),p(2,0)]]});
  assert.throws(()=>walk(blocked,2));
  const occupied=cold(start);occupied.units.watcher.position=p(2,0);assert.throws(()=>walk(occupied,2));
  const tired=cold(start);tired.units[other].remaining=9;assert.throws(()=>walk(tired,2));
  const inside=walk(start,2);eq(inside.units[other].remaining,20);
  const aware=cold(start);aware.units[other].truesight=true;eq(walk(aware,2).units[other].remaining,20);
  assert.throws(()=>walk(inside,2,1));eq(start,original);eq(inside.places,n.places);
  const carrying=take(inside);assert.throws(()=>take(carrying));
  eq(row(carrying).pieces[0].carrier.id,other);eq(carrying.units[other].items,['pack']);
  const road=walk(carrying,3);eq(road.units[other].remaining,15);
  eq(road,walk(cold(carrying),3));eq(road.places,n.places);
  const edge=walk(road,4);eq(edge.units[other].remaining,10);
  const left=walk(edge,5);eq(left.units[other].remaining,5);eq(row(left).pieces,[]);
  const back=walk(left,4);eq(back.units[other].remaining,0);eq(row(back).pieces,[]);
  eq(back.units[other].items,['pack']);eq(back.units.watcher,n.units.watcher);
  const stride=walk(walk(Stride.begin(start,other,30),2),3);
  eq(stride.stride.spent,15);eq(stride.units[other].remaining,15);eq(stride.places,n.places);
  const transit=cold(carrying);transit.units[other].place='hall';
  eq(row(h.reconcile(transit)).pieces,[]);eq(row(carrying).pieces.length,1);
  const end=(s,kind,more={})=>h.end(s,ev(s,k,{kind,safe:true,succeeded:true,authorized:true,...more}));
  const last=advance(carrying,863999);eq(view(last).image,'marsh');assert.throws(()=>end(last,'expire'));
  const day=advance(last,1);assert.throws(()=>view(day));assert.throws(()=>walk(day,3));
  const clean=end(day,'expire');eq(clean.wards,{});eq(clean.places,n.places);eq(clean.units,carrying.units);
  for(const bad of [{safe:false},{authorized:false},{succeeded:false}])assert.throws(()=>end(carrying,'dispel',bad));
  const off=end(carrying,'dispel');eq(off.wards,{});eq(off.places,n.places);assert.throws(()=>end(off,'dispel'));
  return {steps:[10,5,5,5,5],senses:4,carry:hash(carrying),left:hash(left),expired:hash(clean),dispel:hash(off)};
}
function test(k){
  const {n,report,other}=limits(k);return {...report,...exercise(n,k,other)};
}
function run(){return ['hero','ally'].map(test)}
module.exports={prepare,test,run};
if(require.main===module)console.log(JSON.stringify(run()));
