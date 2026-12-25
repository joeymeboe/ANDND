'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,denied,p,turn,none,cold}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/cordon-of-arrows.cjs');
test('Cordon · reserved stack, first entry, end on a successful save, no duplicate expenditure',()=>{
  const actor='ally',a={center:p(1,0),groundReviewed:true,stock:'supply',serial:'one',exempt:['watcher']};
  const f=fixture(h,actor,3,a,12,1),{s,other}=f;
  s.units[other].position=p(8,0);
  s.units.supply={kind:'object',type:'arrow',instance:'one',owner:actor,carriedBy:actor,magical:false,
    destroyed:false,occupies:false,quantity:5,position:p(0,0),place:'room'};
  denied(f);s.units.supply.quantity=6;
  const {next}=commit(f);assert.equal(next.units.supply.carriedBy,null);
  const leg=(w,q,draw=none)=>h.step(w,follow(w,other,{kind:'walk',to:p(q,0)}),draw,scene).world;
  const n=turn(next,other),hit=leg(n,7,d=>d===20?1:5);
  assert.equal(hit.units[other].hp,95);
  const back=leg(leg(cold(hit),8),7);assert.equal(back.units.supply.quantity,5);
  const end=w=>follow(w,other,{kind:'end'});
  const final=h.end(back,end(back),()=>20,scene).world;
  assert.equal(final.units.supply.quantity,4);assert.equal(final.units[other].hp,95);
  assert.throws(()=>h.end(final,end(final),none,scene));
});
