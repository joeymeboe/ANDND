'use strict';
// Disposable field and room casts. All grants, prices, elapsed progress,
// resume and debit assertions pass through the shared reader.
const assert=require('node:assert/strict');
const {fixture,follow,denied,p,cold,none,turn,scene,each}=require('./call-lightning.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const h=require('../../../campaign/spell-levels/3/magic-circle.cjs');
function field(rule,actor,rank,a,{width=14,height=8,mode='slot',seconds=0,variant={},recipe=0}={}){
  const f=fixture(rule,actor,rank,a,width,height),{q,s}=f;
  q.mode=mode;if(seconds)s.context='field';
  const lookup=(st,k)=>({choice:{actor:k,subjects:[],stamp:st.sceneStamp,revision:st.revision,reviewed:true,
    spell:q.id,rank,place:st.units[k].place,...a}});
  const local=rule.handler(lookup,variant);
  const material=local.spec(library.lookup(rule.id)).component.material;
  const items=material?.alternatives?.[recipe]??(material?[material]:[]);
  s.casters[actor].components.items=items.map(({id,minCopper=0},i)=>({
    id:'test-item-'+i,type:id,quantity:1,copper:minCopper,owner:actor}));
  const engine=create(library,scene,[local]);
  return {...f,engine,seconds,local};
}
function pay(f,draw=none){
  const {q,s,engine,local,seconds,a}=f,k=q.actor,prior=cold(s);
  const quote=engine.quote(s,q);
  assert.deepEqual(s,prior);assert.equal(quote.seconds,seconds);
  assert.throws(()=>engine.quote(s,{...q,targets:['watcher']}));
  const copied=cold(s);
  if(copied.casters[k].components.items.length){copied.casters[k].components.items=[];assert.throws(()=>engine.quote(copied,q))}
  a.reviewed=false;denied(f);delete a.reviewed;
  const r=segment(library,scene,s,[local]);
  const confirm={kind:'confirm',choice:q,quote,replace:quote.replace};
  let rec=r.append(r.begin(),confirm,draw);
  if(seconds){
    assert.deepEqual(rec.state.casters,s.casters);
    const cmd=(state,seconds,interrupt=false)=>({kind:'elapsed',revision:state.revision,seconds,interrupt});
    const mid=r.append(cold(rec),cmd(rec.state,seconds-1),none);
    assert.deepEqual(mid.state.casters,s.casters);
    const stop=r.append(cold(mid),cmd(mid.state,0,true),none);
    assert(!stop.state.pending&&!stop.state.last?.local);assert.deepEqual(stop.state.casters,s.casters);
    a.changeForTest='changed';assert.throws(()=>engine.progress(mid.state,mid.state.revision,1,false,none));delete a.changeForTest;
    rec=r.append(cold(mid),cmd(mid.state,1),draw);
    assert.throws(()=>r.append(rec,cmd(rec.state,1),none));
  }else assert.throws(()=>r.append(rec,confirm,none));
  const n=r.restore(cold(rec));assert.deepEqual(n,rec.state);assert.deepEqual(s,prior);
  const pool='slot-'+q.rank;
  assert.equal(n.casters[k].pools[pool].remaining,s.casters[k].pools[pool].remaining-Number(q.mode==='slot'));
  assert.equal(n.last.local.id,q.id);assert.equal(n.clock,s.clock+seconds);
  return {n,report:{id:q.id,actor:k,rank:q.rank,mode:q.mode,slotSpent:Number(q.mode==='slot'),
    seconds,journal:hash(rec),draws:n.last.rolls.map(x=>[x.sides,x.value])}};
}
const event=(s,k,extra={})=>follow(s,k,{instance:s.last.local.instance,...extra});
module.exports={field,pay,event,each,turn,cold,none,denied,p};
function run(actor,rank){
  const a={center:p(2,0),ground:true,types:['fiend','undead'],inverted:false};
  const f=field(h,actor,rank,a,{seconds:60}),{s,other}=f;
  s.units.watcher.type='fiend';s.units.watcher.saves.cha=0;
  a.center=p(3,0);denied(f);a.center=p(2,0);
  a.types=['humanoid'];denied(f);a.types=['fiend','undead'];
  s.blocked=2;denied(f);delete s.blocked;
  s.casters[actor].components.items[0].copper--;denied(f);s.casters[actor].components.items[0].copper++;
  const {n,report}=pay(f),t=n.wards['ward-4'];
  assert.equal(t.until-n.clock,(rank-2)*3600);
  assert(!n.casters[actor].components.items.some(x=>x.quantity>0));
  const entry=(state,method,draw=none)=>h.crossing(state,event(state,'watcher',{to:p(4,0),destination:'room',method}),draw);
  assert(!entry(n,'walk').allowed);assert(entry(n,'forced').allowed);
  assert(!entry(n,'teleport',()=>1).allowed);assert(entry(n,'planar',()=>20).allowed);
  const g=h.guards(n,t.instance,'watcher',other);
  assert(g.disadvantage);assert.deepEqual(g.prevent,['charmed','frightened','possessed']);
  assert(!h.guards({...n,clock:t.until},t.instance,'watcher',other).disadvantage);
  if(rank===3){
    const back=field(h,actor,rank,{...a,inverted:true},{seconds:60,recipe:1});
    back.s.units[other].type='undead';
    const out=pay(back);
    assert(!h.crossing(out.n,event(out.n,other,{to:p(5,0),method:'walk',destination:'room'}),none).allowed);
    assert(h.guards(out.n,4,other,'watcher').disadvantage);
    report.inverted=out.report.journal;
  }
  return {...report,hours:rank-2,spentCopper:10000};
}
if(require.main===module)each(h,run);
