// Earned-r22 gives expected ranks only. Independent 2.5 profiles supply
// the actual funding, including control profiles without these preparations.
'use strict';
const assert=require('node:assert/strict');
const {caster}=require('../dm-spell-mage.cjs');
const {cleric}=require('../dm-spell-actors.cjs');
const {setup}=require('../spell-world/cast.cjs');
const {library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {longEffect}=require('../../campaign/spell-engine/long-effects.cjs');
const {funding}=require('../../campaign/spell-access.cjs');
const creation=require('../../campaign/spell-levels/6/create-homunculus.cjs');
const feast=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const earned=require('../../evidence/production/spells/6.4/world-r22/earned.json');
const no=()=>assert.fail('unexpected draw');
const rows=[];
for(const actor of ['hero','ally'])for(const rule of [creation,feast]){
  const meal=rule===feast,id=rule.id,cls=meal?'cleric':'wizard';
  const profile=spell=>meal?cleric(actor,13,spell):caster(actor,spell);
  const yes=profile(id),absent=profile(meal?'bless':'fireball');
  const ranks=earned.find(r=>r.actor===actor).lists.find(l=>l.cls===cls).ranks[id];
  assert.deepEqual(ranks,[6,7]);
  assert.deepEqual(funding(yes,id).map(g=>g.rank),ranks);
  assert.deepEqual(funding(absent,id),[]);
  for(const rank of ranks){
    const {state:s,choice,scene,geometry}=setup('field',actor);
    geometry.permitted[actor]=[id];
    s.units[actor].place='hall.2';
    const items=(meal?[rule.component.material]:rule.component.material.alternatives[0])
      .map(({id:type,minCopper:copper},i)=>({id:'stock-'+i,owner:actor,quantity:1,type,copper}));
    const components={freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items};
    s.casters[actor]={...structuredClone(yes),components};
    const engine=create(library,scene,[longEffect(rule,meal?{}:{reviewedForm:'mm-homunculus'})]);
    const q={...choice,id,rank,targets:[],...(meal?{point:{q:4,r:5,z:0}}:{})};
    const quote=engine.quote(s,q);
    assert.equal(quote.seconds,meal?600:3600);
    const pending=engine.commit(s,q,quote,null,no);
    const near=engine.progress(pending,pending.revision,quote.seconds-1,false,no);
    assert.deepEqual(near.casters,s.casters);
    for(const [stage,attempt] of [[s,x=>engine.commit(x,q,quote,null,no)],
      [near,x=>engine.progress(x,x.revision,1,false,no)]]){
      const changed=structuredClone(stage);
      changed.casters[actor]={...structuredClone(absent),components:changed.casters[actor].components};
      const prior=structuredClone(changed);
      assert.throws(()=>attempt(changed),/grant/);
      assert.deepEqual(changed,prior);
    }
    const out=engine.progress(near,near.revision,1,false,meal?no:n=>{assert.equal(n,4);return 2});
    const expected=structuredClone(s.casters);
    expected[actor].pools['slot-'+rank].remaining--;
    for(const item of expected[actor].components.items)if(meal||item.copper===0)item.quantity--;
    assert.deepEqual(out.casters,expected);
    assert.equal(out.last.rolls.length,meal?0:2);
    if(meal)assert.equal(Object.values(out.feasts)[0].ready,600);
    else assert.equal(out.last.creation.actor,actor);
    rows.push({actor,id,cls,rank,seconds:out.clock,remaining:out.casters[actor].pools['slot-'+rank].remaining,
      stock:out.casters[actor].components.items.map(i=>i.quantity),draws:out.last.rolls.length,
      denied:['before approval','before completion']});
  }
}
console.log(JSON.stringify(rows,null,2));
