'use strict';
// Disposable timing adapter only. No Plant Growth rules or world mutation.
const assert=require('node:assert/strict');
const test=require('node:test');
const {library,pilot,scene}=require('./pilot.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {completed}=require('../../campaign/spell-engine/completion.cjs');
const {bind}=require('../../campaign/spell-world/targets.cjs');
const {current}=require('../../campaign/spell-focus.cjs');
const id='plant-growth',hours=8*3600;
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected die');
const frame=s=>({...scene(s),id:'garden',revision:s.revision});
const target={kind:'point',range:150,sight:false};
const rule={
  id,level:3,kind:'local-effect',
  spec(row){
    assert.deepEqual(row.casting,[[1,'action'],[8,'hour']]);
    assert.deepEqual(row.components,['V','S']);
    return {local:true,focus:false,seconds:0,target,component:{verbal:true,somatic:true}};
  },
  bind(s,q,view){
    const offer=s.timingOffers[q.decision];
    assert(offer&&offer.actor===q.actor&&offer.stamp===s.sceneStamp);
    const binding=bind(view,q.actor,target,q.targets,q.point);
    // Deliberately leave index validation to the reader under test.
    if(Object.hasOwn(offer,'index'))binding.castingIndex=offer.index;
    binding.result.reference=offer.reference;
    return binding;
  },
  finish(before,after,view,result){
    const cast=completed(before,after);
    assert.equal(cast?.id,id);
    return {...after,last:{...after.last,local:{id,instance:cast.instance,reference:result.reference}}};
  }
};
function refused(state,run){
  const snapshot=cold(state);
  let draws=0;
  assert.throws(()=>run(()=>{draws++;return 1}));
  assert.equal(draws,0);
  assert.deepEqual(state,snapshot);
}
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,id);
  assert.equal(record.cls,'druid');
  assert.equal(record.acquired,5);
  const engine=create(library,frame,[rule]);
  function fixture(decision='b',context='field'){
    const {state:s,choice,other}=pilot(actor);
    s.context=context;
    s.sceneStamp='garden.1';
    s.casters[actor]={...cold(caster),components:s.casters[actor].components};
    const offer=(index,reference)=>({actor,index,reference,stamp:s.sceneStamp});
    s.timingOffers={a:offer(0,'quick'),b:offer(1,'slow'),c:offer(1,'another')};
    const q={...choice,id,decision,rank:3,targets:[],point:{...s.units[other].position}};
    const paid=cold(s.casters);
    paid[actor].pools['slot-3'].remaining--;
    return {s,q,paid};
  }
  test(actor+' · only the approved action choice pays immediately',()=>{
    for(const context of ['board','room','field']){
      const {s,q,paid}=fixture('a',context),plan=engine.plan(s,q);
      assert.deepEqual(plan.start,{action:'action',seconds:0,replace:null});
      assert.equal(plan.approval.kind,'action');
      assert.equal(plan.debit.when,'confirmation');
      assert(!Object.hasOwn(plan.approval,'castingIndex'));
      const out=engine.commit(s,q,plan.approval,null,no);
      assert.equal(out.turn.actions,0);
      assert.equal(out.clock,s.clock);
      assert.deepEqual(out.casters,paid);
      assert(!out.pending);
      assert.equal(out.last.local.reference,'quick');
    }
  });
  test(actor+' · private eight-hour choice pays once on completion, including cold replay',()=>{
    const {s,q,paid}=fixture(),plan=engine.plan(s,q);
    assert.deepEqual(plan.start,{action:'action',seconds:hours,replace:null});
    assert.equal(plan.approval.kind,'hour');
    assert.equal(plan.debit.when,'completion');
    const journal=segment(library,frame,s,[rule]);
    let log=journal.begin();
    function step(command){
      const saved=journal.append(log,command,no);
      assert.deepEqual(saved.events.at(-1).rolls,[]);
      log=cold(saved);
      assert.deepEqual(journal.restore(log),saved.state);
      return cold(log.state);
    }
    const start=step({kind:'confirm',choice:q,quote:plan.approval,replace:null});
    assert.equal(start.turn.actions,0);
    assert.equal(start.pending.remaining,hours);
    const almost=step({kind:'elapsed',revision:start.revision,seconds:hours-1,interrupt:false});
    assert.equal(almost.pending.remaining,1);
    for(const state of [start,almost]){
      assert.deepEqual(state.casters,s.casters);
      assert(current(state,actor).pending);
      assert(!state.last);
    }
    const cancel=engine.progress(almost,almost.revision,0,true,no);
    assert(!cancel.pending&&!cancel.last);
    assert.deepEqual(cancel.casters,s.casters);
    assert.equal(current(cancel,actor),null);
    const done=step({kind:'elapsed',revision:almost.revision,seconds:1,interrupt:false});
    assert.equal(done.clock,s.clock+hours);
    assert(!done.pending);
    assert.equal(current(done,actor),null);
    assert.equal(done.last.local.reference,'slow');
    assert.deepEqual(done.casters,paid);
    refused(done,draw=>engine.progress(done,done.revision,1,false,draw));
  });
  test(actor+' · invalid indices, client overrides and stale choices cannot spend an action or slot',()=>{
    const {s,q}=fixture(),quote=engine.quote(s,q);
    function deny(state,choice=q){
      refused(state,draw=>engine.commit(state,choice,quote,null,draw));
      assert.equal(state.turn.actions,1);
      assert.deepEqual(state.casters,s.casters);
    }
    const {decision,...absent}=q;
    for(const choice of [absent,{...q,decision:'unknown'},{...q,castingIndex:0},{...q,castingIndex:1}]){
      assert.throws(()=>engine.quote(s,choice));
      deny(s,choice);
    }
    for(const decision of ['a','c'])deny(s,{...q,decision});
    for(const context of ['room','board']){
      const fieldOnly={...s,context};
      assert.throws(()=>engine.quote(fieldOnly,q));
      deny(fieldOnly);
    }
    for(const index of [null,false,2,-1,'1',0.5,undefined]){
      const bad=cold(s);
      if(index===undefined)delete bad.timingOffers.b.index;
      else bad.timingOffers.b.index=index;
      assert.throws(()=>engine.quote(bad,q));
      deny(bad);
    }
    for(const change of [x=>x.timingOffers.b.index=0,x=>x.timingOffers.b.reference='changed',x=>x.sceneStamp='old']){
      const stale=cold(s);change(stale);deny(stale);
    }
  });
  test(actor+' · the last second cannot switch a pending decision or its approved timing',()=>{
    const {s,q}=fixture(),start=engine.commit(s,q,engine.quote(s,q),null,no);
    const almost=engine.progress(start,start.revision,hours-1,false,no);
    for(const change of [x=>x.timingOffers.b.index=0,x=>x.timingOffers.b.reference='changed',
      x=>x.pending.choice.decision='c',
      x=>delete x.timingOffers.b,x=>x.sceneStamp='old',x=>x.context='board']){
      const stale=cold(almost);change(stale);
      refused(stale,draw=>engine.progress(stale,stale.revision,1,false,draw));
      assert.deepEqual(stale.casters,s.casters);
    }
  });
}
