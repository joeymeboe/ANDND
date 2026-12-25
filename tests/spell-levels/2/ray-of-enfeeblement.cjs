'use strict';
const {example,assert,next,follow}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/ray-of-enfeeblement.cjs');
const {cast,other,report}=example(h,'ally',2,({q,a,other})=>{
  q.targets=[other];a.target=other;
},[[20,15]]);
assert(cast.last.events[0].attack.passes&&cast.units[other].hp===120);
const turn=next(cast,other),attack={weaponAttack:true,ability:'str',amount:15};
assert.equal(h.damage(turn,other,attack),7);
assert.equal(h.damage(turn,other,{...attack,ability:'dex'}),15);
assert.equal(h.damage(turn,other,{...attack,weaponAttack:false}),15);
const end=follow(h.endTurn,turn,'end-turn',{},()=>20);
assert(!end.effects.length&&end.lastAgent.events[0].save.passes);
assert.equal(h.damage(end,other,attack),15);
report(end);
