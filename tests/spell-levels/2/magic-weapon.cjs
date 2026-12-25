'use strict';
const assert=require('node:assert/strict');
const {ready,p,suppress,Links}=require('./protection-from-poison.cjs');
const {bonus}=require('./healing-spirit.cjs');
const {scene}=require('./earthbind.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const h=require('../../../campaign/spell-levels/2/magic-weapon.cjs');
const f=ready(h,6,null,'hero',['item']),{s,q,a,handlers}=f;
const engine=create(library,scene,handlers);
Object.assign(a,{touch:true,weapon:'item',instance:'item.1',nonmagicalReviewed:true});
s.units.item={kind:'object',type:'weapon',magical:true,place:'room',position:p(0,0),occupies:false,
  instance:'item.1',destroyed:false,heldBy:'hero',carriedBy:'hero'};
assert.throws(()=>engine.quote(s,q));s.units.item.magical=false;
const n=bonus(f,scene);
assert.deepEqual(h.traits(n,'item'),{magical:true,attack:3,damage:3});
assert.equal(h.traits(suppress(n),'item').attack,0);
assert.equal(h.traits(Links.advance(n,3600),'item').damage,0);
Object.assign(n.units.item,{heldBy:'ally',carriedBy:'ally',position:p(1,0)});
const e={actor:'ally',weapon:'item',serial:'item.1',reviewed:true,revision:n.revision,
  instance:n.revision,stamp:n.sceneStamp};
const base={attack:4,flat:1,magical:false};
assert.deepEqual(h.profile(n,e,base),{attack:7,flat:4,magical:true});
assert.equal(base.attack,4);
n.units.item.instance='item.2';
assert.throws(()=>h.profile(n,e,base));
assert.equal(h.traits(n,'item').magical,false);
console.log('Magic Weapon · rank 6 bonus replay, nonmagical touch, +3 follows item through transfer, replacement and expiry');
