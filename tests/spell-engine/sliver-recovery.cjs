'use strict';
// One staged interaction. Reuse the existing paid casts and recovery proof.
const assert=require('node:assert/strict');
const {pilot}=require('./pilot.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const Support=require('../../campaign/spell-support.cjs');
const Raise=require('../../campaign/spell-levels/5/raise-dead.cjs');
const {state:s}=pilot();
s.sceneStamp='room';s.turnNo=1;s.units.ally.saves={wis:2};
s.revivalPenalty={ally:{amount:4,instance:1,at:0,lastRest:0}};
const common={target:'ally',start:0,until:60,concentration:true};
s.effects.push(
  {...common,spell:'dominate-person',caster:'hero',rank:5,instance:2,dc:17,
    condition:'charmed',conditionId:'control'},
  {...common,spell:'detect-magic',caster:'ally',rank:1,instance:3},
  {...common,spell:'mind-sliver',caster:'hero',rank:0,instance:4,through:4,until:null,concentration:false});
const draws=[],event={id:'ally'};
A.damage(s,event,{type:'psychic',sum:1},{},sides=>{
  draws.push(sides);return [15,3,19][draws.length-1];
});
assert.deepEqual(draws,[20,4,20]);
assert.equal(event.focus.total,10);
assert.equal(event.domination.save.total,17);
assert.deepEqual(s.effects.map(r=>r.spell),['detect-magic']);
assert.equal(A.attackOnly(s,{actor:'ally',id:'fire-bolt'},{attack:2},
  {ids:['guardian'],cover:[0]},()=>15).attack.total,13);
s.clock=28800;
const rested=Raise.recover(s,{revision:s.revision,stamp:s.sceneStamp,actor:'ally',target:'ally',
  authorized:true,completed:true,kind:'long-rest',instance:1,serial:1});
assert.equal(Support.abilityCheck(rested,'ally',{dc:14,mod:2,ability:'str'},()=>15).total,14);
console.log('Focus 10, domination 17, one d4. Revival penalty 4, then 3 after rest.');
