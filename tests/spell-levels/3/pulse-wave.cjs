'use strict';
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {p}=require('../../spell-world/travel.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {pay}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/3/pulse-wave.cjs');
function exercise(actor,rank,mode){
  const f=setup(h,actor,rank),{a,other,s,q,engine}=f,sign=mode==='push'?1:-1;
  const path=x=>Array.from({length:sign===1?rank:Math.min(rank,x)},(_,i)=>p(x+sign*(i+1),0));
  s.units.watcher.position=p(12,0);
  const obj={place:'room',kind:'object',position:p(1,0),occupies:false,secured:false};
  s.units.sack=obj;s.units.chest={...obj,secured:true};
  Object.assign(a,{pathsReviewed:true,orderReviewed:true,mode,paths:{[other]:path(4),sack:path(1)}});
  const old=a.paths[other];a.paths[other]=[p(4-sign,0)];assert.throws(()=>engine.quote(s,q));a.paths[other]=old;
  const {next:n,rec}=pay(f,d=>d===20?1:3);
  assert.equal(n.units[other].hp,100-3*(rank+3));
  assert.equal(n.units[other].position.q,Math.max(1,4+sign*rank));
  assert.equal(n.units[other].remaining,15);assert.equal(n.units.chest.position.q,1);
  assert.equal(n.units.sack.position.q,sign===1?1+rank:1);
  assert.equal(n.units.watcher.hp,100);assert.equal(n.last.rolls.length,rank+4);
  return {actor,rank,mode,digest:hash(rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[3,4,5,6,7].flatMap(r=>['push','pull'].map(m=>exercise(k,r,m))))));
