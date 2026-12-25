// contingency-r12 · The host fixture supplies a learned Magical Secret.
// No ordinary Bard grant, phone command or player save is inferred here.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {setup,cold}=require('../spell-world/knowledge.cjs');
const {library,scene}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {contingency}=require('../../campaign/spell-engine/contingency.cjs');
const rule=require('../../campaign/spell-levels/6/contingency.cjs');
const never=()=>assert.fail('unexpected die');
function fixture(actor,rank=6){
  const {s,other}=setup(actor);
  s.context='field';
  Object.assign(s.units[actor],{hp:4,maxHp:30});
  const item={id:'ivory',type:'figurine',owner:actor,represents:actor,carried:true,quantity:1,copper:150000};
  s.casters[actor]={...derive(library,{actor,cls:'bard',level:14,mods:{cha:4},
    learned:[rule.id,'cure-wounds']}),components:{freeHands:1,canSpeak:true,armorProficient:true,
    focusTypes:[],items:[item]}};
  const linked={id:'cure-wounds',rank:2,provider:'class',mode:'slot'};
  const lookup=state=>({offer:{actor,stamp:state.sceneStamp,condition:'wounded',linked}});
  const handlers=[contingency(rule,lookup)],engine=create(library,scene,handlers);
  const q={schema:1,actor,rank,id:rule.id,targets:[actor],revision:s.revision,
    mode:'slot',provider:'class',decision:'offer',trigger:null};
  return {s,q,other,item,linked,handlers,engine};
}
function begin({s,q,engine}){
  const before=structuredClone(s),plan=engine.plan(s,q);
  assert.deepEqual(plan.approval,engine.quote(s,q));
  assert.deepEqual(plan.start,{action:'action',seconds:600,replace:null});
  assert.equal(plan.debit.when,'completion');
  assert.equal(plan.debit.pool,'slot-'+q.rank);
  assert.deepEqual([plan.debit.before,plan.debit.units,plan.debit.after],[1,1,0]);
  assert.deepEqual(plan.debit.linked,{pool:'slot-2',units:1,before:3,after:2});
  assert.deepEqual(plan.debit.items,[]);
  assert.deepEqual(s,before);
  return {kind:'confirm',choice:q,quote:plan.approval,replace:null};
}
function event(s,actor,condition='wounded'){
  return {actor,condition,stamp:s.sceneStamp,instance:s.contingencies[actor].instance,revision:s.revision};
}
function rejected(s,run){
  const before=structuredClone(s);
  let calls=0;
  assert.throws(()=>run(()=>{calls++;return 1}));
  assert.equal(calls,0);
  assert.deepEqual(s,before);
}
// Host test router. On replay the segment supplies all previously drawn dice.
function reader({s,handlers,engine}){
  return segment(library,scene,s,handlers,{execute(state,c,draw){
    if(c.kind==='confirm')return engine.commit(state,c.choice,c.quote,c.replace,draw);
    if(c.kind==='activate')return engine.activate(state,c.event,draw);
    assert.equal(c.kind,'elapsed');
    return engine.progress(state,c.revision,c.seconds,c.interrupt,draw);
  }});
}
for(const actor of ['hero','ally']){
  for(const rank of [6,7])test(actor+' · rank '+rank+' pays the pair at completion, heals once after restart',()=>{
    const f=fixture(actor,rank),{s,engine,other}=f,journal=reader(f),cmd=begin(f);
    const original=structuredClone(s);
    let record=journal.begin();
    function run(command,draw=never){
      const prior=structuredClone(record);
      const next=journal.append(record,command,draw);
      assert.deepEqual(record,prior);
      record=cold(next);
      assert.deepEqual(journal.restore(record),next.state);
      return record.state;
    }
    const pending=run(cmd);
    assert.equal(pending.pending.remaining,600);
    assert.equal(pending.clock,100);
    assert.equal(pending.turn.actions,0);
    const nearly=run({kind:'elapsed',revision:pending.revision,seconds:599,interrupt:false});
    assert.equal(nearly.pending.remaining,1);
    assert.equal(nearly.clock,699);
    for(const state of [pending,nearly]){
      assert.deepEqual(state.casters,s.casters);
      assert.deepEqual(state.units,s.units);
      assert(!state.contingencies?.[actor]);
    }
    const armed=run({kind:'elapsed',revision:nearly.revision,seconds:1,interrupt:false});
    const paid=structuredClone(s.casters);
    paid[actor].pools['slot-'+rank].remaining--;
    paid[actor].pools['slot-2'].remaining--;
    assert.deepEqual(armed.casters,paid);
    assert.deepEqual(armed.units,s.units);
    assert.equal(armed.clock,700);
    assert(!armed.pending);
    assert.deepEqual(armed.last.rolls,[]);
    const stored=armed.contingencies[actor];
    assert(stored.instance);
    assert.deepEqual(stored.heal,{count:2,sides:8,flat:4});
    assert.deepEqual([stored.item,stored.condition,stored.started,stored.until,stored.spell,stored.rank],
      ['ivory','wounded',700,864700,'cure-wounds',2]);
    const jump=engine.progress(pending,pending.revision,600,false,never);
    assert.deepEqual(jump.casters,armed.casters);
    assert.deepEqual({...jump.contingencies[actor],instance:stored.instance},stored);
    for(const patch of [{actor:other},{instance:'wrong'},{stamp:'yard'},{revision:nearly.revision}])
      rejected(armed,draw=>engine.activate(armed,{...event(armed,actor),...patch},draw));
    const paused=run({kind:'activate',event:event(armed,actor,'submerged')});
    assert.deepEqual(paused.contingencies,armed.contingencies);
    assert.deepEqual(paused.units,s.units);
    const trigger={kind:'activate',event:event(paused,actor)};
    const tape=[{sides:8,value:2},{sides:8,value:7}];
    let calls=0;
    const done=run(trigger,(sides,index)=>{
      assert.equal(sides,8);
      assert.equal(index,calls);
      return tape[calls++].value;
    });
    assert.equal(calls,2);
    assert.deepEqual(record.events.map(e=>e.rolls),[[],[],[],[],tape]);
    assert.deepEqual(done.lastContingency,{actor,instance:stored.instance,rolls:tape});
    assert(!done.contingencies[actor]);
    assert.equal(done.units[actor].hp,17); // 4 + 2 + 7 + CHA 4.
    assert.deepEqual(done.units[other],s.units[other]);
    assert.deepEqual(done.casters,paid);
    assert.equal(done.clock,700);
    rejected(done,draw=>engine.activate(done,{...trigger.event,revision:done.revision},draw));
    const damaged=cold(record);
    damaged.events.at(-1).rolls.pop();
    assert.throws(()=>journal.restore(damaged));
    assert.deepEqual(s,original);
  });
  test(actor+' · only a valid self cast, owned figurine and authorized linked spell can start',()=>{
    for(const change of [
      f=>delete f.item.copper,f=>f.item.copper=149999,f=>f.item.owner=f.other,
      f=>f.item.represents=f.other,f=>f.item.carried=false,f=>f.s.context='board',
      f=>f.q.targets=[f.other],f=>f.q.decision='unknown',f=>f.linked.id='shield',
      f=>f.linked.rank=6,f=>f.linked.provider='other',f=>f.s.casters[actor].pools['slot-2'].remaining=0,
      f=>f.engine=create(library,scene),
      f=>{f.item.held=true;f.s.casters[actor].components.freeHands=0}
    ]){
      const f=fixture(actor);
      change(f);
      assert.throws(()=>f.engine.quote(f.s,f.q));
    }
  });
  test(actor+' · interruption and stale payment refuse both debits',()=>{
    const {s,q,engine,linked}=fixture(actor),approval=engine.quote(s,q);
    const pending=engine.commit(s,q,approval,null,never);
    const cancelled=engine.progress(pending,pending.revision,599,true,never);
    assert.equal(cancelled.clock,699);
    assert(!cancelled.pending&&!cancelled.contingencies?.[actor]);
    assert.deepEqual(cancelled.casters,s.casters);
    rejected(cancelled,draw=>engine.progress(cancelled,cancelled.revision,1,false,draw));
    const nearly=engine.progress(pending,pending.revision,599,false,never);
    for(const change of [
      p=>p.grants=p.grants.filter(g=>g.id!=='cure-wounds'),
      p=>p.grants.find(g=>g.id==='cure-wounds'&&g.rank===2).attack++,
      p=>p.pools['slot-2'].remaining=0,p=>p.pools['slot-2'].remaining=2,
      p=>p.pools['slot-6'].remaining=0,p=>p.components.canSpeak=false,
      p=>p.components.items[0].id='other',p=>p.components.items[0].carried=false,
      p=>p.components.items[0].copper=149999,p=>p.components.items[0].copper=150001,
      p=>p.components.items[0].represents='guardian'
    ]){
      const stale=cold(nearly);
      change(stale.casters[actor]);
      rejected(stale,draw=>engine.progress(stale,stale.revision,1,false,draw));
    }
    linked.rank=1;
    rejected(s,draw=>engine.commit(s,q,approval,null,draw));
    rejected(nearly,draw=>engine.progress(nearly,nearly.revision,1,false,draw));
  });
  test(actor+' · expiry and figurine separation discard the stored spell without a roll or refund',()=>{
    const {s,q,engine}=fixture(actor);
    const pending=engine.commit(s,q,engine.quote(s,q),null,never);
    const armed=engine.progress(pending,pending.revision,600,false,never);
    for(const change of [x=>x.clock=864700,x=>x.casters[actor].components.items[0].carried=false]){
      const separated=cold(armed);
      change(separated);
      const out=engine.activate(separated,event(separated,actor),never);
      assert(!out.contingencies[actor]);
      assert.deepEqual(out.casters,separated.casters);
      assert.deepEqual(out.units,separated.units);
    }
  });
}
