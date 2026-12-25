'use strict';
const {example,assert,p,follow,next,Conditions}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/maximilians-earthen-grasp.cjs');
const {cast,actor,other,report}=example(h,'ally',2,({s,q,a,other})=>{
  s.units[other].saves.str=1;s.units[other].mods={str:1};
  q.targets=[other];Object.assign(a,{target:other,origin:p(6),ground:true});
},[[20,8],[6,4],[6,3]]);
assert.equal(cast.units[other].hp,113);
assert(!Conditions.traits(cast,other).canMove);
const held={from:p(6),target:other};
const crushed=follow(h.act,next(cast,actor),'crush',held,n=>n===20?19:3);
assert.equal(crushed.units[other].hp,110);
assert.equal(crushed.turn.actions,0);
const freed=follow(h.act,next(crushed,other),'escape',held,()=>17);
assert(Conditions.traits(freed,other).canMove);
assert.equal(freed.turn.actions,0);
assert.equal(freed.effects.length,1);
assert(freed.effects[0].anchor);
report(freed);
