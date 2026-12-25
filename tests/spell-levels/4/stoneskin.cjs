'use strict';
const assert=require('node:assert/strict');
const {cold,run,no}=require('../../../evidence/production/spells/6.5/phone-a2/fixtures.cjs');
run('stoneskin',{
  prepare({actor,state}){
    state.casters[actor].components.items=[
      {id:'pouch',type:'components',owner:actor,quantity:1},
      {id:'dust',owner:actor,type:'diamond-dust',copper:10000,quantity:2}];
  },
  verify({actor,state,other,after,suppressed,expired,approval,deny,temp,engine,q}){
    const {damage}=temp('campaign/spell-engine/attacks.cjs');
    assert.equal(approval.material,'dust');
    assert.equal(after.casters[actor].components.items[1].quantity,1);
    const cheap=cold(state);cheap.casters[actor].components.items[1].copper=9999;
    assert.throws(()=>engine.quote(cheap,q));
    deny(s=>s.casters[actor].components.items[1].quantity--);
    const hit=(s,magical,type,traits={})=>{
      const copy=cold(s),event={id:other};
      Object.assign(copy.units[other],traits);
      damage(copy,event,{type,sum:9},{magical},no);
      return event.delta.damage;
    };
    for(const type of ['bludgeoning','piercing','slashing']){
      assert.equal(hit(after,false,type),4);
      assert.equal(hit(after,false,type,{resist:[type]}),4);
      assert.equal(hit(after,false,type,{vulnerable:[type]}),8);
      assert.equal(hit(after,false,type,{immune:[type]}),0);
      for(const flag of [true,undefined])assert.equal(hit(after,flag,type),9);
      for(const s of [suppressed,expired])assert.equal(hit(s,false,type),9);
    }
    assert.equal(hit(after,false,'fire'),9);
    return {dust:1,nonmagical:4,magical:9};
  }
});
