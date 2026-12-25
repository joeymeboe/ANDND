'use strict';
// Disposable 5 ft room, one earned cast of each new terrain effect.
const assert=require('node:assert/strict');
const {room,scene,cell}=require('./world-fixture.cjs');
const terrain=require('../../campaign/spell-build/integration/world-terrain.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const timing=require('../../game/spell-timing.js');
const req=(s,k,kind,instance=2)=>({reviewed:true,actor:k,kind,instance,revision:s.revision,
  stamp:s.sceneStamp,turn:s.turnNo});
const next=(s,k)=>({...s,turn:timing.next(s.turn,k),turnNo:s.turnNo+1,revision:s.revision+1});
const fail=()=>1,pass=()=>20,none=()=>assert.fail('unexpected draw');
const step=(s,q,die=none)=>terrain.step(s,{...req(s,'ally','walk',undefined),to:cell(q),clearance:true},die,scene);
const clone=s=>JSON.parse(JSON.stringify(s));
if(process.argv.includes('--joins')){
  const {leg}=require('../../campaign/spell-world/motion.cjs');
  const motion=(s,e,draw)=>leg(s,e,{scene},draw);
  const entangled=room(terrain,'entangle',1,[],{center:cell(2),corner:cell(2),ground:true});
  const floor=next(entangled.cast([20]),'ally');
  const arrived=terrain.step(floor,{...req(floor,'ally','walk'),to:cell(2)},none,scene,motion).world;
  assert.equal(arrived.units.ally.remaining,5);
  assert.deepEqual(arrived.areas,{});
  const trap=room(terrain,'snare',1,[],{ground:true,center:cell(0)},{context:'field'});
  trap.s.casters.hero.components.items.push({id:'cord',type:'rope-25-ft',owner:'hero',quantity:1});
  const n=next(trap.cast(),'hero'),instance=n.effects[0].instance;
  n.units.ally.position=cell(2);
  const enter={...req(n,'hero','walk',instance),to:cell(1),clearance:true};
  assert.throws(()=>terrain.step(n,{...enter,instance:instance+1},none,scene,motion));
  const hit=terrain.step(n,enter,fail,scene,motion).world;
  assert(!C.traits(hit,'hero').canMove);
  console.log('PASS terrain joins, corner mask, single motion charge, within-area snare, stale instance.');
  return;
}
{
  const {s,cast}=room(terrain,'entangle',1,[],{ground:true,center:cell(1)});
  s.units.ally.mods={str:1};
  const n=next(clone(cast([20,1],x=>x.offer.center=cell(6))),'ally');
  assert(!C.traits(n,'ally').canMove&&C.traits(n,'hero').canMove);
  assert.throws(()=>step(n,2));
  const saved=terrain.escape(n,req(n,'ally','escape'),pass);
  assert(C.traits(saved.world,'ally').canMove&&saved.world.turn.actions===0);
  assert.equal(step(saved.world,2).world.units.ally.remaining,5);
  const expired=Links.advance(n,60);
  assert(!terrain.active(expired,'room'));
  assert(C.traits(expired,'ally').canMove);
}
{
  const {s,cast}=room(terrain,'grease',1,[],{ground:true,center:cell(2)});
  s.units.ally.remaining=50;
  let n=next(cast(),'ally');
  n=step(n,2,pass).world;
  assert.equal(n.units.ally.remaining,40);
  n=step(n,1).world;
  const entered=step(n,2,fail);
  n=entered.world;
  assert(C.list(n,'ally').some(c=>c.kind==='prone'));
  assert.deepEqual(terrain.due(n,'ally'),[2]);
  n=terrain.end(n,req(n,'ally','end'),pass,scene).world;
  assert.throws(()=>terrain.end(n,req(n,'ally','end'),none,scene));
  assert.equal(C.list(Links.advance(n,60),'ally')[0].kind,'prone');
}
{
  const {cast}=room(terrain,'fog-cloud',2,[],{center:cell(2),windMph:9});
  const n=cast(),ray={clear:true,visible:true,cover:2};
  assert.deepEqual(terrain.sight(n,'room',[cell(11),cell(10)],ray),{...ray,visible:false});
  assert.deepEqual(terrain.sight(n,'room',[cell(11),cell(12)],ray),ray);
  const wind={...req(n,'hero','wind'),windMph:10};
  assert.throws(()=>terrain.wind(n,{...wind,windMph:9}));
  assert(!terrain.active(terrain.wind(n,wind).world,'room'));
}
{
  const {s,cast,quote}=room(terrain,'snare',1,[],{ground:true,center:cell(0)},{context:'field'});
  s.units.ally.position=cell(2);
  Object.assign(s.units.ally,{investigation:2,arcana:2});
  assert.throws(quote);
  s.casters.hero.components.items.push({id:'cord',type:'rope-25-ft',owner:'hero',quantity:1});
  const n=next(clone(cast()),'ally'),instance=n.effects[0].instance;
  assert.equal(n.clock,s.clock+60);
  assert(!n.casters.hero.components.items.some(r=>r.id==='cord'&&r.quantity));
  const seen=terrain.inspectTrap(n,{...req(n,'ally','inspect',instance),perceived:true},pass);
  assert(seen.world.effects[0].surface.seen.includes('ally'));
  const enter=die=>terrain.step(n,{...req(n,'ally','walk',instance),to:cell(1),clearance:true},die,scene).world;
  assert(!terrain.active(enter(pass),'room'));
  const caught=enter(fail);
  assert(!C.traits(caught,'ally').canMove&&caught.effects.some(x=>x.inverted&&x.heightFeet===3));
  const released=terrain.end(caught,req(caught,'ally','end',instance),pass,scene);
  assert(!terrain.active(released.world,'room')&&C.traits(released.world,'ally').canMove);
  assert(!terrain.active(terrain.disarm(caught,{...req(caught,'ally','disarm',instance),reach:true},pass).world,'room'));
}
console.log('PASS terrain, four casts, restrained escape, movement costs, re-entry, end, fog, rope, trigger and release.');
