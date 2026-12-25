'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,denied,p,turn,none,cold}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/spike-growth.cjs');
test('Spike Growth · each five feet counts, even inside and on a forced leg',()=>{
  const actor='hero',a={center:p(6,0),witnesses:[actor]};
  const f=fixture(h,actor,3,a,12,1),{s,other}=f;
  s.units[other].skills={perception:1};s.units.watcher.position=p(11,0);
  denied(f);a.groundReviewed=true;
  const {next}=commit(f),n=turn(next,other);
  assert(h.known(n.effects.at(-1),actor));assert(!h.known(n.effects.at(-1),other));
  const check=w=>follow(w,other,{kind:'notice',to:p(2,0)});
  const seen=h.notice(n,check(n),()=>20).world;
  assert(h.known(seen.effects.at(-1),other));assert.throws(()=>h.notice(seen,check(seen),none));
  const leg=(w,q,kind='walk')=>h.step(w,follow(w,other,{kind,to:p(q,0),feet:5}),d=>{
    assert.equal(d,4);return 3;
  },scene);
  const first=leg(seen,2),second=leg(cold(first.world),3),last=leg(second.world,4,'forced');
  assert.deepEqual([first,second,last].map(x=>x.world.units[other].hp),[94,88,82]);
  assert.deepEqual([first,second,last].map(x=>x.world.units[other].remaining),[20,10,10]);
});
