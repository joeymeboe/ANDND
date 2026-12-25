'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {pay}=require('../../spell-world/authority.cjs');
const {p}=require('../../spell-world/geometry.cjs');
const h=require('../../../campaign/spell-levels/2/shatter.cjs');
test('Shatter · armor and inorganic bodies, silence, ordered saves and loose objects',()=>{
  const f=setup(h,'hero',2),{s,q,a,engine,other}=f;
  assert.equal(s.casters.hero.cls,'wizard');
  Object.assign(a,{center:p(5,0),objectsReviewed:true,silence:[p(6,0)]});
  s.units.watcher.cls='armor';
  s.units[other].inorganic=false;
  s.units.stone={...structuredClone(s.units[other]),inorganic:true,position:p(3,0)};
  s.units.quiet={...structuredClone(s.units[other]),position:p(6,0)};
  s.order=['watcher',other,'stone','quiet','hero'];
  const box={kind:'object',place:'room',position:p(7,0),simpleDamage:true,magical:false,
    hp:12,maxHp:12,heldBy:null,wornBy:null,carriedBy:null};
  Object.assign(s.units,{box,magic:{...box,magical:true},carried:{...box,position:p(4,0),carriedBy:other},
    'quiet-box':{...box,position:p(6,0)}});
  assert.throws(()=>engine.quote(s,{...q,rank:1}));
  const empty=structuredClone(s);empty.casters.hero.components.items=[];
  assert.throws(()=>engine.quote(empty,q));
  const saves=[20,1,20,19,1];
  const {next}=pay(f,d=>d===8?5:saves.shift());
  assert.deepEqual(next.last.rolls.map(r=>r.sides),[8,8,8,20,20,20,20,20]);
  const {events}=next.last.local.report;
  assert.deepEqual(events.map(e=>[e.id,e.delta.damage]),[['watcher',15],[other,7],['stone',15],['box',15]]);
  assert.deepEqual(events[0].save.die,[20,1]);assert.deepEqual(events[2].save.die,[19,1]);
  assert(next.units.box.destroyed);
  for(const k of ['magic','carried','quiet','quiet-box'])assert.deepEqual(next.units[k],s.units[k]);
});
