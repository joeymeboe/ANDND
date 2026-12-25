'use strict';
// Private decisions in isolated synthetic seats only. No free text is accepted
// through an event or ever printed to a receipt.
const {site,cold,point,view,add,assert,sha}=require('./dm-spell-ceremony.cjs');
const {K,C}=require('../campaign/dm-spell-minds.cjs');
const Links=require('../campaign/spell-engine/links.cjs'),Timing=require('../game/spell-timing.js');
const Focus=require('../campaign/spell-focus.cjs');
const day=86400,guardian='guardian',bond='rarys-telepathic-bond';
const absent=()=>assert.fail('unexpected draw'),low=()=>1,high=n=>n;
let refusals=0;
function deny(fn){assert.throws(fn);refusals++}
function fixture(h,actor,rank,context,mode='slot'){
  const f=site(h,actor,rank,context),{q,s,other,a}=f;
  q.mode=mode;s.clock=35*day;s.places.room.plane='test';
  for(const u of Object.values(s.units)){
    u.languages=['common'];u.saves.wis=0;u.conditionImmunities=[];
  }
  const u=s.units[guardian];
  u.position=point(2);
  s.units[other].position=point(1);
  if(h.id==='dream'){
    q.targets=[q.actor];
    s.units[q.actor].familiar=[guardian];
    Object.assign(u,{sleeps:true,asleep:true,sleepId:'night'});
    Object.assign(a,{sleeper:guardian,monster:false,familiar:true,contactApproved:true,sample:null});
  }else if(h.id==='geas'){
    q.targets=[guardian];
    Object.assign(a,{approvedOrder:true,order:'safe',certainDeath:false,kind:'service',
      heard:true,language:'common',calendarReviewed:true,yearEnds:s.clock+60+366*day});
  }else if(h.id==='modify-memory'){
    q.targets=[guardian];a.fighting=false;
    K.remember(s,guardian,'Original');K.remember(s,guardian,'Unrelated');
  }else{
    assert.equal(h.id,bond);
    q.targets=[q.actor,guardian,other];u.languages=['other'];
    s.units[other].scores.int=2;u.scores.int=3;
    add(f,'book',0);
  }
  a.subjects=q.targets.slice();return f;
}
function start(f,draw){
  const {q,s,engine}=f,before=cold(s),preview=engine.quote(s,q);
  assert(!/Original|Unrelated|night|safe|words|fighting|familiar|sleeper|yearEnds/.test(JSON.stringify(preview)));
  const out=engine.commit(s,q,preview,preview.replace,draw);
  assert.deepEqual(s,before);
  const seconds=q.mode==='ritual'?606:['dream','geas'].includes(q.id)?60:0;
  assert.equal(preview.seconds,seconds);
  assert.equal(!!out.pending,!!seconds);
  return out;
}
function cast(f,draw=low){
  const {q,s,engine,actor,other}=f;
  let out=start(f,draw);
  assert.deepEqual(out,start({...f,s:cold(s),q:cold(q)},draw));
  if(out.pending){
    assert.deepEqual(out.casters,s.casters);
    const mid=engine.progress(out,out.revision,out.pending.remaining-1,false,absent);
    const stop=engine.progress(mid,mid.revision,0,true,absent);
    assert.deepEqual(stop.casters,s.casters);assert(!stop.pending&&!stop.last?.local);
    out=engine.progress(mid,mid.revision,1,false,draw);
    assert.deepEqual(out,engine.progress(cold(mid),mid.revision,1,false,draw));
    assert.throws(()=>engine.progress(out,mid.revision,1,false,draw));
  }
  const p=cold(s.casters[actor].pools);
  if(q.mode==='slot')p['slot-'+q.rank].remaining--;
  assert.deepEqual(out.casters[actor].pools,p);
  assert.deepEqual(out.casters[actor].components,s.casters[actor].components);
  assert.deepEqual(out.casters[other],s.casters[other]);
  assert(!out.pending&&!out.localChoice);
  assert.equal(out.last.local.id,q.id);
  return out;
}
function event(s,kind,details={}){
  return {kind,reviewed:true,actor:s.last.choice.actor,caster:s.last.choice.actor,target:guardian,
    revision:s.revision,stamp:s.sceneStamp,instance:s.last.local.instance,...details};
}
function authority(s,e,data){
  const line={actor:e.actor,target:e.target,spell:s.last.choice.id,kind:e.kind,instance:e.instance,
    revision:s.revision,stamp:s.sceneStamp,permitted:true,...data};
  return (_,actor)=>actor===e.actor?{[e.key]:line}:{};
}
function checkBond(f,s,h){
  const {actor,other}=f;
  assert.deepEqual(s.effects.map(t=>t.target),[actor,guardian]);
  assert.equal(C.active(s,other,h.id),false);
  const e=event(s,'send',{key:'thought',aware:true});
  const lookup=authority(s,e,{words:'Thought'});
  const a=h.send(s,e,lookup);
  assert.deepEqual(K.view(a,guardian).memories,['Thought']);
  for(const k of [actor,other])assert.deepEqual(K.view(a,k).memories,[]);
  assert.deepEqual(a,h.send(cold(s),e,lookup));
  assert.throws(()=>h.send(a,e,lookup));
  assert(!C.active(Links.advance(a,3600),guardian,h.id));
}
function checkDream(f,s,h){
  const {actor}=f;
  assert.deepEqual(h.restrictions(s,actor),{actions:false,move:false,aware:true,waiting:false});
  const traits=C.traits(s,actor);assert(!traits.canMove&&!traits.canAct&&!traits.incapacitated);
  const e=event(s,'say',{key:'reply',messenger:actor,sleep:'night'});
  const a=h.exchange(s,e,authority(s,e,{words:'Echo',language:'common'}));
  assert.deepEqual(K.view(a,guardian).memories,[]);
  const end=h.trance(a,event(a,'leave'));
  assert(!h.restrictions(end,actor));assert(C.traits(end,actor).canAct);
  end.units.guardian.asleep=false;
  const wake=event(end,'wake',{actor:guardian,sleep:'night',messenger:actor});
  const after=h.wake(cold(end),wake,view(end),absent);
  assert.deepEqual(K.view(after,guardian).memories,['Echo']);
  assert(!after.lastDream.denyBenefits);
}
function checkGeas(f,s,h){
  const {q,actor}=f;
  const until=s.clock+(q.rank===7?366:30)*day;
  assert.equal(s.effects[0].until,until);assert(C.list(s,guardian).some(x=>x.kind==='charmed'));
  const e=event(s,'violation',{actor:guardian,order:'safe',direct:true,calendarReviewed:true,
    dayStarts:35*day,dayEnds:36*day});
  const hurt=h.violate(s,e,view(s),high);
  assert.equal(hurt.units.guardian.hp,70);
  assert.deepEqual(hurt.lastMind.rolls,Array(5).fill({sides:10,value:10}));
  assert.deepEqual(hurt,h.violate(cold(s),e,view(s),high));
  assert.throws(()=>h.violate(hurt,{...e,revision:hurt.revision},view(hurt),low));
  const next=Links.advance(hurt,e.dayEnds-hurt.clock);
  const last=h.violate(next,{...e,revision:next.revision,dayStarts:e.dayEnds,dayEnds:e.dayEnds+day},view(next),low);
  assert.equal(last.units.guardian.hp,65);
  last.turn=Timing.next(last.turn,actor);
  const ended=h.end(last,event(last,'dismiss'));
  assert.equal(ended.turn.actions,last.turn.actions-1);assert(!C.active(ended,guardian,h.id));
  const edge=Links.advance(s,until-s.clock-1);
  assert(C.active(edge,guardian,h.id));assert(!C.active(Links.advance(edge,1),guardian,h.id));
}
function describe(h,s,mode='change',changes={}){
  const start=s.clock-[1,7,30][s.last.choice.rank-5]*day;
  const e=event(s,'describe',{key:'narration',language:'common',finished:true,heard:true});
  const facts={experienced:true,witness:guardian,language:'common',start,end:start+600,plausible:true,
    original:'Original',replacement:'Recalled',mode,accurate:true,...changes};
  return h.describe(s,e,authority(s,e,facts));
}
function checkMemory(f,s,h){
  const {actor}=f;
  const t=C.traits(s,guardian);
  assert(t.incapacitated&&t.hearingOnly&&!t.canAct);
  assert.deepEqual(h.restrictions(s,guardian),{incapacitated:true,aware:false,hears:actor});
  assert.equal(Focus.current(s,actor).spell,h.id);
  const d=describe(h,s);
  assert.deepEqual(K.view(d,guardian).memories,['Original','Unrelated']);
  const past=Links.advance(d,60);
  const next=h.finishEdit(cold(past),event(past,'expire',{uninterrupted:true}));
  assert.deepEqual(K.view(next,guardian).memories,['Recalled','Unrelated']);
  assert.deepEqual(K.view(next,actor).memories,[]);
  assert(!h.restrictions(next,guardian)&&!Focus.current(next,actor));
  const e=event(next,'remove-curse',{resolved:true,paid:true});
  const restored=h.restore(next,e);
  assert.deepEqual(K.view(restored,guardian),K.view(s,guardian));
  assert.throws(()=>h.restore(restored,e));
}
function common(h,build){
  for(const change of [f=>f.a.reviewed=false,f=>f.a.actor=f.other,
    f=>f.a.subjects=[],f=>f.a.revision++,f=>f.a.rank++,f=>f.s.blocked=true,
    f=>f.s.units[f.q.targets[0]].hidden=true,f=>f.a.stamp='old',f=>f.q.rank=f.a.rank=4,
    f=>f.q.words='Injected',f=>f.s.casters[f.actor].pools['slot-5'].remaining=0]){
    const f=build();change(f);deny(()=>f.engine.quote(f.s,f.q));
  }
  const g=build(),preview=g.engine.quote(g.s,g.q);
  g.a.token='changed';
  deny(()=>g.engine.commit(g.s,g.q,preview,null,absent));
  if(['dream','geas',bond].includes(h.id)){
    const f=fixture(h,'hero',5,'field',h.id===bond?'ritual':'slot');
    const pending=start(f,absent);
    pending.localChoice.token='changed';
    deny(()=>f.engine.progress(pending,pending.revision,pending.pending.remaining,false,low));
  }
}
function run(h,test,edges){
  const outputs=[],timed=['dream','geas'].includes(h.id),build=(...args)=>fixture(h,...args);
  for(const actor of ['hero','ally']){
    const cases=[];
    for(const rank of [5,6,7])
      for(const context of timed?['field']:['field','room','board'])cases.push({rank,context,mode:'slot'});
    if(h.id===bond)cases.push({rank:5,context:'field',mode:'ritual'});
    for(const {rank,context,mode} of cases){
      const f=build(actor,rank,context,mode),out=cast(f);
      test(f,out,h);
      outputs.push({actor,rank,context,mode,seconds:out.clock-f.s.clock,digest:sha(out)});
    }
  }
  common(h,build);
  edges(build);
  console.log(JSON.stringify({id:h.id,outputs,refusals}));
}
module.exports={run,checkBond,checkGeas,checkMemory,checkDream,assert,deny,fixture,cast,describe,event,
  authority,absent,low,high,day,guardian,cold,point,view,Links,C,K,Focus};
