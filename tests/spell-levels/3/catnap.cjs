// Shared public room and earned caster fixture for the six influence tests.
'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {pilot,library}=require('../../spell-engine/pilot.cjs');
const {setup,p}=require('../../spell-world/travel.cjs');
const {grant,scene,pay,none}=require('../../spell-world/authority.cjs');
const {cold,hash}=require('../../spell-world/knowledge.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {handler}=require('../../../campaign/spell-rulings/influence.cjs');
const {resolve,current}=require('../../../campaign/spell-focus.cjs');
const {event:link,advance}=require('../../../campaign/spell-engine/links.cjs');
const {profile}=require('../../../game/spell-progression.js');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const h=require('../../../campaign/spell-levels/3/catnap.cjs');
function fixture(actor,id,rank,{reaction=false}={}){
  const {s:world,other}=setup(actor,id,rank);
  const s={...pilot(actor).state,...world,effects:[],context:'room',turnNo:1,areas:{}};
  function unit(t){
    return Object.assign(t,{type:'humanoid',maxHp:15,conditions:[],conditionImmunities:[],magicSleepImmune:false,
      languages:['common'],saves:{wis:0,int:0},speedFeet:30,held:[]});
  }
  Object.values(s.units).forEach(unit);
  const caster=s.casters[actor]=grant(actor,id);
  if(id==='incite-greed')caster.components.items[0].type='gem';
  const q={schema:1,revision:s.revision,actor,id,mode:'slot',provider:'class',rank,
    targets:[other],trigger:null,decision:'choice'};
  const a={};
  if(reaction){s.counterOffers={[other]:[actor]};s.casters[other]=grant(other,counter.id)}
  const lookup=(st,k)=>({choice:{stamp:st.sceneStamp,revision:st.revision,place:'room',actor:k,
    reviewed:true,spell:id,rank,subjects:[...q.targets],...a}});
  const handlers=[handler(id,lookup),counter],engine=create(library,scene,handlers);
  const journal=()=>segment(library,scene,s,handlers,{execute(before,c,draw){
    if(c.kind==='respond')return engine.respond(before,c.command,draw);
    assert.equal(c.kind,'confirm');
    return engine.commit(before,c.choice,c.quote,c.replace,draw);
  }});
  return {s,other,q,a,engine,journal};
}
const reject=({s,q,engine})=>assert.throws(()=>engine.quote(s,q));
const event=(s,actor,kind,caster,extra={})=>({actor,kind,instance:s.last.local.instance,caster,
  reviewed:true,revision:s.revision,stamp:s.sceneStamp,...extra});
function change(s,actor){
  const n=cold(s);n.turnNo++;n.turn=Timing.next(n.turn,actor);n.revision++;
  return n;
}
function replay(s,run){
  const prev=cold(s),next=run(s);
  eq(s,prev);eq(next,run(cold(s)));eq(next,cold(next));
  return next;
}
function dismiss(s,actor){
  const instance=s.last.local.instance;
  eq(current(s,actor).instance,instance);
  const after=resolve(cold(s),{actor,instance,reason:'release',revision:s.revision},none);
  eq(current(after,actor),null);
  return after;
}
function countered(f,kind){
  const {q,other,engine}=f,{next,reader,rec}=pay(f);
  assert(next.interrupt);eq(next.effects,[]);
  const command=engine.offers(next).find(x=>x.kind===kind);
  assert(command);
  const resumed=reader.append(cold(rec),{kind:'respond',command},()=>1);
  const end=reader.restore(cold(resumed));eq(end,resumed.state);
  eq(end.casters[other].pools['slot-3'].remaining,f.s.casters[other].pools['slot-3'].remaining-Number(kind==='counter'));
  eq(end.casters[q.actor].pools['slot-3'].remaining,f.s.casters[q.actor].pools['slot-3'].remaining-1);
  if(kind==='counter'){assert(end.last.countered);eq(end.effects,[])}
  else assert(end.last.local&&end.effects.some(e=>e.spell===q.id));
  return hash(resumed);
}
function report(f,r,extras){
  const {q}=f,n=r.next;
  assert(!JSON.stringify(engineQuote(f)).includes('watcher')||q.targets.includes('watcher'));
  const {target,spell,caster,instance,rank}=n.effects[0];
  const source={target,spell,caster,instance,rank};
  const mask={kind:'suppress',source,by:'field',until:null,reviewed:true,revision:n.revision};
  const masked=link(n,mask,none);
  assert(masked.effects[0].suppressed);
  const back=link(masked,{...mask,kind:'restore',revision:masked.revision},none);
  eq(back.effects,n.effects);
  const gone=link(n,{kind:'dispel',actor:q.actor,revision:n.revision,reviewed:true,target,rank,mod:4},none);
  eq(gone.effects.length,n.effects.length-1);
  const pool='slot-'+q.rank;
  return {actor:q.actor,rank:q.rank,id:q.id,action:f.s.turn.actions-n.turn.actions,
    debit:f.s.casters[q.actor].pools[pool].remaining-n.casters[q.actor].pools[pool].remaining,
    rolls:n.last.rolls.map(r=>r.value),dispelled:gone.lastDispel.results[0].ended,
    links:n.effects.filter(e=>e.spell===q.id).length,restored:hash(r.rec),...extras};
}
function engineQuote({s,q,engine}){return engine.quote(s,q)}
function test(actor,rank){
  const f=fixture(actor,h.id,rank),{s,q,other}=f;
  for(let i=0;i<rank;i++){
    const key='guest-'+i;
    const position=p(i,1);
    s.places.room.cells.push(position);
    s.units[key]={...cold(s.units[other]),position};
  }
  q.targets=[other,...Object.keys(s.units).filter(k=>k.startsWith('guest-'))];
  reject(f);q.targets.pop();
  s.units[other].willing=false;reject(f);s.units[other].willing=true;
  s.units[other].hidden=true;reject(f);s.units[other].hidden=false;
  s.units[other].position=p(7,0);reject(f);s.units[other].position=p(1,0);
  s.casters[other]=profile({edition:library.edition,actor:other,cls:'warlock',level:5,mods:{cha:3}},{pact:2});
  const r=pay(f),n=r.next;
  eq(n.effects.length,rank);eq(n.last.rolls,[]);assert(!current(n,actor));
  assert(!Conditions.traits(n,other).canAct&&!Conditions.traits(n,other).canMove);
  const wake=event(n,other,'damage',actor,{target:other,amount:1});
  assert.throws(()=>h.wake(n,{...wake,amount:0}));
  const woke=replay(n,t=>h.wake(t,wake));
  assert(!h.sleeping(woke,other)&&h.sleeping(woke,'guest-0'));
  assert.throws(()=>h.wake(woke,wake));
  const helper=change(n,actor),shake=event(helper,actor,'shake',actor,{target:other,clear:true});
  assert.throws(()=>h.wake(helper,{...shake,clear:false}));
  const shaken=h.wake(helper,shake);eq(shaken.turn.actions,0);assert(!h.sleeping(shaken,other));
  const near=advance(n,599);
  assert(h.sleeping(near,other)&&!near.catnapRests);
  const done=event(near,actor,'complete',actor,{durationReviewed:true,until:700,uninterrupted:q.targets});
  assert.throws(()=>h.complete(near,{...done,until:699}));
  const complete=replay(near,t=>h.complete(t,done));
  eq(complete.clock,700);eq(complete.casters[other].pools.pact.remaining,2);
  assert(!h.sleeping(complete,other)&&h.immune(complete,other));
  assert.throws(()=>h.complete(complete,done));
  const later=advance(complete,28800);
  const rested=h.rested(later,event(later,other,'long-rest',actor,{complete:true,finished:later.clock}));
  assert(!h.immune(rested,other)&&h.immune(rested,'guest-0'));
  return report(f,r,{recipients:rank,shortRest:hash(complete)});
}
module.exports={fixture,pay,none,cold,hash,p,scene,assert,eq,reject,event,change,replay,dismiss,advance,
  Conditions,countered,report,test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const tests=all?[test,...['hypnotic-pattern','fear','enemies-abound','incite-greed','fast-friends']
    .map(id=>require('./'+id+'.cjs').test)]:[test];
  const out=tests.flatMap(run=>(all?['hero','ally']:['hero']).flatMap(actor=>
    (all?[3,4,5,6,7]:[3]).map(rank=>run(actor,rank))));
  console.log(JSON.stringify(out,null,2));
}
