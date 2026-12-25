'use strict';
const {example,assert,next,follow,Conditions}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/tashas-mind-whip.cjs');
const {cast,other,report}=example(h,'hero',3,({s,q,a,other})=>{
  q.targets=[other,'guardian'];a.nextTurns={[other]:2,guardian:3};
  s.units[other].remaining=30;
},[[6,2],[6,4],[6,5],[20,1],[20,20]]);
assert.equal(cast.units[other].hp,109);
assert.equal(cast.units.guardian.hp,115);
assert(Conditions.traits(cast,other).noReaction&&!Conditions.traits(cast,'guardian').noReaction);
const turn=follow(h.choose,next(cast,other),'choose',{choice:'move',beforeActions:true});
assert(turn.turn.actions===0&&!turn.turn.bonus&&turn.units[other].remaining===30);
const end=follow(h.endTurn,turn,'end-turn');
assert(!Conditions.traits(end,other).noReaction);
report(end);
