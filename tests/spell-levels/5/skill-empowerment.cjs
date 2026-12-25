'use strict';
const assert=require('node:assert/strict');
const {cold,run}=require('../../../evidence/production/spells/6.5/phone-a2/fixtures.cjs');
run('skill-empowerment',{
  decision:'Arcana',
  prepare({state,other}){
    state.units[other].profile={proficiency:3,trained:['Animal Handling','Arcana','History','Perception'],
      expertise:['History'],doubledSkills:['Perception'],skills:{Arcana:5,'Animal Handling':3,History:8,Perception:6}};
  },
  verify({state,q,other,engine,h,after,expired,suppressed,temp,deny}){
    const {abilityCheck}=temp('campaign/spell-support.cjs');
    const check=s=>abilityCheck(s,other,{mod:s.units[other].profile.skills.Arcana+h.bonus(s,other,'Arcana'),
      dc:18},d=>{assert.equal(d,20);return 10});
    assert.deepEqual(h.choices(state,other),['Animal Handling','Arcana']);
    assert.deepEqual(h.choices(after,other),['Animal Handling']);
    for(const decision of ['Perception','History','Deception','Thieves’ Tools','__proto__',0,null])
      assert.throws(()=>engine.quote(state,{...q,decision}));
    const missing=cold(q);delete missing.decision;
    assert.throws(()=>engine.quote(state,missing));
    deny(s=>s.units[other].profile.trained.splice(1,1));
    deny(s=>s.units[other].profile.expertise.push('Arcana'));
    deny(s=>s.units[other].profile.doubledSkills.push('Arcana'));
    const duplicate=cold(state);
    duplicate.effects.push({...after.effects[0],caster:other,instance:1});
    assert.throws(()=>engine.quote(duplicate,q));
    const modified=cold(after);modified.units[other].profile.proficiency=4;
    assert.equal(h.bonus(modified,other,'Arcana'),4);
    modified.units[other].profile.expertise.push('Arcana');
    assert.equal(h.bonus(modified,other,'Arcana'),0);
    assert.equal(h.bonus(after,other,'Animal Handling'),0);
    assert.equal(h.bonus(after,q.actor,'Arcana'),0);
    assert.equal(check(after).total,18);assert(check(after).passes);
    for(const s of [state,suppressed,expired])assert.equal(check(s).total,15);
    return {skill:q.decision,before:15,during:18,after:15};
  }
});
