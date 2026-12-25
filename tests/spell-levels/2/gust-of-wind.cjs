'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,denied,p,turn,none}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/gust-of-wind.cjs');
test('Gust of Wind · forced path, movement toward caster, direction and protected flame',()=>{
  const actor='hero',a={direction:{q:1,r:1},side:1};
  const f=fixture(h,actor,2,a,14,3),{s,other}=f;
  s.units[other].saves.str=0;
  s.units.lamp={kind:'object',position:p(11,1),place:'room',occupies:false,burning:true,
    exposed:false,torchOrSmaller:true};
  denied(f);a.direction.r=0;
  const {next}=commit(f,d=>{assert.equal(d,2);return 1});
  assert.equal(next.units.lamp.burning,false);
  const n=turn(next,other),begin=w=>follow(w,other,{kind:'start',contactFree:true});
  const hit=h.start(n,begin(n),()=>1,scene).world;
  assert.deepEqual(hit.units[other].position,p(4,0));assert.equal(hit.units[other].remaining,30);
  assert.throws(()=>h.start(hit,begin(hit),none,scene));
  const walk=h.step(hit,follow(hit,other,{kind:'walk',to:p(3,0)}),none,scene).world;
  assert.equal(walk.units[other].remaining,20);assert.deepEqual(walk.areas,{});
  const w=turn(walk,actor),redirect=t=>h.redirect(t,follow(t,actor,{kind:'redirect',direction:{q:0,r:1},
    side:-1}),none,scene(t,actor)).world;
  const turned=redirect(w);assert(!turned.turn.bonus);assert.throws(()=>redirect(turned));
  assert(!h.gases(turned,'room',scene(turned,actor)).gust.some(p=>p.q>1));
});
