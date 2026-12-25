'use strict';
const assert=require('node:assert/strict');
const {fixture,pay,none,scene}=require('./authority.cjs');
const {cold,hash}=require('./knowledge.cjs');
const {p}=require('./travel.cjs');
const {step}=require('../../campaign/spell-world/movement.cjs');
const {run}=require('../../campaign/spell-world/path.cjs');
const contacts=require('../../campaign/spell-world/contacts.cjs');
const {advance}=require('../../campaign/spell-engine/links.cjs');
const timing=require('../../game/spell-timing.js');
function test(actor,mode){
  const f=fixture(actor,'spirit-guardians',3),{s,q,a,other}=f;
  s.turnSerial=13;q.targets=[actor];a.alignment=s.units[actor].alignment='evil';
  Object.assign(s.units[other],{position:p(4,0),hp:100,maxHp:100,conSave:0});
  const spell=mode==='circle'?'circle-of-power':'aura-of-life';
  s.effects=[{caster:other,target:other,spell,instance:9,rank:mode==='circle'?5:4,
    concentration:true,start:90,until:900}];
  const {next:n,rec}=pay(f);
  const move=(st,x)=>run(st,st.places.room,{kind:'forced',revision:st.revision,subject:other,path:[p(x,0)],feet:5}).world;
  const entered=move(n,3);
  assert.equal(entered.pendingContacts[0].reason,'enter');
  const finish=(st,draw)=>contacts.settle(st,st.revision,scene,draw);
  assert.throws(()=>contacts.settle(entered,entered.revision-1,scene,none));
  assert.throws(()=>contacts.settle(entered,entered.revision,st=>({...scene(st,other),id:'hall'}),none));
  const draw=d=>d===8?4:mode==='circle'?20:1;
  const first=finish(entered,draw);
  assert.deepEqual(first,finish(cold(entered),draw));assert.throws(()=>finish(first.world,none));
  const living=mode==='circle';
  assert.equal(first.world.units[other].hp,living?100:94);
  assert.equal(first.world.effects.some(e=>e.spell===spell),living);
  const again=move(move(first.world,4),3);
  assert(!again.pendingContacts);assert.equal(again.units[other].hp,first.world.units[other].hp);
  const begin=st=>contacts.start(st,{...st,turn:timing.next(st.turn,other),revision:st.revision+1,
    turnNo:st.turnNo+1,turnSerial:st.turnSerial+1},scene);
  const active=begin(again);
  assert.equal(active.events.length,1);assert.equal(active.events[0].reason,'start');
  assert.throws(()=>begin(active.world));
  const hit=finish(cold(active.world),draw);
  assert.equal(hit.world.units[other].hp,living?100:82);
  assert.deepEqual(hit.world.casters[actor],n.casters[actor]);
  const off=advance(again,600);
  assert(!begin(off).events.length);
  const held=advance(active.world,600);assert(!finish(held,none).result.length);
  const area=entered.pendingContacts[0].area;
  const swept=step(n,n.places.room,{revision:n.revision,kind:'area',area,cells:[p(4,0)]});
  assert.equal(swept.events.length,0);
  return {actor,mode,casts:hash(rec),hp:[entered,first.world,again,hit.world].map(x=>x.units[other].hp),
    entries:1,secondEntry:0,starts:1,expired:0,swept:0,digest:hash([first,again,hit,off])};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['circle','life'].map(m=>test(k,m)))));
