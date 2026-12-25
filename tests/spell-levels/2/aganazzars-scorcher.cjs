'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {pay,none}=require('../../spell-world/authority.cjs');
const {p}=require('../../spell-world/geometry.cjs');
const h=require('../../../campaign/spell-levels/2/aganazzars-scorcher.cjs');
test('Scorcher · paid line reaches 30 feet, no object ignition or terrain mutation',()=>{
  const f=setup(h,'hero',3),{s,q,a,engine,other}=f;
  assert.equal(s.casters.hero.cls,'wizard');
  for(const [k,x] of [['edge',6],['beyond',7]])
    s.units[k]={...structuredClone(s.units[other]),position:p(x,0)};
  s.units.straw={kind:'object',place:'room',position:p(3,0),flammable:true,burning:false};
  const quote=engine.quote(s,q);
  assert.doesNotMatch(JSON.stringify(quote),/watcher|beyond|direction/);
  a.direction={q:-1,r:0};
  assert.throws(()=>engine.commit(s,q,quote,null,none));
  a.direction={q:1,r:0};
  const saves=[20,1,1];
  const {next}=pay(f,d=>d===8?5:saves.shift());
  assert.deepEqual(next.last.rolls.map(r=>r.sides),[8,8,8,8,20,20,20]);
  assert.deepEqual(next.last.local.report.events.map(e=>[e.id,e.delta.damage]),
    [[other,10],['watcher',20],['edge',20]]);
  assert.deepEqual(next.units.straw,s.units.straw);assert.deepEqual(next.units.beyond,s.units.beyond);
  assert.deepEqual(next.places,s.places);
});
