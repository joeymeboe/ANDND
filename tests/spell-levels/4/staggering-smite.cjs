'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/4/staggering-smite.cjs');
const {run,no,cold,timing}=require('../../../evidence/production/spells/6.6/phone-b4/fixtures.cjs');
run(h,{verify({after,suppressed,expired,other,event}){
  for(const patch of [{hit:false},{weaponAttack:false},{melee:false},{stamp:'stale'},{instance:9},{verified:false}])
    assert.throws(()=>h.strike(after,{...event,...patch},no));
  for(const off of [suppressed,expired])assert(!h.eligible(off,event));
  const draw=sides=>sides===20?1:3;
  const lost=h.strike(after,event,draw);
  assert.deepEqual(lost,h.strike(cold(after),cold(event),draw));
  assert.deepEqual(lost.lastSmite.rolls.map(r=>r.sides),[6,6,6,6,20]);
  assert.equal(lost.units[other].hp,48);
  assert.deepEqual(h.penalties(lost,other),{attack:1,check:1,noReaction:true});
  assert.throws(()=>h.strike(lost,{...event,revision:lost.revision},no));
  const resisted=h.strike(after,event,d=>d===20?20:3);
  assert.equal(resisted.units[other].hp,48);
  assert(!h.penalties(resisted,other).noReaction&&!h.eligible(resisted,event));
  const critical=h.strike(after,{...event,critical:true},draw);
  assert.equal(critical.units[other].hp,36);
  lost.turn=timing.next(lost.turn,other);
  h.endTurn(lost,other,lost.turnNo);
  assert(h.penalties(lost,other).noReaction);
  h.endTurn(lost,other,++lost.turnNo);
  assert(!h.penalties(lost,other).noReaction);
  assert.deepEqual(lost.casters,after.casters);
  return {damage:16,critical:28,until:'next target turn end'};
}});
