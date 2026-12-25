'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build}=require('../dm-spell-spirits.cjs');
const {commit,cold}=require('../dm-spell-ceremony.cjs');
const Dragon=require('../../campaign/spell-levels/5/summon-draconic-spirit.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');

test('Only the summoner shares one resistance with the active draconic spirit',()=>{
  const f=build(Dragon,'gem'),s=commit(f);
  const {group,instance}=s.last.local,g=s.summons[group],actor=g.caster;
  assert.equal(f.s.casters[actor].pools['slot-5'].remaining-s.casters[actor].pools['slot-5'].remaining,1);
  const link=t=>t.effects.find(e=>e.spell===Dragon.id&&e.instance===instance);
  function hit(t,id=actor,type='force'){
    const event={id};
    A.damage(t,event,{type,sum:11},{},()=>20);
    return event.delta.damage;
  }
  assert.deepEqual(C.resistances(s,actor),['force']);
  assert.equal(hit(cold(s)),5);
  assert.equal(hit(cold(s),f.other),11);
  assert.equal(hit(cold(s),actor,'thunder'),11);
  const overlap=cold(s);
  overlap.units[actor].resist=['force'];
  assert.equal(hit(overlap),5);
  for(const end of [
    t=>link(t).suppressed=true,t=>t.clock=g.until,t=>t.units[g.members[0]].hp=0,
    t=>t.units[g.members[0]].dead=true,t=>t.effects=[],t=>t.summons[group].instance++
  ]){
    const t=cold(s);
    end(t);
    assert.equal(hit(t),11);
  }
});
