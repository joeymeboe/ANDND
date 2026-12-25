// referrals-r17. In-memory casts using the world owner's trusted rules.
// Stop at a ready feast or a creation request. No attendance or roster writes.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {setup,cold}=require('../spell-world/knowledge.cjs');
const {library,scene}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const focus=require('../../campaign/spell-focus.cjs');
const {longEffect}=require('../../campaign/spell-engine/long-effects.cjs');
const feast=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const form=require('../../campaign/spell-levels/6/create-homunculus.cjs');
const never=()=>assert.fail('unexpected draw');
const point={q:2,r:0};

function fixture(actor,rule,rank=6){
  const {s,other}=setup(actor),meal=rule===feast;
  s.context='field';
  Object.assign(s.units[actor],{place:'hall',temp:0,resist:['piercing'],conditions:[{kind:'poisoned'}]});
  const rows=meal?[{id:'gem-bowl',minCopper:100000}]:form.component.material.alternatives[0];
  const items=rows.map(({id,minCopper})=>({id:'stock-'+id,type:id,owner:actor,copper:minCopper,quantity:1}));
  const spells=[rule.id],base=meal?{cls:'cleric',mods:{wis:4}}:{cls:'wizard',mods:{int:4}};
  s.casters[actor]={...derive(library,{...base,actor,level:13,learned:spells,prepared:spells}),
    components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items}};
  const q={schema:1,actor,rank,id:rule.id,targets:[],revision:s.revision,mode:'slot',provider:'class',
    trigger:null,...(meal?{point:{...point}}:{})};
  const handlers=[meal?longEffect(rule):longEffect(rule,{reviewedForm:'mm-homunculus'})];
  return {s,q,other,meal,seconds:meal?600:3600,handlers,engine:create(library,scene,handlers)};
}
function quote({s,q,engine,seconds,meal}){
  const before=structuredClone(s),plan=engine.plan(s,q);
  const approval=engine.quote(s,q);
  assert.deepEqual(plan.approval,approval);
  assert.deepEqual(s,before);
  assert.equal(plan.start.seconds,seconds);
  assert.equal(plan.start.action,'action');
  assert.equal(plan.debit.when,'completion');
  assert.equal(plan.debit.pool,'slot-'+q.rank);
  assert.deepEqual([plan.debit.before,plan.debit.units,plan.debit.after],[1,1,0]);
  assert.deepEqual(plan.debit.items.map(i=>[i.id,i.quantity]),meal?[['stock-gem-bowl',1]]:
    [['stock-clay',1],['stock-ash',1],['stock-mandrake-root',1]]);
  return approval;
}
function refused(s,run){
  const before=structuredClone(s);
  let rolls=0;
  assert.throws(()=>run(()=>{rolls++;return 2}));
  assert.equal(rolls,0);
  assert.deepEqual(s,before);
}
function payment(f,out){
  const {s,q,meal}=f,expected=structuredClone(s.casters);
  const profile=expected[q.actor];
  profile.pools['slot-'+q.rank].remaining--;
  for(const row of profile.components.items)if(meal||row.type!=='jewelled-dagger')row.quantity--;
  assert.deepEqual(out.casters,expected);
  assert.deepEqual(profile.components.items.map(i=>[i.copper,i.quantity]),
    meal?[[100000,0]]:[[100000,1],[0,0],[0,0],[0,0]]);
}
for(const actor of ['hero','ally'])for(const rule of [feast,form]){
  const label=actor+' · '+rule.id;
  for(const rank of [6,7])test(label+' · rank '+rank+' pays once after cold resume',()=>{
    const f=fixture(actor,rule,rank),{s,q,handlers,meal,seconds}=f;
    const before=structuredClone(s),journal=segment(library,scene,s,handlers);
    let record=journal.begin();
    function run(command,draw=never){
      const old=structuredClone(record),saved=journal.append(record,command,draw);
      assert.deepEqual(record,old);
      record=cold(saved);
      assert.deepEqual(journal.restore(record),saved.state);
      refused(record,d=>journal.append(record,command,d));
      return record.state;
    }
    const pending=run({kind:'confirm',choice:q,quote:quote(f),replace:null});
    const nearly=run({kind:'elapsed',revision:pending.revision,seconds:seconds-1,interrupt:false});
    assert.equal(pending.pending.remaining,seconds);
    assert.equal(pending.turn.actions,0);
    assert.equal(nearly.pending.remaining,1);
    assert.equal(nearly.clock,s.clock+seconds-1);
    for(const state of [pending,nearly]){
      assert.deepEqual(state.units,s.units);
      assert.deepEqual(state.casters,s.casters);
      assert(!state.feasts&&!state.homunculi);
      assert(focus.current(state,actor).pending);
    }
    const tape=meal?[]:[{sides:4,value:2},{sides:4,value:3}];
    let calls=0;
    const out=run({kind:'elapsed',revision:nearly.revision,seconds:1,interrupt:false},(sides,i)=>{
      assert.equal(i,calls++);assert.equal(sides,4);
      return tape[i].value;
    });
    assert.equal(calls,tape.length);
    assert.deepEqual(record.events.map(e=>e.rolls),[[],[],tape]);
    assert.deepEqual(out.last.rolls,tape);
    assert.equal(out.clock,100+seconds);
    assert.equal(out.revision,nearly.revision+1);
    assert(!out.pending);
    assert.equal(focus.current(out,actor),null);
    payment(f,out);
    const instance='cast-'+out.revision;
    assert.equal(out.resolvedWorld[instance],rule.id);
    if(meal){
      assert.deepEqual(Object.keys(out.feasts),[instance]);
      const row=out.feasts[instance];
      assert.deepEqual([row.actor,row.place,row.position.q,row.position.r,row.ready],[actor,'hall',2,0,700]);
      assert.deepEqual(out.units,s.units);
      assert.equal(feast.traits(out,actor),null);
      assert.equal(feast.traits(out,f.other),null);
    }else{
      assert.deepEqual(out.last.creation,{actor,form:'mm-homunculus',instance});
      const units=structuredClone(s.units);
      units[actor].hp=10; // 15 - (2 + 3), even with resistance.
      assert.deepEqual(out.units,units);
      assert(!out.homunculi);
      const damaged=cold(record);
      damaged.events.at(-1).rolls.pop();
      assert.throws(()=>journal.restore(damaged));
    }
    assert.deepEqual(s,before);
  });

  test(label+' · wrong or replaced materials fail before start and at the last second',()=>{
    const f=fixture(actor,rule),{s,q,engine,other,seconds,meal}=f,approved=quote(f);
    assert.throws(()=>create(library,scene).quote(s,q));
    if(!meal)assert.throws(()=>create(library,scene,[longEffect(rule)]).quote(s,q));
    assert.throws(()=>engine.quote({...s,context:'board'},q));
    assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
    assert.throws(()=>engine.quote(s,{...q,point:meal?{q:8,r:0}:point}));
    const pending=engine.commit(s,q,approved,null,never);
    const nearly=engine.progress(pending,pending.revision,seconds-1,false,never);
    const changes=[items=>items[0].copper=99999,items=>delete items[0].copper,
      items=>items[0].owner=other,items=>items.pop(),items=>items[0].id='replacement',
      items=>items[0].copper=100001];
    for(const change of changes){
      const first=cold(s),last=cold(nearly);
      for(const state of [first,last])change(state.casters[actor].components.items);
      refused(first,draw=>engine.commit(first,q,approved,null,draw));
      refused(last,draw=>engine.progress(last,last.revision,1,false,draw));
    }
    for(const change of [state=>state.sceneStamp='yard',state=>state.units[actor].place='court',
      state=>state.units[actor].position.q=1,state=>state.casters[actor].pools['slot-6'].remaining=0]){
      const changed=cold(nearly);
      change(changed);
      refused(changed,draw=>engine.progress(changed,changed.revision,1,false,draw));
    }
    if(meal){
      const moved=cold(nearly);
      moved.units[other].position.q=3; // Removes the selected point from the measured scene.
      refused(moved,draw=>engine.progress(moved,moved.revision,1,false,draw));
    }
  });
  test(label+' · concentration replacement, then interruption or a failed save before payment',()=>{
    const f=fixture(actor,rule),{s,q,engine,seconds}=f;
    s.effects.push({caster:actor,target:actor,spell:'detect-magic',concentration:true,
      instance:1,start:0,until:600});
    const approved=quote(f);
    assert.equal(approved.replace,1);
    assert.equal(approved.ending,'detect-magic');
    refused(s,draw=>engine.commit(s,q,approved,null,draw));
    const pending=engine.commit(s,q,approved,1,never);
    assert.equal(pending.effects.length,0);
    const lost=focus.resolve(pending,{actor,reason:'damage',damage:5,instance:focus.current(pending,actor).instance,
      revision:pending.revision},sides=>{assert.equal(sides,20);return 1});
    assert(lost.lastFocus.ended);
    const stopped=engine.progress(pending,pending.revision,seconds-1,true,never);
    assert.equal(stopped.clock,s.clock+seconds-1);
    for(const state of [lost,stopped]){
      assert(!state.pending&&!state.feasts&&!state.homunculi);
      assert.equal(focus.current(state,actor),null);
      assert.deepEqual(state.casters,s.casters);
      assert.deepEqual(state.units,s.units);
      refused(state,draw=>engine.progress(state,state.revision,1,false,draw));
    }
  });
}
for(const actor of ['hero','ally'])test(actor+' · an existing live homunculus prevents a second request',()=>{
  const f=fixture(actor,form),{s,q,engine}=f;
  s.homunculi={[actor]:{unit:'existing'}};
  s.units.existing={position:{q:3,r:0},hp:2,maxHp:3};
  const pending=engine.commit(s,q,quote(f),null,never);
  const out=engine.progress(pending,pending.revision,3600,false,never);
  assert.equal(out.last.creation,null);
  assert.deepEqual(out.last.rolls,[]);
  assert.deepEqual(out.homunculi,s.homunculi);
  assert.deepEqual(out.units,s.units);
  payment(f,out);
});
