'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,p,turn,none,release}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/2/warding-wind.cjs');
test('Warding Wind · voice alone, moving protection, caster exemption, gas, sight and hearing',()=>{
  const actor='ally',f=fixture(h,actor,3,{},8,3),{s,other}=f;
  s.casters[actor].components.freeHands=0;
  s.units.torch={kind:'object',position:p(2,1),place:'room',occupies:false,burning:true,
    exposed:true,torchOrSmaller:true};
  const {next}=commit(f);assert(!next.units.torch.burning);
  const view=w=>scene(w,actor);
  const step=(w,k,to)=>h.step(w,follow(w,k,{kind:'walk',to}),none,scene).world;
  assert(h.deafened(next,actor,view(next))&&h.deafened(next,other,view(next)));
  const moved=step(next,actor,p(0,1));assert.equal(moved.units[actor].remaining,25);
  const n=step(turn(moved,other),other,p(2,0));assert.equal(n.units[other].remaining,20);
  assert(h.gases(n,'room',view(n)).geometry.links.some(l=>!l.spread));
  const route=[p(4,0),p(3,0),p(2,0)];
  assert.equal(h.ranged(n,'room',route,view(n)).disadvantage,1);
  const outside=step(n,other,p(3,0));assert(!h.deafened(outside,other,view(outside)));
  const off=release(outside,actor);assert.equal(h.ranged(off,'room',route,view(off)).disadvantage,0);
});
