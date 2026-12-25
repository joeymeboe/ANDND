// The lost-carrier route uses the exact public commands of the autoplay suite.
// No crafted hit points or fabricated deaths are used to obtain a result.
'use strict';
const assert=require('node:assert/strict');
const {journey,synthetic}=require('../campaign/autoplay-linked.cjs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,disk}=require('./area-lib.cjs');
let before,during,resolved,returned;
const run=journey(13,{fallenCarrier:true,observe(slot,action){
  if(slot.board?.actors.ally.dead&&slot.board.battle)during=slot;
  if(P.lossReady(slot.board)&&!resolved)resolved=slot;
  if(!resolved)before=slot;
  if(action.kind==='return')returned=slot;
}});
const {area,board}=returned;
assert(during&&resolved&&returned);
assert(during.board.battle&&during.board.actors.ally.dead);
assert(!during.play.lostAlly);
assert.equal(before.board.revision+1,resolved.board.revision);
assert.equal(resolved.play.lostAlly,true);
assert.equal(resolved.board.itemOwner,'hero');
assert.equal(resolved.play.history.at(-1).action.verb,'loss');
assert.equal(resolved.play.history.at(-1).action.revision,resolved.board.revision);
assert.equal(run.slot.play.ending,'market');
assert.equal(run.slot.play.history.filter(h=>h.action.verb==='loss').length,1);
console.log('PASS a legal loss at resolved command '+resolved.board.revision+' survives to the ending, never awarded mid-turn');

// The reader may still have the companion selected when the expedition begins.
const act=(s,action)=>P.step(area,s,P.request(area,s,typeof action==='string'?{verb:action}:action));
let prior=P.create(area,{play:'0123456789abcdef01234567',seed:13,rng:2});
for(const action of ['group','switch',{verb:'take',id:'key'},{verb:'show',id:'show-key'},
  {verb:'consult',text:'I promise Ivo I will return.'},'confirm'])prior=act(prior,action);
assert.equal(prior.actor,'ally');
assert.equal(prior.owners.key,'ally');
const loss={verb:'loss',revision:resolved.board.revision};
const cmd=P.request(area,prior,loss);
const after=P.step(area,prior,cmd,board);
assert.equal(after.actor,'hero');
assert.equal(after.grouped,false);
assert.equal(after.owners.key,'hero');
assert.equal(after.lostAlly,true);
assert.deepEqual(after.known,prior.known);
assert.deepEqual(after.memory,prior.memory);
assert.equal(after.known.ally.includes('bypass'),true);
assert.deepEqual(after.known.hero,[]);
assert.deepEqual(after.history.at(-1).audience,['hero']);
assert.equal(P.step(area,after,cmd,board),after);
const v=P.view(area,after);
assert.equal(v.together,false);
assert.equal(v.other,null);
assert.deepEqual(v.bag,['Old iron key']);
assert(!v.actions.some(x=>x.verb==='give'));
assert.deepEqual(P.options(area,after,'ally'),[]);
assert.doesNotMatch(JSON.stringify(v),/promise|cottage|spillway/);
const answer=act(after,{verb:'consult',text:'What did I promise Ivo?'});
assert.match(answer.history.at(-1).line,/no matching exchange/);
const told=act(after,{verb:'talk',id:'ivo'});
assert.doesNotMatch(told.history.at(-1).line,/I trust you|hold the plank/);
for(const x of ['group','switch',{verb:'give',id:'key'},{verb:'report',fact:'briefed'}])assert.throws(()=>act(told,x));
for(const verb of ['ask','consult']){
  for(const text of ['I tell Rowan about the quay.', 'I give Rowan the key.', 'I talk to Rowan.']){
    const result=act(after,{verb,text});
    assert.equal(result.pending,null);
    assert.deepEqual(result.memory,after.memory);
  }
}
assert.equal(act(after,{verb:'consult',text:'I tell Ivo about Rowan.'}).pending.action.id,'ivo');
console.log('PASS hero selected, only the item transfers, private words and discoveries stay separate, lost companion controls refused');

// Replay the exact result through the store, cold read, fork and last decision.
let slot=V.advanceBoard({...before,play:prior},resolved.board);
assert.equal(slot.play.lostAlly,true);
for(const command of board.history.slice(resolved.board.revision))
  slot=V.advanceBoard(slot,S.step(area.encounter.map,slot.board,command));
assert.equal(slot.play.cleared,true);
assert.deepEqual(slot.play.known.hero,['power-restored']);
assert.deepEqual(slot.play.known.ally,['bypass']);
const storage=disk(),vault=V.open(storage);
vault.commit(V.add(vault.data,slot));
const reopened=V.open(storage).current;
assert.deepEqual(reopened,slot);
assert(V.fork(reopened).play.lostAlly);
assert.doesNotMatch(act(slot.play,{verb:'talk',id:'ivo'}).history.at(-1).line,/kept your word|cottage/);
const finish=s=>act(act(s,{verb:'finish',id:'spillway'}),'confirm');
assert.throws(()=>finish(slot.play));
assert.equal(finish(act(slot.play,{verb:'show',id:'show-key'})).ending,'spillway');
console.log('PASS cold restore and fork retain the loss, no inherited trust, transferred key still allows the optional ending');

const claim=(s,revision,candidate=board)=>P.step(area,s,P.request(area,s,{verb:'loss',revision}),candidate);
assert.throws(()=>claim(prior,during.board.revision));
assert.throws(()=>claim(prior,board.revision));
assert.throws(()=>claim(after,loss.revision));
assert.throws(()=>claim(act(prior,{verb:'consult',text:'I promise Ivo I will return.'}),loss.revision));
assert.throws(()=>claim({...prior,seed:17},loss.revision));
const changed=A.copy(board);
changed.actors.ally.dead=false;
assert.throws(()=>claim(prior,loss.revision,changed));
assert.throws(()=>P.step(area,prior,P.request(area,prior,{verb:'victory',revision:board.revision}),board));
const old=synthetic(),legacy=P.create(old,{play:'test',seed:13,rng:2});
assert.throws(()=>P.step(old,legacy,P.request(old,legacy,loss),board));
assert(!('lostAlly' in legacy));
assert(!('lostCompanion' in P.view(old,legacy)));
console.log('PASS early, late, duplicate, pending, mismatched, edited, omitted and legacy claims rejected');
