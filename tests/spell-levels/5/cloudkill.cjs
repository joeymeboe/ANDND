'use strict';
const assert=require('node:assert/strict');
const {fixture,follow,p,cold,none,turn}=require('../3/wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/5/cloudkill.cjs');
const {s,q,engine,journal,other}=fixture(h,'hero',6,{center:p(6,0)},14,2);
s.units[other].needsBreath=false;
const reader=journal(),rec=reader.append(reader.begin(),{
  kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null},none);
const out=reader.restore(cold(rec));
assert.deepEqual(out,rec.state);
assert.equal(out.casters.hero.pools['slot-6'].remaining,s.casters.hero.pools['slot-6'].remaining-1);
assert.equal(out.units.watcher.hp,100);
assert.equal(h.sight(out,'room',[p(1,0),p(2,0)],{visible:true,clear:true,cover:0}).visible,false);
const entry=h.step(out,follow(out,other,{kind:'forced',feet:5,to:p(2,0)}),d=>d===20?1:3);
assert.equal(entry.world.units[other].hp,82);
const n=turn(entry.world,other);
const start=h.start(n,follow(n,other,{kind:'start'}),d=>d===20?20:3);
assert.equal(start.world.units[other].hp,73);
assert.throws(()=>h.start(start.world,follow(start.world,other,{kind:'start'}),none));
const t=turn(start.world,'hero'),e=follow(t,'hero',{kind:'drift',routeReviewed:true,
  lowGroundReviewed:true,from:p(6,0),path:[p(7,0),p(8,0)]});
const drift=h.drift(t,e);
assert.equal(h.obscured(drift.world,'room',p(2,0)),false);
assert.equal(h.obscured(drift.world,'room',p(12,0)),true);
assert.deepEqual(drift.events,[]);
const clear=h.disperse(drift.world,follow(drift.world,'hero',{kind:'wind',strongWind:true}));
assert.equal(clear.effects.length,0);
console.log('Cloudkill · forced entry 18, next start 9, 10-foot drift without damage, strong wind cleared');