// Exercise only the new composition. Reuse individual records for the
// ordinary ranks, effects, cancellation and private event tests.
if(require.main===module){
  const {create}=require('../campaign/spell-decision.cjs');
  const {library}=require('./spell-engine/pilot.cjs');
  const {caster}=require('./dm-spell-mage.cjs');
  const counter=require('../campaign/spell-levels/3/counterspell.cjs');
  const results=[];
  for(const id of ['geas','dream','modify-memory',bond]){
    const h=require('../campaign/spell-levels/5/'+id+'.cjs');
    const {s,q,actor,other}=fixture(h,'hero',7,'field');
    let paid;
    if(['modify-memory',bond].includes(id)){
      s.counterOffers={[other]:[actor]};s.casters[other]=caster(other,counter.id);
      const engine=create(library,view,[h,counter]);
      const waiting=engine.commit(s,q,engine.quote(s,q),null,absent);
      assert(waiting.interrupt);
      const choices=engine.offers(waiting);
      const veto=choices.find(x=>x.approval?.rank===7),allow=choices.find(x=>x.kind==='pass');
      assert(veto&&allow);
      const stopped=engine.respond(cold(waiting),veto,absent);
      assert(stopped.last.countered&&!stopped.effects.length&&!stopped.memoryEdits);
      assert.equal(stopped.casters[actor].pools['slot-7'].remaining,0);
      assert.equal(stopped.casters[other].pools['slot-7'].remaining,0);
      paid=engine.respond(cold(waiting),allow,low);
      assert.deepEqual(paid,engine.respond(waiting,allow,low));
      assert.equal(paid.casters[other].pools['slot-7'].remaining,1);
    }else{
      const f=fixture(h,'hero',7,'field');
      if(id==='geas'){
        const params=f.engine.plan(f.s,f.q).parameters;
        assert.equal(params.seconds,null);assert.equal(params.calendar,'one-year');
      }
      paid=cast(f);
    }
    const target=id==='dream'?actor:guardian;
    assert(C.active(paid,target,id));
    const stripped=Links.event(paid,{kind:'dispel',reviewed:true,actor:other,target,
      rank:7,mod:4,revision:paid.revision},absent);
    assert(!C.active(stripped,target,id));assert.deepEqual(stripped.casters,paid.casters);
    if(id===bond)assert(C.active(stripped,actor,id));
    if(id==='dream')assert(C.traits(stripped,actor).canAct&&C.traits(stripped,actor).canMove);
    if(id==='modify-memory'){
      assert(!C.traits(stripped,target).incapacitated);
      const d=describe(h,paid);
      const dispel=Links.event(d,{kind:'dispel',reviewed:true,actor:other,target,
        rank:7,mod:4,revision:d.revision},absent);
      const interrupted=h.reconcile(d,dispel,event(d,'targeted'));
      assert.equal(interrupted.revision,dispel.revision);
      assert.deepEqual(K.view(interrupted,target),K.view(s,target));
      assert(!interrupted.memoryEdits[target]);
      const expired=Links.advance(d,60),e=event(d,'expire',{uninterrupted:true});
      const changed=h.reconcile(d,expired,e);
      assert.deepEqual(K.view(changed,target).memories,['Recalled','Unrelated']);
      const lost=Focus.resolve(d,{actor,revision:d.revision,instance:d.last.local.instance,reason:'release'},absent);
      const done=h.reconcile(d,lost,event(d,'ended',{lostFocus:true,uninterrupted:true}));
      assert.deepEqual(K.view(done,target),K.view(changed,target));
      const hit=cold(d);hit.revision++;hit.units.guardian.hp--;
      const damaged=h.reconcile(d,hit,event(d,'damage',{amount:1}));
      assert(!damaged.memoryEdits[target]&&!C.active(damaged,target,id));
      assert.deepEqual(K.view(damaged,target),K.view(s,target));
      assert.throws(()=>h.reconcile(d,dispel,e));
      assert.throws(()=>h.reconcile(d,expired,event(d,'damage',{amount:1})));
    }
    results.push({id,interrupt:['modify-memory',bond].includes(id),dispel:sha(stripped)});
  }
  console.log(JSON.stringify(results));
}
