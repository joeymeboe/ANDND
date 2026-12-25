'use strict';
const {example,assert,p,next,follow,Conditions}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/heat-metal.cjs');
const review={target:'plate',contactsComplete:true,contacts:[{id:'ally',kind:'worn',canDrop:false}]};
const {cast,actor,other,report}=example(h,'hero',3,({s,q,a,other})=>{
  s.units.plate={kind:'object',metal:true,manufactured:true,instance:'plate-a',place:'room',
    position:p(7),occupies:false,wornBy:other};
  q.targets=['plate'];Object.assign(a,review,{nextCasterTurn:3});
},[[8,2],[8,4],[8,6],[20,1]]);
assert.equal(cast.units[other].hp,108);
assert.equal(cast.units.plate.wornBy,other);
const victim=next(cast,other);
assert.equal(Conditions.disadvantage(victim,other),1);
assert.equal(Conditions.disadvantage(victim,other,false,true),1);
const turn=next(victim,actor);
assert(!h.disadvantage(turn,other));
const heated=follow(h.pulse,turn,'heat',{...review,nextCasterTurn:5},n=>n===20?20:2);
assert(!heated.turn.bonus&&heated.turn.actions===1&&heated.lastAgent.events[0].save.passes);
assert.equal(heated.units[other].hp,102);
assert(h.disadvantage(heated,other));
report(heated);
