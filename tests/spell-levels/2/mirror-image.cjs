'use strict';
const assert=require('node:assert/strict');
const {cast,sequence,none,turn,follow}=require('./blur.cjs');
const h=require('../../../campaign/spell-levels/2/mirror-image.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const f=cast(h),{out,n,other,sight}=f;
assert.equal(current(out,'hero'),null);
assert.equal(h.active(out,'hero').images,3);
const next=turn(n,'hero');
const gone=h.dismiss(next,follow(next,'hero',{kind:'dismiss'}));
assert.equal(gone.turn.actions,0);
assert.deepEqual(gone.effects,[]);
assert.deepEqual(Links.advance(out,60).effects,[]);
sight.sees=false;
assert.equal(h.redirect(n,other,'hero',none),null);
sight.sees=true;sight.seesThrough=true;
assert.equal(h.redirect(n,other,'hero',none),null);
sight.seesThrough=false;
// A missed redirect, a missed image, three destroyed images, then a
// direct attack against the real creature. Only the last deals damage.
const tape=[[20,5],[20,2],[20,6],[20,5],[20,6],[20,8],[20,8],[20,12],[20,11],[20,20],[20,15],[6,4]];
const events=sequence(f,6,tape);
assert.equal(events[0].mirror.redirected,false);
assert.deepEqual(events.slice(1,5).map(e=>[e.mirror.threshold,e.mirror.hit,e.mirror.remaining]),
  [[6,false,3],[6,true,2],[8,true,1],[11,true,0]]);
assert.deepEqual(events.map(e=>e.attack.dc),[18,12,12,12,12,18]);
assert.deepEqual(events.map(e=>e.attack.passes),[false,false,false,false,false,true]);
assert(!events[4].attack.crit);
assert(events.slice(0,5).every(e=>!e.delta));
assert.equal(n.units.hero.hp,out.units.hero.hp-4);
assert(!h.active(n,'hero'));
console.log('Mirror Image · Wizard paid replay, 6/8/11 redirection, miss preserved copies, three image hits, one body hit, dismissal and expiry');
