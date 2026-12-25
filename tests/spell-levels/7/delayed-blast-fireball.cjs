'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,follow,commit,p,turn,cold,none,release}=require('../3/wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/7/delayed-blast-fireball.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
test('Delayed Blast Fireball · one recovered bead, host turn, loss of focus and touch boundaries',()=>{
  const actor='ally',f=fixture(h,actor,7,{center:p(2,0)},12,1),{s,other}=f;
  s.units.watcher.position=p(9,0);
  s.units.crate={kind:'object',simpleDamage:true,solid:true,position:p(3,0),place:'room',
    hp:60,maxHp:60,flammable:true,burning:false,wornBy:null,carriedBy:null};
  const {next}=commit(f);
  assert.deepEqual(next.last.rolls,[]);
  assert.equal(next.effects[0].surface.count,12);
  const end=n=>h.end(n,follow(n,actor,{kind:'end'})),charged=end(next);
  assert.equal(charged.effects[0].surface.count,13);assert.throws(()=>end(charged));
  const broken=Focus.resolve(charged,{actor,instance:2,reason:'damage',damage:8,
    revision:charged.revision},()=>1);
  assert(broken.lastFocus.ended);
  assert.deepEqual(release(charged,actor).pendingBlast,broken.pendingBlast);
  assert.equal(Links.advance(charged,60).pendingBlast.link.surface.count,13);
  assert.throws(()=>Links.advance(charged,61));
  assert.throws(()=>Links.advance(broken,1));
  const explode=(n,view,draw)=>h.detonate(n,follow(n,actor,{kind:'detonate'}),view,draw);
  assert.throws(()=>explode(broken,scene(charged,actor),none),/Unavailable spell ruling/);
  const saves=[20,1];
  const blast=explode(cold(broken),scene(broken,actor),d=>d===6?2:saves.shift());
  assert(!blast.pendingBlast&&!blast.effects.length);
  assert.equal(blast.lastBlast.rolls.length,15);
  assert.deepEqual([blast.units[actor].hp,blast.units[other].hp,blast.units.watcher.hp],[87,74,100]);
  assert.equal(blast.units.crate.hp,34);assert(blast.units.crate.burning);
  assert.throws(()=>explode(blast,scene(blast,actor),none),/Unavailable spell ruling/);
  // Alternative contacts branch from the same paid snapshot. Only a
  // successful Dexterity save can carry the bead to the verified impact.
  const n=turn(charged,other);
  const touch=(state,impact,draw)=>h.touch(state,follow(state,other,{kind:'touch',contact:true,
    occurrence:'contact.1',impact}),scene(state,other),draw);
  const held=touch(n,null,()=>20);
  assert(held.effects.length&&!held.pendingBlast);
  assert.throws(()=>touch(held,null,none),/Unavailable spell ruling/);
  const impact={target:'watcher',firstCollision:true};
  const fail=touch(n,impact,()=>1);
  assert.equal(fail.lastBlast.center.q,2);assert(!fail.pendingBlast);
  const rolls=[20,1];
  const thrown=touch(n,impact,d=>d===6?2:rolls.shift());
  assert.equal(thrown.lastBlast.center.q,9);
  assert.equal(thrown.units.watcher.hp,74);assert.equal(thrown.units[other].hp,100);
  assert.deepEqual(thrown.casters,next.casters);
  assert(!thrown.effects.length&&!thrown.pendingBlast&&!thrown.units.crate.burning);
});
