// 6.8, PHB 2014 p.271. Independent host fixture only. No release registration.
'use strict';
const assert=require('node:assert/strict');
const L=require('../../spell-source-join.cjs');
const Levels=require('../../spell-levels.cjs');
const Access=require('../../../campaign/spell-access.cjs');
const Prep=require('../../../campaign/spell-preparation.cjs');
const Known=require('../../../campaign/spell-known.cjs');
const Timing=require('../../../game/spell-timing.js');
const Focus=require('../../../campaign/spell-focus.cjs');
const Support=require('../../../campaign/spell-support.cjs');
const Decision=require('../../../campaign/spell-decision.cjs');
const Replay=require('../../../campaign/spell-replay.cjs');
const id='regenerate',seats=['hero','ally'],classes=['bard','cleric','druid'];
const pinned=Levels.one(id);
assert.equal(pinned.scope.owner,'6.8');
assert.equal(pinned.definition.page,271);
assert.equal(pinned.definition.source,'phb');
assert.deepEqual(pinned.definition.classes,classes);
assert.deepEqual(pinned.scope.option.clauses.map(([key])=>key),['e.0','e.1']);
const copy=structuredClone;
const json=x=>JSON.parse(JSON.stringify(x));
const other=actor=>actor==='hero'?'ally':'hero';
const noDraw=()=>assert.fail('unexpected draw');
const rolls=[[8,1],[8,2],[8,7],[8,8]];
const dice=(sides,i)=>{assert.equal(sides,rolls[i][0]);return rolls[i][1]};
function bard(actor,include){
  let h=Known.start(L,{actor,cls:'bard'});
  const learned=new Set();
  for(let level=1;level<=13;level++){
    const p=Known.options(L,h);
    assert.equal(p.school.includes(id),level===13);
    const learn=level===13&&include?[id]:p.school.filter(k=>!learned.has(k)&&k!==id).slice(0,p.newCount);
    h=Known.advance(L,h,{level,learn,cantrips:p.cantripOptions.slice(0,p.cantripCount)});
    learn.forEach(k=>learned.add(k));
  }
  return Known.profile(L,h,{cha:4});
}
function prepared(actor,cls,include,level=13){
  const rows=L.entries.filter(r=>r.classes.includes(cls)&&!r.tags.includes('restricted')&&
    r.id!==id&&r.level>=1&&r.level<=6);
  const prepared=rows.slice(0,level+4-Number(include)).map(r=>r.id);
  if(include)prepared.push(id);
  const creation=Prep.create(L,{actor,cls,level,mods:{wis:4}},{prepared});
  return Access.derive(L,Prep.input(L,creation));
}
function profile(actor,cls,include=true){
  const p=cls==='bard'?bard(actor,include):prepared(actor,cls,include);
  p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'prayer',type:'prayer-wheel-and-water',quantity:1}]};
  return p;
}
function field(actor,cls){
  const s={clock:0,revision:1,context:'field',units:{},casters:{},effects:[],turn:Timing.start(actor)};
  for(const [q,key] of seats.entries()){
    s.casters[key]=profile(key,key===actor?cls:'cleric');
    s.units[key]={hp:2,maxHp:1000,conditions:[],willing:true,type:'humanoid',position:{q,r:0},
      conSave:1,missingLimbs:['left']};
  }
  return s;
}
function scene(s){
  const entities=seats.map(key=>({id:key,kind:'creature',team:'ally',position:s.units[key].position}));
  return {entities,cells:entities.map(e=>e.position),known:()=>true,knownPoint:()=>true,
    ray:()=>({visible:true,clear:true,cover:0})};
}
const decision=Decision.create(L,scene);
function confirm(s,actor,target){
  const choice={schema:1,actor,id,rank:7,mode:'slot',provider:'class',targets:[target],revision:s.revision,trigger:null};
  const before=copy(s),quote=decision.quote(s,choice);
  assert.deepEqual(s,before);
  assert.deepEqual(quote.healing,{min:19,max:47});
  assert.equal(quote.kind,'minute');
  assert.equal(quote.seconds,60);
  assert.equal(quote.pool,'slot-7');
  assert.equal(quote.material,null);
  assert.equal(quote.replace,null);
  return {kind:'confirm',choice,quote,replace:null};
}
function elapse(engine,record,seconds,interrupt=false,draw=noDraw){
  const command={kind:'elapsed',revision:record.state.revision,seconds,interrupt};
  const result=engine.append(record,command,draw);
  assert.deepEqual(engine.restore(json(result)),result.state);
  return result;
}
function denials(s,cmd,actor,cls,target){
  const {choice,quote}=cmd;
  const before=copy(s);
  for(const patch of [{rank:6},{rank:8},{mode:'ritual'},{provider:'feature-unearned'},
    {revision:0},{actor:target},{targets:[]},{targets:[target,target]},{targets:['absent']}]){
    assert.throws(()=>decision.quote(s,{...choice,...patch}),/Cannot cast|Invalid spell target/);
  }
  const denied=copy(s);
  denied.casters[actor]=profile(actor,cls,false);
  assert.throws(()=>decision.quote(denied,choice),/grant/);
  if(cls!=='bard')assert.throws(()=>prepared(actor,cls,true,12),/ordinary choice/);
  for(const context of ['board','room'])assert.throws(()=>decision.quote({...s,context},choice),/casting time/);
  for(const patch of [{items:[]},{canSpeak:false},{freeHands:0}]){
    const x=copy(s);
    Object.assign(x.casters[actor].components,patch);
    assert.throws(()=>decision.quote(x,choice),/component/);
  }
  const stale=copy(s);
  stale.units[target].position.q=4;
  assert.throws(()=>decision.commit(stale,choice,quote,null,noDraw),/Invalid spell target/);
  const dead=copy(s);
  dead.units[target].dead=true;
  assert.throws(()=>decision.quote(dead,choice),/Invalid spell effect/);
  assert.throws(()=>decision.commit(s,choice,{...quote,seconds:59},null,noDraw),/confirmation changed/);
  assert.deepEqual(s,before);
}
function interruptions(engine,record,actor,base){
  const stop=elapse(engine,record,0,true);
  assert.equal(stop.state.pending,null);
  assert.equal(stop.state.clock,59);
  assert.deepEqual(stop.state.casters,base.casters);
  assert.deepEqual(stop.state.units,base.units);
  assert.deepEqual(stop.state.effects,[]);
  assert.throws(()=>elapse(engine,stop,1),/pending cast/);
  const {instance}=Focus.current(record.state,actor);
  const check={kind:'focus',actor,revision:record.state.revision,instance,reason:'damage',damage:6};
  for(const value of [8,9]){
    const next=engine.append(record,check,sides=>{assert.equal(sides,20);return value});
    assert.deepEqual(engine.restore(json(next)),next.state);
    assert.equal(next.state.lastFocus.dc,10);
    assert.equal(next.state.lastFocus.ended,value===8);
    assert.deepEqual(next.state.casters,base.casters);
    assert.deepEqual(next.state.units,base.units);
    if(value===8)assert.equal(next.state.pending,null);
    else assert.equal(elapse(engine,next,1,false,dice).state.units[other(actor)].hp,35);
  }
}
function trial(actor,cls){
  const target=other(actor),s=field(actor,cls),engine=Replay.segment(L,scene,s);
  const cmd=confirm(s,actor,target);
  denials(s,cmd,actor,cls,target);
  const started=engine.append(engine.begin(),cmd,noDraw);
  assert.deepEqual(started.state.casters,s.casters);
  assert.deepEqual(started.state.units,s.units);
  assert.equal(started.state.pending.remaining,60);
  assert.equal(Focus.current(started.state,actor).pending,true);
  assert.throws(()=>engine.append(started,cmd,noDraw),/pending cast/);
  assert.throws(()=>elapse(engine,started,61),/pending cast/);
  const near=elapse(engine,elapse(engine,started,1),58);
  assert.equal(near.state.pending.remaining,1);
  assert.deepEqual(near.state.casters,s.casters);
  assert.deepEqual(near.state.units,s.units);
  interruptions(engine,near,actor,s);
  const split=elapse(engine,json(near),1,false,dice);
  const single=elapse(engine,started,60,false,dice);
  for(const record of [single,split]){
    const end=record.state;
    const paid=copy(s.casters);
    paid[actor].pools['slot-7'].remaining--;
    assert.deepEqual(end.casters,paid);
    assert.deepEqual(end.units[actor],s.units[actor]);
    assert.equal(end.pending,null);
    assert.equal(Focus.current(end,actor),null);
    assert.deepEqual(end.effects,[{spell:id,rank:7,caster:actor,target,start:60,until:3660,
      concentration:false,instance:end.revision}]);
    assert.deepEqual(end.last.rolls,record.events.at(-1).rolls);
    const expected={edition:L.edition,actor,spell:id,rank:7,grant:cls,route:'ordinary',context:'field',
      trigger:'minute',target,mode:'slot',cost:{slot:7,actions:1,seconds:60},rolls,
      end:{hp:35,limbs:['left']},visible:[],reject:'interrupted'};
    Levels.compare(7,expected,{actor:end.last.choice.actor,
      cost:{slot:end.last.choice.rank,actions:s.turn.actions-started.state.turn.actions,seconds:end.clock},
      rolls:record.events.flatMap(e=>e.rolls.map(r=>[r.sides,r.value])),
      end:{hp:end.units[target].hp,limbs:end.units[target].missingLimbs},visible:end.visible??[]});
    assert.throws(()=>decision.quote(end,{...cmd.choice,revision:end.revision}),/grant/);
    assert.throws(()=>engine.append(record,record.events.at(-1).command,noDraw),/pending cast/);
  }
  for(const edit of [r=>r.state.units[target].hp++,r=>r.events.at(-1).rolls.pop(),
    r=>r.events[0].command.quote.seconds--]){
    const bad=json(split);
    edit(bad);
    assert.throws(()=>engine.restore(bad),/Invalid spell segment|confirmation changed/);
  }
  return single.state;
}
function timing(done){
  const s=copy(done),target=s.effects[0].target,t=s.units[target];
  for(const [elapsed,hp] of [[5,35],[6,36],[119,54],[120,55],[3599,634],[3600,635],[3606,635]]){
    Support.advance(s,60+elapsed-s.clock);
    assert.equal(t.hp,hp);
    assert.deepEqual(t.missingLimbs,elapsed<120?['left']:[]);
    assert.equal(s.effects.length,Number(elapsed<3600));
    if(elapsed===120){
      const later=copy(s);
      later.units[target].missingLimbs=['right'];
      Support.advance(later,0);
      Support.advance(later,1);
      assert.deepEqual(later.units[target].missingLimbs,['right']);
    }
  }
  const whole=copy(done);
  Support.advance(whole,3606);
  assert.deepEqual(s,whole);
  for(const [patch,hp] of [[{maxHp:36},36],[{noHealing:true},35],[{dead:true},35]]){
    const test=copy(done);
    Object.assign(test.units[target],patch);
    Support.advance(test,3600);
    assert.equal(test.units[target].hp,hp);
    assert.deepEqual(test.effects,[]);
  }
  const zero=copy(done);
  Object.assign(zero.units[target],{hp:0,deathSaves:{success:1,failure:2}});
  Support.advance(zero,6);
  assert.equal(zero.units[target].hp,1);
  assert.deepEqual(zero.units[target].deathSaves,{success:0,failure:0});
}
function overlap(done){
  // Second seat starts a self-cast one second after the first cast finishes.
  const base=copy(done),target=base.effects[0].target;
  Support.advance(base,1);
  base.turn=Timing.next(base.turn,target);
  const engine=Replay.segment(L,scene,base);
  const started=engine.append(engine.begin(),confirm(base,target,target),noDraw);
  const whole=elapse(engine,started,60,false,dice).state;
  assert.equal(whole.clock,121);
  assert.equal(whole.units[target].hp,78); // 35 + ten ticks + 33
  assert.deepEqual(whole.effects.map(e=>e.until),[3660,3721]);
  const split=copy(whole);
  Support.advance(whole,3600);
  Support.advance(split,3539);
  assert.equal(split.effects.length,1);
  assert.equal(split.units[target].hp,668);
  const resumed=json(split);
  Support.advance(resumed,61);
  assert.equal(whole.units[target].hp,678);
  assert.deepEqual(whole.effects,[]);
  assert.deepEqual(resumed,whole);
}
for(const actor of seats)for(const cls of classes){
  const done=trial(actor,cls);
  timing(done);
  overlap(done);
}
console.log('PASS 6.8 Regenerate | 2 seats × 3 ordinary classes | field decision, refusal, focus, replay, timed healing and overlap');
