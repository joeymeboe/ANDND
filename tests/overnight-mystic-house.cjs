'use strict';
// Native gameplay through an empty, owner-only SQLite directory. Use
// synthetic characters and only the registered local development route.
const {stage}=require('../campaign/mystic/host-stage.cjs');
const {route,regroup}=require('./overnight-mystic-house-route.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const first=stage(),K=first.C.house43.creator;
const w=K.defaults('wizard');w.picks['gear-pack']=['explorer'];
const draft=K.party(K.adjust(w),first.starter());
const pilot=route(first,draft);
regroup(pilot);
const {play,seed,history}=pilot.s().play;
const width=320;
const dir=mkdtempSync(join(tmpdir(),'andnd-mystic-'));
let db,view,i=0;
function read(){
  const j=open(dir);
  try{return j.read(play).snapshot}finally{j.close()}
}
function send(q){
  view=db.handle({play,width,...q});
  return view;
}
const choose=(choice,extra={})=>({op:'choose',choice,stamp:view.stamp,
  operation:(++i).toString(16).padStart(32,'0'),...extra});
function pick(verb){
  const a=view.actions.find(x=>x.verb===verb);
  assert.ok(a,'Missing '+verb);
  return a.id;
}
function mend(){
  const a=view.actions.find(x=>x.verb==='ability'&&x.label.startsWith('Mend Wounds')&&x.label.includes('1 psi'));
  assert.ok(a,'No earned care offer');
  return a.id;
}
const left=()=>view.sheet.counters.find(x=>x.id==='psi').left;
function cold(){
  const prior=view;
  db.close();db=stage().open(dir);
  send({op:'resume'});
  assert.equal(view.stamp,prior.stamp);assert.deepEqual(view.sheet.counters,prior.sheet.counters);
  assert.deepEqual(view.actions.map(x=>x.id),prior.actions.map(x=>x.id));
}
try{
  db=stage({fixtureSeed:seed}).open(dir);
  for(const change of [{level:3},{source:'fixture'},{picks:{...draft.ally.picks,'mystic-order':['blade']}},
    {picks:{...draft.ally.picks,'mystic-disciplines':['psychic-assault']}}]){
    assert.throws(()=>send({op:'new',draft:{...draft,ally:{...draft.ally,...change}}}));
  }
  send({op:'new',draft});
  for(const step of history)send(choose(step.id));
  const before=read(),s=before.state.play;
  assert.equal(before.head,pilot.d.head(pilot.s()));
  assert(s.members.hero.steps>0&&s.members.ally.steps>0&&s.sheets.hero.hp>0);
  assert.equal(view.actor,'ally');assert.equal(left(),4);
  const advance=pick('advance');
  const a=s.sheets.ally;
  const picks=first.C.house43.level(a,2).picks;
  for(const forged of [{level:4,picks},{level:2,picks,source:'fixture'},
    {level:2,picks:{...picks,'mystic-from':['psionic-restoration'],'mystic-to':['psychic-assault']}}]){
    assert.throws(()=>send(choose(advance,{advance:forged})));
  }
  assert.throws(()=>send(choose(mend(),{cost:0})));
  send(choose(mend()));assert(view.pending);assert.equal(left(),4);
  send(choose(pick('cancel')));assert.equal(left(),4);
  send(choose(mend()));
  assert(view.pending&&view.actions.some(x=>x.verb==='confirm'&&x.label.includes('1 psi')));
  assert.equal(read().state.play.dice,s.dice);
  const cmd=choose(pick('confirm'));
  send(cmd);assert.equal(left(),3);
  assert.throws(()=>send(cmd));
  const after=read(),t=after.state.play;
  assert.equal(t.clock,s.clock+6);assert.equal(t.dice,s.dice+1);
  const rows=after.effects.events.filter(e=>e.cause==='personal.mend-wounds');
  assert.equal(rows.length,1);
  const data=rows[0].data;
  assert.equal(data.actor,'ally');assert.equal(data.target,'hero');assert.equal(data.amount,1);
  assert.equal(data.healed,t.sheets.hero.hp-s.sheets.hero.hp);
  assert(data.healed>0);assert.equal(data.rolls.length,1);
  cold();assert.equal(left(),3);
  send(choose(pick('advance'),{advance:{level:2,picks}}));
  assert.equal(left(),5);
  cold();
  const last=read();
  assert.equal(last.effects.actors.ally.level,2);
  assert.equal(last.effects.actors.hero.level,1);
  assert.equal(last.state.play.sheets.ally.resources.psi,5);
  const forged=structuredClone(last.state);
  forged.play.sheets.ally.resources.psi++;
  assert.throws(()=>first.dm.restore(forged,last.head));
  console.log('PASS · native travel, earned wound, offer/cancel/confirm, one healing event, two SQLite restarts, level 2 and forged choices refused');
}finally{
  db?.close();
  rmSync(dir,{force:true,recursive:true});
}
