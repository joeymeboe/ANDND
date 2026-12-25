'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('../2/dragons-breath.cjs');
const h=require('../../../campaign/spell-levels/7/draconic-transformation.cjs');
test('Draconic Transformation · one statuette, immediate cone and later bonus action',()=>{
  const actor='ally',{s,q,engine,other,item,run}=fixture(h,actor,7);
  item.copper=49999;assert.throws(()=>engine.quote(s,q));item.copper=50000;
  item.owner=other;assert.throws(()=>engine.quote(s,q));item.owner=actor;
  const saves=[20,1,1,20],{paid,result,expired}=run(d=>d===8?4:saves.shift());
  assert.deepEqual(saves,[]);
  assert.equal(h.flight(paid,actor),60);assert.equal(h.blindsight(paid,actor),30);
  assert.equal(h.flight(paid,other),0);
  assert.deepEqual(paid.last.rolls.map(r=>r.sides),[8,8,8,8,8,8,20,20]);
  assert.deepEqual(paid.last.events.map(e=>[e.id,e.part.type,e.delta.damage]),
    [[other,'force',12],['guardian','force',24]]);
  assert.deepEqual(result.lastBreath.events.map(e=>e.delta.damage),[24,12]);
  assert.equal(result.turn.actions,1);assert(!result.turn.bonus);
  assert.equal(result.units.guardian.hp,64);
  assert.equal(h.flight(expired,actor),0);assert.equal(h.blindsight(expired,actor),0);
});
