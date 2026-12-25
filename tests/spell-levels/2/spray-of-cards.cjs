'use strict';
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {hash,cold}=require('../../spell-world/knowledge.cjs');
const {turn,p}=require('../3/magic-circle.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const cards=require('../../../campaign/spell-levels/2/spray-of-cards.cjs');
const {s,q,other,engine,journal}=setup(cards,'ally',2);
s.units[other].position=p(1,0);
s.units.watcher.position=p(3,0);
const reader=journal(),quote=engine.quote(s,q);
const saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},
  (n,i)=>n===10?5:i===2?4:18);
const out=reader.restore(cold(saved));
assert.deepEqual(out,saved.state);
assert.equal(out.casters.ally.pools['slot-2'].remaining,s.casters.ally.pools['slot-2'].remaining-1);
assert.deepEqual(out.last.rolls.map(x=>x.sides),[10,10,20,20]);
assert.equal(out.units[other].hp,90);
assert.equal(out.units.watcher.hp,95);
assert(traits(out,other).blinded&&!traits(out,'watcher').blinded);
const fresh=turn(out,other);
assert(traits(fresh,other).blinded);
const end=cards.endTurn(fresh,{actor:other,kind:'end-turn',revision:fresh.revision,turn:fresh.turnNo,
  stamp:fresh.sceneStamp,reviewed:true});
assert(!traits(end,other).blinded);
assert.deepEqual(end.casters,out.casters);
console.log(JSON.stringify({id:q.id,actor:q.actor,rank:q.rank,journal:hash(saved),end:hash(end)}));
