'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {pay,none}=require('../../spell-world/authority.cjs');
const {p,rail,grid}=require('../../spell-world/geometry.cjs');
const h=require('../../../campaign/spell-levels/7/fire-storm.cjs');
test('Fire Storm · paid cube chain, plant choice, one packet and private recovery',()=>{
  const f=setup(h,'hero',7),{s,q,other,a,engine}=f;
  assert.equal(s.casters.hero.cls,'cleric');
  const rows=Array.from({length:8},(_,i)=>rail(9,i%4,Math.floor(i/4)));
  const {cells,links,connect}=grid(rows);
  for(let i=0;i<8;i++)for(let j=0;j<9;j++){
    if(i%4)connect(rows[i-1][j],rows[i][j]);
    if(i>=4)connect(rows[i-4][j],rows[i][j]);
  }
  Object.assign(s.places.room,{cells,links,vegetation:{tree:{at:p(3,0),normal:true}}});
  s.units.tree={...structuredClone(s.units[other]),type:'plant',position:p(3,0)};
  s.units.crate={kind:'object',place:'room',position:p(6,1,1),simpleDamage:true,
    hp:80,maxHp:80,flammable:true,burning:false,heldBy:null,wornBy:null,carriedBy:null};
  s.units.satchel={...s.units.crate,position:p(4,0),carriedBy:other,occupies:false};
  s.units.outside={...s.units.crate,position:p(7,0)};
  Object.assign(a,{origin:p(3,0),gridApproved:true,sparePlants:true,cubes:[p(3,0)]});
  assert.throws(()=>engine.quote(s,q));
  a.cubes.push(p(5,2));assert.throws(()=>engine.quote(s,q));
  a.cubes[1]=p(5,0);
  const quote=engine.quote(s,q);
  assert.doesNotMatch(JSON.stringify(quote),/watcher|tree|crate|cubes|sparePlants/);
  a.sparePlants=false;
  assert.throws(()=>engine.commit(s,q,quote,null,none));
  a.sparePlants=true;
  const saves=[20,1];
  const {next}=pay(f,d=>d===10?5:saves.shift());
  assert.deepEqual(next.last.rolls.map(r=>r.sides),[10,10,10,10,10,10,10,20,20]);
  const events=next.last.local.report.events;
  assert.deepEqual(events.map(e=>[e.id,e.delta.damage]),[[other,17],['watcher',35],['crate',35],['satchel',35]]);
  assert(next.units.crate.burning&&!next.units.satchel.burning);
  assert.deepEqual(next.units.tree,s.units.tree);
  assert.deepEqual(next.places.room.vegetation,s.places.room.vegetation);
  assert.deepEqual(next.units.outside,s.units.outside);
});
