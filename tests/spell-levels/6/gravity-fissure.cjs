'use strict';
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {p}=require('../../spell-world/travel.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {pay}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/6/gravity-fissure.cjs');
function exercise(actor,rank,origin,wall=false){
  const f=setup(h,actor,rank),{a,other,s,q,engine}=f;
  Object.assign(a,{includeOrigin:origin,pathsReviewed:true,orderReviewed:true,
    paths:{[actor]:[p(1,0)],watcher:[p(21,0),p(20,0)]}});
  s.units.watcher.position=p(22,0);if(wall)s.blocked=22;
  assert(!JSON.stringify(engine.quote(s,q)).includes('watcher'));
  const {next:n,rec}=pay(f,d=>d===20?1:3);
  const amount=3*(rank+2);
  assert.equal(n.units[other].hp,100-amount);
  assert.equal(n.units[actor].hp,100-amount);assert.equal(n.units[actor].position.q,origin?0:1);
  assert.equal(n.units.watcher.position.q,wall?22:20);
  assert.equal(n.units.watcher.hp,wall?100:100-amount);
  assert.equal(n.last.local.report.events.length,wall?2:3);
  const {next:b}=pay(f,d=>d===20?20:3);
  assert.equal(b.units[other].hp,100-Math.floor(amount/2));
  assert.equal(b.units[actor].hp,origin?100-Math.floor(amount/2):100);
  assert.equal(b.units.watcher.hp,100);assert.equal(b.units.watcher.position.q,22);
  return {actor,rank,origin,wall,digest:hash(rec),saved:hash(b.last)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[6,7].flatMap(r=>[
  exercise(k,r,false),exercise(k,r,true),exercise(k,r,false,true)]))));
