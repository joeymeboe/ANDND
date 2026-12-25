'use strict';
// Paid public cast fixtures. Enter through the measured World dispatcher,
// never a spell's own step function or an injected effect record.
const Motion=require('../../campaign/spell-world/motion.cjs');
const {begin}=require('../../campaign/spell-world/stride.cjs');
const Wind=require('../../campaign/spell-levels/7/whirlwind.cjs');
const Mischief=require('../../campaign/spell-levels/2/nathairs-mischief.cjs');
const Cage=require('../../campaign/spell-levels/7/forcecage.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {fixture,turn}=require('../spell-levels/3/wall-of-sand.cjs');
const {scene:room}=require('./authority.cjs');
const {site,add,assert,point,cold,sha}=require('../dm-spell-ceremony.cjs');
const {scene,absent,Links,Conditions}=require('../dm-spell-agents.cjs');
const eq=assert.deepEqual;
function board(rule,actor,offer){
  const f=site(rule,actor,rule.level,'board');
  f.engine=create(library,scene,[rule]);
  Object.assign(f.s,{turnNo:1,areas:{}});
  Object.assign(f.a,{contactFree:true,...offer});
  for(const u of Object.values(f.s.units)){
    u.remaining=30;
    Object.assign(u.saves,{dex:0,wis:0});
  }
  return f;
}
function cast({engine,s,q},draw=absent){
  const approval=engine.quote(s,q),next=engine.commit(s,q,approval,null,draw),pool='slot-'+q.rank;
  eq(next.casters[q.actor].pools[pool].remaining,s.casters[q.actor].pools[pool].remaining-1);
  eq(next.last.local.id,q.id);
  return cold(next);
}
function walk(s,to,draw=absent){
  const cmd={actor:s.turn.active,revision:s.revision,turn:s.turnNo,stamp:s.sceneStamp,
    kind:'walk',reviewed:true,voluntary:true,feet:5,to};
  return Motion.leg(s,cmd,{scene:s.context==='room'?room:scene},draw);
}
function whirlwind(){
  const f=fixture(Wind,'hero',7,{levelGround:true,clearance:true,contactFree:true,center:point(5)},12,1);
  const {s,other}=f;
  for(const u of Object.values(s.units)){u.size='medium';u.saves.str=0}
  s.units[other].position=point(2);s.units.watcher.position=point(9);
  const paid=cast(f);
  eq(paid.last.events,[]);
  const mover=begin(turn(paid,other),other,30),before=cold(mover);
  const {world,events}=walk(mover,point(3),d=>d===6?2:1);
  eq(mover,before);eq(events.length,1);
  const [event]=events;
  eq(event.id,other);eq(event.rolls.map(r=>r.sides),[...Array(10).fill(6),20,20]);
  eq(event.save.passes,false);eq(event.strength.passes,false);
  eq(world.units[other].position,point(3));eq(world.units[other].hp,80);
  eq(world.effects.find(r=>r.surface).surface.entered[other],world.turnNo);
  eq(world.stride.spent,5);eq(world.units[other].remaining,0);
  assert(!Conditions.traits(world,other).canMove);
  assert.throws(()=>walk(cold(world),point(2)),/Unavailable spell ruling|Unavailable walking allowance/);
  return {id:Wind.id,damage:20,spent:5,restrained:true,digest:sha(world)};
}
function mischief(){
  const f=board(Mischief,'ally',{center:point(3),volumeReviewed:true});
  const paid=cast(f,d=>{eq(d,4);return 4}),{actor}=f;
  assert(Mischief.difficult(paid,'room',point(1)));
  const {world,events}=walk(begin(paid,actor,30),point(1));
  eq(events,[]);eq(world.units[actor].position,point(1));
  eq(world.units[actor].remaining,20);eq(world.stride.spent,10);eq(world.areas,{});
  const out=walk(cold(world),point(0)).world;
  eq(out.units[actor].remaining,15);eq(out.stride.spent,15);eq(out.areas,{});
  return {id:Mischief.id,roll:4,entryFeet:10,exitFeet:5,digest:sha(out)};
}
function forcecage(){
  const f=board(Cage,'hero',{origin:point(7),shape:'box',feet:5,surveyed:true,pushes:[]});
  add(f,'ruby-dust',150000);
  const paid=cast(f),{other}=f;
  eq(paid.last.events[0].trapped,[other]);
  const trapped=turn(paid,other),before=cold(trapped);
  assert.throws(()=>walk(trapped,point(6)),/Invalid spell movement/);
  eq(trapped,before);eq(trapped.walls,{});eq(trapped.units[other].remaining,30);
  const masked=Links.event(trapped,{kind:'suppress',source:trapped.effects[0],revision:trapped.revision,
    by:'field',until:trapped.clock+6,reviewed:true},absent);
  const through=walk(masked,point(6)).world;
  eq(through.units[other].position,point(6));eq(through.walls,{});
  assert.throws(()=>walk(Links.advance(masked,6),point(6)),/Invalid spell movement/);
  const {world,events}=walk(Links.advance(trapped,3600),point(6));
  eq(events,[]);eq(world.units[other].position,point(6));eq(world.units[other].remaining,25);eq(world.walls,{});
  return {id:Cage.id,blocked:true,suppressionRestored:true,afterExpiryFeet:5,digest:sha(world)};
}
console.log(JSON.stringify([whirlwind(),mischief(),forcecage()],null,2));
