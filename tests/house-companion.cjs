'use strict';
// Disposable party and legal reader choices only. The previous release
// supplies code for replay, never a player's bookmark, journal or account.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const old=require('../private/zerotier44/release107a/campaign/dm-house43.cjs').open();
const dm=require('../campaign/dm-house43.cjs').open();
// Follow the opening route from movement-history. Both travelers can see
// without a shared light when their roles reverse or they split up.
const elf=(cls,name)=>K.adjust({...K.defaults(cls),origin:'Elf',name});
const input={play:'e'.repeat(32),seed:42,partyBuild:K.party(elf('fighter','Finn'),elf('wizard','Tess'))};
const active=s=>s.play.members[s.play.actor];
const start=dm.start(input),outside=active(start).place;
const actions=(reader,s)=>reader.scene(s).actions;
function choose(reader,s,verb,pick=()=>true){
  const a=actions(reader,s).find(a=>a.verb===verb&&pick(a));
  assert(a,'Missing '+verb+' at decision '+s.play.revision);
  assert(reader.view(s).actions.some(v=>v.verb===verb&&v.id===a.id));
  return reader.choose(s,{head:reader.head(s),id:a.id});
}
function cross(reader,s,pick=a=>a.destination!==outside){
  const first=choose(reader,s,'go',pick);
  const arrived=first.play.pending?choose(reader,first,'confirm'):first;
  assert.notEqual(active(arrived).place,active(s).place);
  return arrived;
}
function replay(reader,s){
  const head=reader.head(s);
  const restored=dm.restore(JSON.parse(JSON.stringify(s)),head);
  assert.equal(dm.head(restored),head);
  assert(same(restored,s),'Replay changed the committed state');
  return restored;
}

// Old grouped walks never pulled the second actor into the vacated cell.
// The pre-update group decision may also still be queued on an old phone.
const oldStart=old.start(input);
assert.equal(old.head(oldStart),dm.head(start));
const group=old.view(oldStart).actions.find(a=>a.verb==='group');
assert(dm.view(start).actions.some(a=>a.id===group.id));
const paired=choose(old,oldStart,'group');
assert.equal(dm.head(dm.choose(start,{id:group.id,head:dm.head(start)})),old.head(paired));
let legacy=cross(old,paired);
if(!actions(old,legacy).some(a=>a.verb==='step'))legacy=cross(old,legacy);
const prior=choose(old,legacy,'step');
assert.deepEqual(prior.play.members.ally.position,legacy.play.members.ally.position);
assert.equal(Object.hasOwn(replay(old,prior).play,'following'),false);

// Leave the second character outside, then summon them in one decision.
let s=cross(dm,start);
assert.equal(s.play.members.ally.place,outside);
const entered=active(s),revision=s.play.revision,crossings=s.play.crossings;
s=choose(dm,s,'follow');
assert.equal(s.play.pending,null);
assert.equal(s.play.revision,revision+1);
assert.equal(s.play.crossings,crossings);
assert.equal(s.play.grouped,true);
assert.equal(s.play.following,true);
assert.deepEqual(active(s).position,entered.position);
assert.equal(s.play.members.ally.place,entered.place);
const buddy=s.play.members.ally.position;
assert(buddy&&!same(buddy,entered.position));
assert(dm.walkGraph(s).cells.some(c=>same(c.at,buddy)));
s=choose(dm,s,'step',a=>same(a.target,buddy));
assert.deepEqual(active(s).position,buddy);
assert.deepEqual(s.play.members.ally.position,entered.position);
s=choose(dm,s,'switch');
assert.equal(s.play.actor,'ally');
const lead=active(s).position;
s=choose(dm,s,'step');
assert.deepEqual(s.play.members.hero.position,lead);
assert(!same(active(s).position,lead));

// Continue inward through the same doorway, with the new leader in front.
s=replay(dm,cross(dm,s));
assert.equal(s.play.actor,'ally');
assert.equal(s.play.following,true);
assert.equal(s.play.grouped,true);
assert.equal(s.play.members.hero.place,active(s).place);
const parked=s.play.members.hero;
s=choose(dm,s,'stay');
assert.equal(s.play.pending,null);
assert.equal(s.play.grouped,false);
assert.equal(Object.hasOwn(s.play,'following'),false);
function stayed(state){
  const hero=state.play.members.hero;
  assert.equal(hero.place,parked.place);
  assert.deepEqual(hero.position,parked.position);
}
stayed(s);
assert(!actions(dm,s).some(a=>a.verb==='step'&&same(a.target,parked.position)));
s=choose(dm,s,'step');
stayed(s);
s=replay(dm,cross(dm,s));
stayed(s);
assert.notEqual(active(s).place,parked.place);
assert(dm.view(s).actions.some(a=>a.verb==='follow'));
console.log('PASS legacy group and step replay, remote join, swap, trail, switch, shared passage and stationary companion');
