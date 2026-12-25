'use strict';
const assert=require('node:assert/strict');
const {example}=require('../dm-spell-pilot.cjs');
const {library}=require('./pilot.cjs');
const {load}=require('../spell-world/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const berry=require('../../campaign/spell-levels/1/goodberry.cjs');
const handlers=[berry],noDice=()=>assert.fail('unexpected draw');
for(const actor of ['hero','ally']){
  for(const allowed of [true,false]){
    const {state,scene,other}=load(actor,'field');
    const {profile,requests}=example(actor,allowed);
    const caster={...profile,components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:['sprig'],
      items:[{owner:actor,id:'leaves',type:'mistletoe',quantity:1}]}};
    state.casters[actor]=caster;
    const engine=create(library,scene,handlers);
    const q=requests.find(u=>u.id==='goodberry');
    const before=structuredClone(state);
    if(allowed){
      const offer=engine.quote(state,q);
      assert.equal(offer.pool,'slot-1');
      assert.equal(offer.material,null);
      assert.throws(()=>engine.quote(state,{...q,targets:[other]}));
      const noMaterial=structuredClone(state);
      noMaterial.casters[actor].components.items=[];
      assert.throws(()=>engine.commit(noMaterial,q,offer,null,noDice),/material/);
      const command={kind:'confirm',quote:offer,choice:q,replace:null};
      const writer=segment(library,scene,state,handlers);
      const record=writer.append(writer.begin(),command,noDice);
      const next=writer.restore(JSON.parse(JSON.stringify(record)));
      assert.deepEqual(next.berries,[{owner:actor,count:10,heal:1,until:86400}]);
      assert.equal(next.turn.actions,0);
      assert.equal(next.casters[actor].pools['slot-1'].remaining,1);
      assert.deepEqual(next.casters[actor].components,caster.components);
      assert.throws(()=>writer.append(record,command,noDice));
    }else assert.throws(()=>engine.quote(state,q),/grant/);
    assert.deepEqual(state,before);
  }
}
console.log('PASS both field seats, Goodberry grants, no material, wrong target, ten berries, single slot and replay');
