'use strict';
const {assert,point}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const h=require('../../../campaign/spell-levels/2/beast-sense.cjs');
const Timing=require('../../../game/spell-timing.js');
const {localSenses}=require('../../../campaign/spell-rulings/knowledge.cjs');
const f=fixture(h,'hero',2,'board'),{s,q,a,actor,engine}=f;
q.targets=['guardian'];
Object.assign(s.units.guardian,{type:'beast',position:point(1),willing:true,canHear:false});
Object.assign(a,{target:'guardian',touch:true});
const blade={target:actor,caster:actor,rank:2,instance:1,spell:'shadow-blade',reservesHand:true,
  concentration:true,start:s.clock,until:s.clock+60};
s.effects.push(blade);assert.throws(()=>engine.quote(s,q),/free hand/);s.effects.pop();
const out=paid(f),e={actor,reviewed:true,origin:a.target,instance:out.revision,stamp:s.sceneStamp,place:a.place};
function swap(n,option){
  n.turn=Timing.next(n.turn,actor);n.turnSerial++;n.revision++;
  const next=h.change(n,{...e,revision:n.revision,turn:n.turnSerial,option});
  assert.equal(next.turn.actions,0);
  return next;
}
const on=swap(out,'sense');
assert(localSenses(on,actor).remote);
const sight={...e,revision:on.revision,pathReviewed:true,permitted:true,live:true,sensed:true,kind:'sight',words:'Blue.'};
assert.deepEqual(h.observe(on,{...e,revision:on.revision,facts:[sight,{...sight,kind:'sound',words:'Bell.'},
  {...sight,actor:'ally',words:'Wrong audience.'}]}),{personal:false,additional:['Blue.']});
assert(!localSenses(swap(on,'return'),actor).remote);
console.log('Beast Sense · blade hand withheld, paid swaps, isolated beast hearing and body restored.');
