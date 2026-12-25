'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,p,turn,none,release}=require('../3/wall-of-sand.cjs');
const fields=require('../../../campaign/spell-engine/fields.cjs');
const h=require('../../../campaign/spell-levels/2/silence.cjs');
test('Silence · a measured barrier to sound, living checks at entry and release',()=>{
  const actor='hero',f=fixture(h,actor,2,{center:p(6,0)},12,1),{other}=f;
  const {next}=commit(f);
  assert(!h.inside(next,actor));assert(!h.inside(next,other));assert(h.inside(next,'watcher'));
  const route=Array.from({length:11},(_,i)=>p(i+1,0));
  assert(!h.sound(next,'room',route));
  const n=turn(next,other),e=follow(n,other,{kind:'walk',to:p(2,0)});
  const quiet=fields.step(n,e,none).world;assert(h.deafened(quiet,other));
  const off=release(quiet,actor);assert(!h.inside(off,other));assert(h.sound(off,'room',route));
});
