'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {room,cast,cold}=require('../../spell-engine/cantrips.cjs');
const {fixture,none}=require('../../spell-world/authority.cjs');
const {p}=require('../../spell-world/travel.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {funding}=require('../../../campaign/spell-access.cjs');
const h=require('../../../campaign/spell-levels/0/lightning-lure.cjs');
const fail=[[20,1]],full=[...fail,[8,2],[8,5],[8,8]];
function setup(actor,start=3,pull=10,counter=false){
  const f=counter?fixture(actor,h.id,0,{build:h.handler,counter:true}):room(h,actor);
  const {q,s,a,other}=f;
  q.mode='cantrip';
  const u=s.units[other];u.position=p(start,0);u.saves.str=2;
  s.casters[actor].components.freeHands=0;
  const path=Array.from({length:pull/5},(_,i)=>p(start-i-1,0));
  Object.assign(a,{complete:true,pathsReviewed:true,orderReviewed:true,pull,paths:{[other]:path}});
  delete a.subject;delete a.touch;
  return f;
}
function primary(actor){
  const f=setup(actor),{q,s,other,engine}=f,t=s.units[other];
  assert(funding(s.casters[actor],h.id).some(g=>g.mode==='cantrip'&&g.rank===0&&g.pool===null));
  eq(s.casters[actor].characterLevel,13);
  s.units.pack={kind:'object',occupies:false,heldBy:other,position:p(3,0),place:'room'};
  const initial=cold(s),quote=engine.quote(s,q);
  assert(!JSON.stringify(quote).includes('paths'));
  const next=cast(f,full),[e]=next.last.events;
  eq(s,initial);eq(e.save.mod,2);eq(e.pulled,10);eq(e.part.type,'lightning');
  eq(e.part.values,[2,5,8]);eq(e.delta.damage,15);
  eq(next.units[other].hp,30);eq(next.units[other].position,p(1,0));eq(next.units.pack.position,p(1,0));
  eq(next.units[other].remaining,t.remaining);eq(next.turn.reactions,s.turn.reactions);
  return {id:h.id,actor,level:s.casters[actor].characterLevel,rank:q.rank,action:s.turn.actions-next.turn.actions,
    slot:quote.pool,pull:e.pulled,damage:e.delta.damage,restored:hash(next)};
}
function controls(actor){
  const f=setup(actor),{s,q,a,other,engine}=f;
  const reject=()=>assert.throws(()=>engine.quote(s,q)),u=s.units[other];
  u.hidden=true;reject();delete u.hidden;
  u.position=p(4,0);reject();u.position=p(3,0);
  s.blocked=3;reject();delete s.blocked;
  s.casters[actor].components.canSpeak=false;reject();s.casters[actor].components.canSpeak=true;
  s.pendingContacts=[{}];reject();delete s.pendingContacts;
  a.pull=15;reject();a.pull=10;
  a.pathsReviewed=false;reject();a.pathsReviewed=true;
  const quote=engine.quote(s,q);
  for(const stale of ['obstacle','position','revision']){
    const changed=cold(s);
    if(stale==='obstacle')changed.units.watcher.position=p(2,0);
    if(stale==='position')changed.units[other].position=p(2,0);
    if(stale==='revision')changed.revision++;
    assert.throws(()=>engine.commit(changed,q,quote,null,()=>1));
  }
  a.pull=5;a.paths[other].pop();
  assert.throws(()=>engine.commit(s,q,quote,null,()=>1));
  const short=cast(f,fail);
  eq(short.units[other].position,p(2,0));eq(short.units[other].hp,45);
  const blocked=setup(actor);
  blocked.s.units.watcher.position=p(2,0);
  const stop=cast(blocked,fail);eq(stop.units,blocked.s.units);
  const partial=setup(actor);
  partial.s.places.room.links.find(edge=>edge.from.q===2&&edge.to.q===1).walk=false;
  const halfway=cast(partial,fail);
  eq(halfway.last.events[0].pulled,5);eq(halfway.units[other].hp,45);
  const near=setup(actor,2,10),bump=cast(near,full);
  eq(bump.last.events[0].pulled,5);eq(bump.units[other].position,p(1,0));eq(bump.units[other].hp,30);
  const close=setup(actor,1,0),still=cast(close,full);
  eq(still.last.events[0].pulled,0);eq(still.units[other].position,p(1,0));eq(still.units[other].hp,30);
  const success=cast(close,[[20,20]]);
  eq(success.units,close.s.units);assert(!success.last.events[0].delta);
  const far=setup(actor,2,0);eq(cast(far,fail).units,far.s.units);
  // A bend can reduce distance on both legs while violating a straight ray.
  const bend=setup(actor),site=bend.s.places.room,mid=p(2,1);
  site.cells.push(mid);site.links.push(...[[p(3,0),mid],[mid,p(1,0)]].map(([from,to])=>
    ({from,to,walk:true,spread:true,feet:5})));
  bend.a.paths[other][0]=mid;
  assert.throws(()=>bend.engine.quote(bend.s,bend.q));
  return {short:hash(short),blocked:hash(stop),partial:hash(halfway),arrival:hash(bump),zero:hash(still),save:hash(success)};
}
function respond(actor,kind){
  const {s,q,other,engine,journal}=setup(actor,3,10,true);
  const reader=journal(),quote=engine.quote(s,q);
  const rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  assert(rec.state.interrupt);eq(rec.state.units,s.units);
  const command=engine.offers(rec.state).find(x=>x.kind===kind&&(kind==='pass'||x.approval.rank===3));
  const reply=reader.append(cold(rec),{kind:'respond',command},(sides,i)=>{
    eq(sides,full[i][0]);return full[i][1];
  });
  const n=reader.restore(cold(reply));eq(n,reply.state);
  eq(n.casters[actor],s.casters[actor]);eq(n.turn.actions,0);
  if(kind==='counter'){assert(n.last.countered);eq(n.units,s.units)}
  else eq(n.units[other].position,p(1,0));
  return hash(reply);
}
function test(actor){
  return {...primary(actor),...controls(actor),counter:respond(actor,'counter'),pass:respond(actor,'pass')};
}
module.exports={test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const scale=[1,4,5,10,11,16,17,20].map(level=>[level,h.count(level)]);
  eq(scale.map(x=>x[1]),[1,1,2,2,3,3,4,4]);
  console.log(JSON.stringify({scale,cases:all?['hero','ally'].map(test):[primary('hero')]},null,2));
}
