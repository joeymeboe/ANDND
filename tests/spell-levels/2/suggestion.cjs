'use strict';
const {example,assert,p,follow}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/suggestion.cjs');
const {cast,actor,other,report}=example(h,'hero',2,({s,q,a,actor,other})=>{
  s.units[other].position=p(5);
  for(const k of [actor,other])s.units[k].languages=['common'];
  s.units[other].saves.wis=0;q.targets=[other];
  Object.assign(a,{hears:true,target:other,course:{id:'seat',reviewed:true,trigger:'bell',language:'common',
    sentences:['When the bell rings, please sit down.'],reasonable:true,harmful:false}});
},[[20,1]]);
assert(!h.active(cast,other)&&cast.effects[0].until===28800);
assert(!JSON.stringify(cast.effects).includes('please sit'));
const ready=follow(h.update,cast,'trigger',{actor:other,course:'seat',trigger:'bell'});
assert.equal(h.active(ready,other),'seat');
const end=follow(h.update,ready,'damage',{actor:other,course:'seat',source:actor,amount:2});
assert(!h.active(end,other)&&!end.effects.length);
report(end);
