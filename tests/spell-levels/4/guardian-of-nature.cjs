'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/4/guardian-of-nature.cjs');
const {run,cold,p,no}=require('../../../evidence/production/spells/6.6/phone-b4/fixtures.cjs');
run(h,{choices:['primal-beast','great-tree'],
  verify({after,actor,other,event,suppressed,expired,released,state,q,engine}){
    const beast=q.decision==='primal-beast';
    assert.equal(h.traits(after,actor,'str').attackAdvantage,Number(beast));
    for(const stat of ['dex','wis'])assert.equal(h.traits(after,actor,stat).attackAdvantage,Number(!beast));
    assert.deepEqual(h.traits(after,actor,'cha'),{walkBonus:beast?10:0,darkvision:beast?120:0,
      conSaveAdvantage:Number(!beast),attackAdvantage:0});
    const ground={ground:true,enemy:true};
    assert.equal(h.difficult(after,actor,p(3),ground),!beast);
    assert(!h.difficult(after,actor,p(4),ground));
    for(const key of ['ground','enemy'])assert(!h.difficult(after,actor,p(1),{...ground,[key]:false}));
    const air=cold(after);air.units[actor].grounded=false;assert(!h.difficult(air,actor,p(1),ground));
    assert.equal(h.traits(after,other,'str').attackAdvantage,0);
    for(const s of [expired,released,suppressed]){
      assert(!h.difficult(s,actor,p(1),ground));assert(!h.traits(s,actor,'str').attackAdvantage);
      assert(!h.extra(s,event,no));
    }
    if(beast){
      const draw=d=>{assert.equal(d,6);return 5};
      assert.equal(h.extra(after,event,draw).sum,5);
      assert.equal(h.extra(after,{...event,critical:true},draw).sum,10);
      for(const key of ['hit','melee','weaponAttack'])assert(!h.extra(after,{...event,[key]:false},no));
      return {walkBonus:10,darkvision:120,force:5,critical:10};
    }
    assert(!h.extra(after,event,no));assert.equal(after.units[actor].temp,10);
    for(const s of [released,expired]){
      s.units[actor].temp=4;h.reconcile(s);assert.equal(s.units[actor].temp,0);
    }
    const otherSource=cold(expired);
    Object.assign(otherSource.units[actor],{temp:6,tempSource:{spell:'another'}});
    h.reconcile(otherSource);assert.equal(otherSource.units[actor].temp,6);
    const prior=cold(state);prior.units[actor].temp=12;
    assert.throws(()=>engine.quote(prior,q));
    for(const choice of ['keep','take']){
      prior.guardianTempChoice={[actor]:choice};
      const cast=engine.commit(prior,q,engine.quote(prior,q),null,no);
      assert.equal(cast.units[actor].temp,choice==='keep'?12:10);
    }
    return {temp:10,treeRadius:15,conAdvantage:true};
  }
});
