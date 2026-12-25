'use strict';
const {example,assert,follow}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/enthrall.cjs');
const {cast,actor,other,report}=example(h,'ally',2,({s,a,q,other})=>{
  q.targets=[other,'guardian'];
  s.units[other].saves.wis=0;s.units.guardian.conditionImmunities=['charmed'];
  a.listeners={[other]:{hears:true,fighting:true},guardian:{hears:true,fighting:false}};
},[[20,1],[20,4]]);
assert(cast.last.events[1].save.automatic&&!cast.effects[0].concentration&&cast.effects[0].until===60);
assert(h.perception(cast,other,'guardian')&&!h.perception(cast,other,actor));
const end=follow(h.loss,cast,'loss',{actor:other,hears:false});
assert(!h.perception(end,other,'guardian'));
report(end);
