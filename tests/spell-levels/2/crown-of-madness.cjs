'use strict';
const {example,assert,p,next,follow,Conditions}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/crown-of-madness.cjs');
const {cast,actor,other,report}=example(h,'ally',2,({s,q,a,other})=>{
  q.targets=[other];a.target=other;a.nextCasterTurn=3;
  s.units.guardian.position=p(8);
  Object.assign(s.units[other],{type:'humanoid',melee:{reviewed:true,weaponAttack:true,ability:'str',
    reach:5,attack:6,count:1,sides:6,flat:2,type:'bludgeoning',magical:false}});
  s.units[other].saves.wis=0;
},[[20,1]]);
assert(Conditions.list(cast,other).some(c=>c.kind==='charmed'&&c.caster===actor));
const attack=follow(h.command,next(cast,other),'command',
  {choiceBy:actor,beforeMovement:true,target:'guardian'},n=>n===20?15:4);
assert(attack.turn.actions===0&&attack.units.guardian.hp===114);
const end=follow(h.endTurn,attack,'end-turn',{attempt:true},()=>1);
const maintained=follow(h.maintain,next(end,actor),'maintain',{maintain:true,nextCasterTurn:5});
assert.equal(maintained.turn.actions,0);
const free=follow(h.command,next(maintained,other),'command',{choiceBy:actor,beforeMovement:true,target:null});
assert.equal(free.turn.actions,1);
const saved=follow(h.endTurn,free,'end-turn',{attempt:true},()=>20);
assert(!saved.effects.length&&saved.lastAgent.events[0].save.passes);
report(saved);
