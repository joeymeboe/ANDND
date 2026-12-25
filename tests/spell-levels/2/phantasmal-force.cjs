'use strict';
const {example,assert,p,next,follow}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/phantasmal-force.cjs');
const {cast,actor,other,report}=example(h,'ally',2,({s,q,a,other})=>{
  q.targets=[other];s.round=1;
  Object.assign(s.units[other],{type:'humanoid',skills:{investigation:3}});
  a.target=other;a.damage=true;
  a.illusion={reviewed:true,id:'embers',stationary:true,harmful:true,cells:[p(7),p(8)]};
},[[20,1],[6,3]]);
assert.equal(h.perceived(cast,other),'embers');
assert(!h.perceived(cast,actor)&&cast.units[other].hp===117);
const turn=next(cast,actor);turn.round++;
const harm=follow(h.harm,turn,'harm',{round:2,illusion:'embers',plausible:true},()=>4);
assert.equal(harm.units[other].hp,113);
const end=follow(h.investigate,next(harm,other),'investigate',{illusion:'embers'},()=>18);
assert(!h.perceived(end,other)&&end.turn.actions===0&&end.lastAgent.events[0].test.passes);
report(end);
