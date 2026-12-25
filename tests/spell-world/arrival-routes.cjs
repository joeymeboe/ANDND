'use strict';
// Disposable room with the actual session review, payment, movement and
// encounter mirror. The repeat is a private host boundary, never a new cast.
const assert=require('node:assert/strict');
const {fixture}=require('./arrivals.cjs');
const {reader,project}=require('../../campaign/spell-world/continuity.cjs');
const {repeat}=require('../../campaign/spell-world/arrivals.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {point:p}=require('../dm-spell-instant.cjs');
const Timing=require('../../game/spell-timing.js');
const gravity=require('../../campaign/spell-levels/4/gravity-sinkhole.cjs');
const far=require('../../campaign/spell-levels/5/far-step.cjs');
const none=()=>assert.fail('unexpected roll');
function host(options){
  const session=reader(options);
  function menu(s,i=0){
    const m=session.menu({state:s,revision:i},'room');
    assert(!/opaque|gravity\.order|guardian|instance|localChoice|grounded|position|contactFree|stamp|paths/.test(
      JSON.stringify(m.actions)));
    return m;
  }
  function command(s,verb,i=0){
    const m=menu(s,i),a=m.actions.find(x=>x.verb===verb);
    assert(a,'missing '+verb);return m.resolve(m.stamp,a.id);
  }
  function act(s,verb,i=0,draw=none){return session.execute(s,command(s,verb,i),draw)}
  return {menu,command,act,execute:session.execute};
}
function prepare(spell,actor){
  const f=fixture(spell,actor),{s,other,q,options}=f;
  q.targets=[];
  if(spell===gravity){
    q.point=p(8);s.units.guardian.hidden=true;
    s.gravity={stamp:s.sceneStamp,revision:s.revision,actor,verified:true,grounded:true,contactFree:true,
      order:['guardian',other]};
  }else{
    q.decision=s.localChoice.token;
    Object.assign(s.localChoice,{kind:'destination',place:'room',position:p(12),
      arrivalReviewed:true,landAllowed:true});
    options.transitions=st=>st.effects.some(x=>x.spell===far.id)?[
      {key:far.id,label:'Far Step · Bonus action',verb:'ability'}]:[];
    options.transition=(st,key)=>{
      assert.equal(key,far.id);
      return repeat(st,adapt(st,options.geometryFor(st,actor),actor));
    };
  }
  options.candidates=st=>st.revision===q.revision?[{choice:q,target:'East'}]:[];
  const on=host(options),off=host({...options,worldArrivals:false}),initial=f.frame();
  assert.deepEqual(off.menu(initial).actions,[]);
  const before=cold(initial),held=on.act(initial,'ability');
  assert.deepEqual(initial,before);assert.deepEqual(on.act(held,'cancel',1),initial);
  const cmd=on.command(held,'confirm',1);
  let calls=0;
  assert.throws(()=>off.execute(held,cmd,()=>{calls++;return 1}));
  assert.equal(calls,0);assert.deepEqual(off.menu(held,1).actions.map(x=>x.verb),['cancel']);
  assert.deepEqual(off.act(held,'cancel',1),initial);
  return {...f,initial,held,cmd,on,off};
}
// Strip the already-projected encounter mirror when checking raw output.
// Exact clean results must pass before a tamper refusal can count.
function checkOutput(s,projected,cmd,options,edits){
  const raw={...cold(projected),encounter:cold(s.encounter)};
  assert.deepEqual(project(s,raw,cmd,options),projected);
  for(const edit of edits){
    const forged=cold(raw);edit(forged);
    assert.throws(()=>project(s,forged,cmd,options));
  }
  assert.throws(()=>project(s,raw,cmd,{...options,worldArrivals:false}));
}
function sinkhole(actor){
  const {on,held,cmd,initial,options,other}=prepare(gravity,actor);
  const twin=cold(initial);twin.units.guardian.hidden=false;
  assert.deepEqual(on.menu(initial).actions,on.menu(twin).actions);
  assert.deepEqual(on.menu(held,1).actions,on.menu(on.act(twin,'ability'),1).actions);
  for(const patch of [{grounded:false},{verified:false},{contactFree:false},{actor:other},
    {revision:0},{stamp:'stale'},{order:[other]}]){
    const bad=cold(initial);Object.assign(bad.gravity,patch);assert.deepEqual(on.menu(bad).actions,[]);
  }
  const air=cold(initial);air.units.guardian.grounded=false;
  assert.deepEqual(on.menu(air).actions,[]);
  const hazard=cold(initial);hazard.areas.trigger={place:'room',onEntry:true};
  assert.deepEqual(on.menu(hazard).actions,[]);
  const burden=cold(initial);burden.units[other].heldBy='guardian';
  assert.deepEqual(on.menu(burden).actions,[]);
  const shifted=cold(held);shifted.gravity.order.reverse();
  assert.throws(()=>on.execute(shifted,cmd,none));
  function take(s,save){
    let draws=0;
    const n=on.execute(s,cmd,(sides,i)=>{
      assert.equal(i,draws++);assert.equal(sides,i<5?10:20);return sides===20?save:3;
    });
    assert.equal(draws,7);
    return n;
  }
  const prior=cold(held),moved=take(held,1);
  assert.deepEqual(held,prior);assert.deepEqual(take(cold(held),1),moved);
  assert.equal(moved.casters[actor].pools['slot-4'].remaining,held.casters[actor].pools['slot-4'].remaining-1);
  assert.equal(moved.encounter.actions,0);
  assert.deepEqual(moved.encounter.units.guardian.position,p(8));
  assert.deepEqual(moved.encounter.units[other].position,p(7));
  for(const k of ['guardian',other])assert.equal(moved.encounter.units[k].hp,105);
  checkOutput(held,moved,cmd,options,[
    s=>s.units.guardian.position=p(9),s=>s.units.guardian.position=p(10),
    s=>s.last.rolls[0].value=9,s=>s.last.rolls.push({sides:20,value:1}),
    s=>s.last.events[0].moved.to=p(9),s=>s.units[other].hp++,s=>s.casters[actor].pools['slot-4'].remaining++
  ]);
  const stayed=take(held,20);
  assert.deepEqual(stayed.encounter.units.guardian.position,p(10));
  assert.equal(stayed.encounter.units.guardian.hp,113);
  checkOutput(held,stayed,cmd,options,[s=>s.units.guardian.hp--,s=>s.units.guardian.position=p(8)]);
  const sceneMissing={...options,geometryFor:(s,k)=>{
    const g=options.geometryFor(s,k);
    return {...g,links:g.links.filter(x=>!(x.from.q===10&&x.to.q===9))};
  }};
  const raw={...cold(moved),encounter:cold(held.encounter)};
  assert.throws(()=>project(held,raw,cmd,sceneMissing));
  return {id:gravity.id,actor,failed:hash(moved),saved:hash(stayed),externalDraws:7};
}
function teleport(actor){
  const {on,off,held,cmd,initial,options,other}=prepare(far,actor);
  const moved=on.execute(held,cmd,none);
  assert.deepEqual(moved,on.execute(cold(held),cmd,none));
  assert.equal(moved.casters[actor].pools['slot-5'].remaining,initial.casters[actor].pools['slot-5'].remaining-1);
  assert.equal(moved.encounter.actions,1);assert(moved.turn.bonusCast&&!moved.turn.bonus);
  assert.deepEqual(moved.encounter.units[actor].position,p(12));assert.deepEqual(on.menu(moved).actions,[]);
  checkOutput(held,moved,cmd,options,[s=>s.units[actor].position=p(11),s=>s.units[actor].position=p(0),
    s=>s.turn.bonus=true,s=>s.last.rolls.push({sides:20,value:1})]);
  const shifted=cold(held);shifted.localChoice.position=p(11);assert.throws(()=>on.execute(shifted,cmd,none));
  const later=cold(moved);
  later.turn=Timing.next(Timing.next(later.turn,other),actor);
  later.turnSerial+=2;later.turnNo+=2;later.revision+=2;later.encounter.revision=later.revision;
  Object.assign(later.localChoice,{token:'again',revision:later.revision,position:p(0)});
  assert.deepEqual(off.menu(later).actions,[]);
  const again=on.command(later,'ability',2);
  assert.deepEqual(again,{kind:'boundary',key:far.id});
  assert.throws(()=>off.execute(later,again,none));
  const out=on.execute(later,again,none);
  assert.deepEqual(out,on.execute(cold(later),again,none));
  assert.deepEqual(out.encounter.units[actor].position,p(0));assert.deepEqual(out.casters,later.casters);
  assert(!out.turn.bonus&&!out.turn.bonusCast);assert.equal(out.turn.actions,1);
  assert.throws(()=>on.execute(out,again,none));
  checkOutput(later,out,again,options,[s=>s.units[actor].position=p(2),s=>s.units[actor].position=p(12),
    s=>s.effects[0].lastTurn--,s=>s.turn.bonus=true,s=>s.casters[actor].pools['slot-5'].remaining--]);
  for(const change of [s=>s.clock=60,s=>s.turnSerial=moved.turnSerial,s=>s.effects[0].suppressed=true,
    s=>s.localChoice.arrivalReviewed=false,s=>s.localChoice.position=p(10),s=>s.localChoice.revision--]){
    const bad=cold(later);change(bad);
    assert.deepEqual(on.menu(bad).actions,[]);assert.throws(()=>on.execute(bad,again,none));
  }
  return {id:far.id,actor,paid:hash(moved),repeat:hash(out),repeatSlot:0};
}
if(require.main===module)console.log(JSON.stringify(['hero','ally'].flatMap(k=>[sinkhole(k),teleport(k)]),null,2));
