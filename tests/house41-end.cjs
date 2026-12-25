// Verify both terminal branches from isolated Android fixture journals.
// Check cancellation without appending a decision to either reference.
'use strict';
const {DatabaseSync}=require('node:sqlite');
const assert=require('node:assert/strict');
const {route}=require('./house41-routes.cjs');
const dm=require('../private/zerotier44/release98a/campaign/dm-house43.cjs').open();
const forks=[];
for(const name of ['A','B']){
  const plan=route(name),directory=name==='A'?'A-android-a':'B-android-b';
  const db=new DatabaseSync('private/death-house-playthrough/r1/runs/'+directory+'/journal/sessions.sqlite3',{readOnly:true});
  const {state,head,draft}=JSON.parse(db.prepare('select body from plays where id=?').get(plan.play).body);
  db.close();
  const final=dm.restore(state,head),last=dm.view(final);
  assert(last.outcome&&!last.pending&&!last.actions.length);
  const start=state.play;
  let now=dm.start({play:plan.play,seed:plan.seed,partyBuild:draft,creationRules:start.creationRules});
  const decision=plan.commands.find(c=>c.milestone==='pending').expected.revision;
  for(let i=0;i<decision;i++)now=dm.choose(now,{head:dm.head(now),...start.history[i]});
  const v=dm.view(now);
  assert(v.pending&&!v.outcome);
  const cancel=v.actions.find(a=>a.verb==='cancel');
  const cancelled=dm.choose(now,{head:dm.head(now),id:cancel.id});
  assert(!dm.view(cancelled).pending&&!dm.view(cancelled).outcome);
  for(const key of ['dice','clock','sheets','awards','world'])assert.deepEqual(cancelled.play[key],now.play[key],key);
  const committed=dm.choose(now,{head:dm.head(now),...start.history[decision]});
  assert(!dm.view(committed).pending);
  forks.push(final.play.world);
  console.log(name,'cancel retains resources and world, committed ending restores with zero onward actions');
}
assert.notDeepEqual(forks[0],forks[1]);
console.log('PASS different persisted consequences');
