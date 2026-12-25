'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('./travel.cjs');
const {pilot,library}=require('../spell-engine/pilot.cjs');
const {scene,grant,none}=require('./authority.cjs');
const {hash}=require('./knowledge.cjs');
const {begin}=require('../../campaign/spell-world/stride.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const {leg,compel}=require('../../campaign/spell-world/motion.cjs');
const C=require('../../campaign/spell-levels/4/compulsion.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const timing=require('../../game/spell-timing.js');
function origin(actor){
  const {s:world,other}=setup(actor,C.id,4);
  const {state,choice}=pilot(actor);
  const s={...state,...world,effects:[],context:'room',turnNo:1,areas:{}};
  for(const u of Object.values(s.units))Object.assign(u,{maxHp:15,grounded:true,
    type:'humanoid',conditions:[],conditionImmunities:[],saves:{wis:0}});
  s.units.watcher.position=p(10,0);
  const host={scene,review:b=>({revision:b.revision,reviewed:true,complete:true,deadly:false,reactionsSettled:true}),
    terrain:()=>({enemy:true,ground:true})};
  return {s,other,host,choice};
}
const cmd=(s,actor,kind)=>({actor,kind,stamp:s.sceneStamp,turn:s.turnNo,revision:s.revision,reviewed:true});
function command(actor){
  const {s,other,host,choice}=origin(actor);
  s.casters[actor]=grant(actor,C.id);
  s.compulsionHearing={revision:s.revision,stamp:s.sceneStamp,actor,heardBy:[other],reviewed:true};
  const engine=create(library,scene,[C]),q={...choice,actor,id:C.id,rank:4,targets:[other],revision:s.revision};
  const n=engine.commit(s,q,engine.quote(s,q),null,()=>1);
  const order=C.designate(n,{...cmd(n,actor,'designate'),direction:{q:1,r:0},instance:n.revision,nextTurns:{[other]:2}});
  order.turn=timing.next(order.turn,other);order.turnNo=2;
  order.areas.mud=area([p(2,0)],{difficult:true});
  const b=begin(order,other,15);
  const move=(st,h=host)=>compel(st,cmd(st,other,'move'),h,none).world;
  const end=(st,attempt,h=host)=>compel(st,{...cmd(st,other,'end-turn'),attempt},h,()=>20);
  const hazard={...host,review:x=>({...host.review(x),deadly:true})};
  assert.throws(()=>end(b,true));assert.throws(()=>move(b,hazard));assert.throws(()=>end(b,true,hazard));
  assert.deepEqual(end(b,false,hazard).receipt,{feet:0,cost:0});
  const wait={...host,review:x=>({...host.review(x),reactionsSettled:false})};
  assert.throws(()=>move(b,wait));assert.throws(()=>end(b,false,wait));
  const moved=move(b);
  assert.equal(moved.units[other].remaining,5);assert.equal(moved.turn.actions,1);
  const block=cold(moved);block.units.watcher.position=p(3,0);
  assert.deepEqual(end(block,false).receipt,{feet:5,cost:10});
  const last=move(cold(moved)),r=end(last,true);
  assert.deepEqual(r.receipt,{feet:10,cost:15});assert.equal(r.world.effects.length,0);
  assert.equal(last.units[other].position.q,3);assert.throws(()=>end(r.world,true));
  assert.deepEqual(r,end(move(move(b)),true));assert.equal(end(last,false).world.effects.length,1);
  return hash(r);
}
function zones(actor){
  const {s,other,host}=origin(actor);
  s.units[actor].position=p(4,0);
  const src={spell:'antilife-shell',caster:actor,target:actor,instance:2,rank:5,start:100,until:160,concentration:true};
  s.effects.push(src);
  s.turn=timing.next(s.turn,other);
  const walk=(st,k,to,kind='walk',context=host)=>leg(cold(st),
    {...cmd(st,k,kind),feet:5,to:p(to,0)},context,none);
  const b=begin(s,other,30);
  assert.throws(()=>walk(b,other,2));
  const forced=walk(b,other,2,'forced');
  assert.equal(forced.world.units[other].position.q,1);assert.equal(forced.events[0].reason,'stopped');
  const undead=cold(b);undead.units[other].type='undead';assert.equal(walk(undead,other,2).world.units[other].remaining,25);
  const out=cold(s);out.turn=timing.next(out.turn,actor);
  const sweep=walk(begin(out,actor,30),actor,3);
  assert.equal(sweep.world.effects.length,0);assert.equal(sweep.world.units[other].position.q,1);
  assert.equal(sweep.events[0].reason,'shell-ended');assert(!sweep.world.pendingContacts);
  const tree=cold(b);Object.assign(tree.effects[0],{spell:'guardian-of-nature',rank:4,form:'great-tree'});
  const slow=walk(tree,other,2).world;
  assert.equal(slow.units[other].remaining,20);assert.deepEqual(slow.areas,{});
  tree.areas.mud=area([p(2,0)],{difficult:true});
  assert.equal(walk(tree,other,2).world.units[other].remaining,20);
  delete tree.areas.mud;
  assert.equal(walk(tree,other,2,'walk',{...host,terrain:()=>({enemy:false,ground:true})}).world.units[other].remaining,25);
  tree.units[actor].position=p(6,0);assert.equal(walk(tree,other,2).world.units[other].remaining,25);
  const back=cold(slow);back.turnNo=0;assert.throws(()=>walk(back,other,3));
  return hash([slow,sweep,forced]);
}
console.log(JSON.stringify(['hero','ally'].map(actor=>({actor,compulsion:command(actor),moving:zones(actor)}))));
