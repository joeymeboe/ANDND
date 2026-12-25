'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none,each,turn,walk,ray}=require('./wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/3/sleet-storm.cjs');
const Z=require('../../../campaign/spell-world/zones.cjs');
const focus=require('../../../campaign/spell-focus.cjs');
function run(actor,rank){
  const a={center:p(10,0),groundReviewed:true,ground:Array.from({length:17},(_,i)=>p(i+2,0))};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  a.groundReviewed=false;denied(f);a.groundReviewed=true;
  a.ground.push(p(1,0));denied(f);a.ground.pop();
  const flame={place:'room',kind:'object',burning:true,exposed:true,occupies:false,position:p(3,0)};
  s.units.open=cold(flame);s.units.covered={...flame,exposed:false};
  s.units.carried={...flame,heldBy:other};
  s.places.room.cells.push(p(10,0,3),p(10,0,4));
  const {next,report}=commit(f),n=turn(next,other);
  assert(!n.units.open.burning);assert(n.units.covered.burning&&n.units.carried.burning);
  assert.equal(Z.sight(n,'room',[p(1,0),p(2,0)],ray).visible,false);
  const mask=n.effects.at(-1).surface.cells;
  assert(mask.some(x=>x.z===3));assert(!mask.some(x=>x.z===4));
  n.units[other].remaining=40;
  const enter=walk(n,other,p(2,0),()=>1),inside=enter.world;
  assert.equal(inside.units[other].remaining,30);assert(enter.events[0].fall);
  assert.equal(inside.units[other].conditions[0].kind,'prone');
  const up=walk(n,other,p(2,0),()=>20).world;
  assert(!up.units.carried.burning);
  up.units.covered.exposed=true;
  const carried=h.douse(up,follow(up,other));assert.deepEqual(carried.doused,['covered']);
  assert.throws(()=>h.douse(carried.world,follow(carried.world,other)));
  const outside=walk(carried.world,other,p(1,0)).world;
  const again=walk(outside,other,p(2,0),none).world;
  assert.equal(again.units[other].remaining,15);assert(!again.units[other].conditions.length);
  const startState=turn(again,other);
  startState.effects.push({spell:'bless',caster:other,target:other,rank:1,start:n.clock,
    until:n.clock+60,concentration:true,instance:1});
  const start=follow(startState,other,{kind:'start'});
  const lose=h.start(cold(startState),start,()=>1);
  assert(!focus.current(lose.world,other));assert(focus.current(lose.world,actor));
  assert.equal(lose.events[0].con.dc,startState.effects[0].dc);
  assert(lose.events[0].fall);assert.equal(lose.world.units[other].hp,100);
  assert.throws(()=>h.start(lose.world,follow(lose.world,other,{kind:'start'}),none));
  const keep=h.start(startState,start,d=>d===20?20:1);
  assert(focus.current(keep.world,other));assert(!keep.events[0].fall);
  for(const gone of [release(inside,actor),{...inside,clock:160}]){
    assert(!Z.perception(gone,other).obscured);assert(!gone.units.open.burning);
    assert.equal(gone.units[other].conditions[0].kind,'prone');
  }
  return {...report,steps:[10,5,10],prone:true,concentrationDC:lose.events[0].con.dc,doused:3};
}
if(require.main===module)each(run);
