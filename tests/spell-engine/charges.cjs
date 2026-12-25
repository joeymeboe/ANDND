// No unreviewed effect or price may be inferred from a physical item.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {pilot,library,scene}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const wandRules=require('../../campaign/dm-spell-wands.cjs');
const holds=[require('../../campaign/spell-levels/2/hold-person.cjs'),
  require('../../campaign/spell-levels/5/hold-monster.cjs')];
const rights=require('../../campaign/dm-spell-rights.cjs');
const {digest:revision}=require('../../campaign/dm-spell-lists.cjs');
const access=require('../../campaign/spell-access.cjs');
const noRoll=()=>assert.fail('unexpected draw');
function example(actor,group='dmg-item-281'){
  const {state,choice,engine}=pilot(actor);
  const wand={holder:actor,instance:'test',held:true,group,remaining:3};
  state.spellItems=[wand];
  const id=group==='dmg-item-281'?'detect-magic':'magic-missile';
  const p=state.casters[actor]=rights.bind(library,state.casters[actor],{
    actor,edition:library.edition,revision,mods:{wis:3},items:[wand]});
  const q={...choice,id,provider:'item-test',mode:'use',rank:id==='detect-magic'?1:2,targets:[]};
  const grant=p.grants.find(g=>g.provider===q.provider&&g.rank===q.rank);
  return {state,q,engine,grant,p,wand};
}
for(const actor of ['hero','ally']){
  test(actor+' · only the reviewed held wand waives speech and a free hand',()=>{
    const {state,q,engine,p,wand}=example(actor);
    const other=actor==='hero'?'ally':'hero';
    Object.assign(p.components,{canSpeak:false,freeHands:0});
    const plan=engine.plan(state,q);
    assert.deepEqual(plan.parameters.component,{verbal:false,somatic:false});
    assert.deepEqual(plan.start,{action:'action',seconds:0,replace:null});
    const next=engine.commit(state,q,plan.approval,null,noRoll);
    assert.equal(next.turn.actions,0);
    assert.equal(next.casters[actor].pools[q.provider].remaining,2);
    assert.equal(next.effects[0].concentration,true);
    for(const change of [{holder:other},{held:false},{group:'dmg-item-282'},{remaining:2}]){
      state.spellItems=[{...wand,...change}];
      assert.throws(()=>engine.commit(state,q,plan.approval,null,noRoll),/held wand/);
    }
    for(const items of [[],[wand,wand]]){
      state.spellItems=items;
      assert.throws(()=>engine.quote(state,q),/held wand/);
    }
    state.spellItems=[wand];
    state.casters[actor]={...access.derive(library,{actor,cls:'wizard',mods:{int:3},level:1,
      learned:[q.id],prepared:[q.id],features:[{id:'gift',ability:'int',max:1,reset:'long',rank:1,spell:q.id}]}),
      components:p.components};
    for(const request of [{...q,mode:'slot',provider:'class'},{...q,provider:'feature-gift'}]){
      p.components.canSpeak=false;
      assert.throws(()=>engine.quote(state,request),/verbal/);
      p.components.canSpeak=true;
      assert.throws(()=>engine.quote(state,request),/free hand/);
    }
  });
  test(actor+' · grant price, stale approval, malformed costs and one payment',()=>{
    const {state,q,engine,grant,p}=example(actor);
    const one=engine.plan(state,q);
    assert.deepEqual(one.debit,{when:'confirmation',pool:'item-test',units:1,before:3,after:2,items:[]});
    grant.charges=2;
    const before=structuredClone(state);
    assert.throws(()=>engine.commit(state,q,one.approval,null,noRoll),/held wand/);
    assert.throws(()=>engine.plan(state,{...q,charges:1}));
    assert.throws(()=>engine.plan(state,q));
    assert.deepEqual(state,before);
    for(const charges of [undefined,null,0,-1,1.5,'2',4]){
      grant.charges=charges;
      assert.throws(()=>engine.quote(state,q));
    }
    grant.charges=2;
    grant.itemInstance='other';
    assert.throws(()=>engine.plan(state,q));
    delete grant.charges;
    delete grant.itemInstance;
    grant.pool=null;
    assert.throws(()=>engine.plan(state,q));
    assert.equal(p.pools['item-test'].remaining,3);
  });
  test(actor+' · an attuned item pays two or five charges at the fixed DC',()=>{
    for(const {id,level:rank} of holds){
      const {state:s,choice,other}=pilot(actor);
      const engine=create(library,scene,holds);
      const item={instance:'test',group:'dmg-item-276',holder:actor,held:true,attunedTo:actor,
        attunementVerified:true,spellcasterVerified:true,remaining:6};
      s.spellItems=[item];
      s.units.guardian.saves={wis:2};
      s.casters[actor].components.freeHands=0;
      const original=structuredClone(s.casters[actor]);
      s.casters[actor]=wandRules.project(s.casters[actor],item,id);
      const q={...choice,id,rank,targets:['guardian'],mode:'use',provider:'item-test'};
      const plan=engine.plan(s,q);
      assert.equal(plan.parameters.dc,17);
      assert.deepEqual(plan.parameters.component,{verbal:false,somatic:false});
      assert.equal(plan.debit.units,rank);
      assert.equal(plan.debit.after,6-rank);
      const prior=structuredClone(s);
      for(const change of [{attunedTo:other},{holder:other},{held:false},{remaining:7},
        {spellcasterVerified:false},{attunementVerified:false},{destroyed:true}]){
        const stale=structuredClone(s);
        Object.assign(stale.spellItems[0],change);
        assert.throws(()=>engine.commit(stale,q,plan.approval,null,noRoll));
      }
      const fake=structuredClone(s);
      fake.casters[actor].grants.find(g=>g.id===id).dc=18;
      assert.throws(()=>engine.plan(fake,q));
      const done=engine.commit(s,q,plan.approval,null,()=>14);
      assert.equal(done.turn.actions,0);
      assert.equal(done.last.events[0].save.total,16);
      assert.equal(done.effects[0].condition,'paralyzed');
      assert.equal(done.casters[actor].pools[q.provider].remaining,6-rank);
      const paid=wandRules.settle(s.spellItems,s.casters[actor],done.casters[actor],q,noRoll);
      assert.equal(paid.items[0].remaining,6-rank);
      assert(!paid.caster.pools[q.provider]);
      assert.deepEqual(paid.caster,original);
      assert.deepEqual(s,prior);
    }
  });
  test(actor+' · the real two-charge grant does not enable Magic Missile',()=>{
    const {state,q,engine,grant,p,wand}=example(actor,'dmg-item-282');
    const before=structuredClone(state);
    assert.equal(grant.charges,2);
    assert.deepEqual(access.spend(p,q).pools[q.provider].remaining,1);
    assert.throws(()=>engine.plan(state,q),/Invalid spell effect/);
    assert.equal(wand.remaining,3);
    assert.deepEqual(state,before);
  });
}
