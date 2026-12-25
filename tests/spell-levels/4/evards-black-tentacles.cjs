'use strict';
// One measured room and one paid cast. A failed entry, a held turn and
// a successful escape use the same source and independent roll sequences.
const assert=require('node:assert/strict');
const {fixture,follow,p,cold,none,turn}=require('../3/wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/4/evards-black-tentacles.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const {s,q,engine,journal,other}=fixture(h,'hero',4,{groundReviewed:true,corner:p(2,0)},7,4);
s.units[other].mods={str:2,dex:1};
assert.equal(s.casters.hero.cls,'wizard');
const quote=engine.quote(s,q),reader=journal();
const saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
const out=reader.restore(cold(saved));
assert.deepEqual(out,saved.state);
assert.equal(out.casters.hero.pools['slot-4'].remaining,s.casters.hero.pools['slot-4'].remaining-1);
assert.equal(out.turn.actions,0);
assert.equal(out.effects[0].surface.cells.length,16);
assert.equal(out.units.watcher.hp,100);
const walk=turn(out,other);
const entry=h.step(walk,follow(walk,other,{kind:'walk',to:p(2,0)}),(d,i)=>{
  assert.equal(d,i===0?20:6);return [1,2,3,4][i];
});
assert.equal(entry.world.units[other].remaining,20);
assert.equal(entry.world.units[other].hp,91);
assert(!entry.events[0].save.passes);
assert(!Conditions.traits(entry.world,other).canMove);
const held=turn(entry.world,other);
const next=h.start(held,follow(held,other,{kind:'start'}),(d,i)=>{
  assert.equal(d,6);return [1,2,3][i];
});
assert(next.events[0].alreadyRestrained);
assert.equal(next.world.units[other].hp,85);
const escaped=h.escape(next.world,follow(next.world,other,{kind:'escape',ability:'str'}),d=>{
  assert.equal(d,20);return 15;
});
assert.equal(escaped.result.total,17);
assert.equal(escaped.world.turn.actions,0);
assert(Conditions.traits(escaped.world,other).canMove);
assert.equal(escaped.world.effects.length,1);
const source={spell:h.id,caster:'hero',target:'hero',rank:4,instance:2};
const masked=Links.event(next.world,{revision:next.world.revision,reviewed:true,kind:'suppress',
  source,by:'zone',until:next.world.clock+6},none);
assert(Conditions.traits(masked,other).canMove);
assert(!Conditions.traits(Links.advance(masked,6),other).canMove);
const expired=Links.advance(masked,60);
assert.deepEqual(expired.effects,[]);
assert(Conditions.traits(expired,other).canMove);
console.log('Evard’s Black Tentacles · paid replay, 10 feet spent, 9 entry and 6 held damage, escape 17, suppression and expiry');
