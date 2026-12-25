'use strict';
const assert=require('node:assert/strict');
const {ready,none,suppress,Links}=require('./protection-from-poison.cjs');
const {bonus}=require('./healing-spirit.cjs');
const h=require('../../../campaign/spell-levels/2/branding-smite.cjs');
const Greater=require('../../../campaign/spell-levels/4/greater-invisibility.cjs');
const f=ready(h,3,null,'hero',[]),{s,a,other}=f;
a.arm=true;
s.effects.push({spell:'invisibility',caster:'watcher',target:other,rank:2,instance:1,
  concentration:true,condition:'invisible',conditionId:'veil',start:0,until:3600});
s.units[other].hp=40;s.units[other].maxHp=40;
const n=bonus(f);
assert(Greater.invisible(n,other));
const e={actor:'hero',target:other,revision:n.revision,stamp:n.sceneStamp,instance:n.revision,
  weaponAttack:true,hit:true,critical:true,magical:false,melee:false,verified:true,
  parts:[{type:'piercing',sum:6}]};
assert(!h.eligible(n,{...e,hit:false}));
assert(!h.eligible(n,{...e,weaponAttack:false}));
const hit=h.strike(n,e,d=>{assert.equal(d,6);return 2});
assert.equal(hit.lastSmite.rolls.length,6);
assert.equal(hit.units[other].hp,22);
assert.deepEqual(hit.lastSmite.hit.delta.entries.map(x=>[x.type,x.value]),[['piercing',6],['radiant',12]]);
assert.equal(h.light(hit,other).dim,5);assert(!Greater.invisible(hit,other));
assert.throws(()=>h.strike(hit,{...e,revision:hit.revision},none));
assert(Greater.invisible(suppress(hit),other));
assert(Greater.invisible(Links.advance(hit,60),other));
assert.deepEqual(hit.casters,n.casters);
console.log('Branding Smite · rank 3 bonus replay, first verified ranged critical, 6d6 radiant + ordinary packet, one trigger, suppression and expiry');
