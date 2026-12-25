'use strict';
const assert=require('node:assert/strict');
const {ready,none,p,cold,scene,Links}=require('./protection-from-poison.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const Timing=require('../../../game/spell-timing.js');
const h=require('../../../campaign/spell-levels/2/healing-spirit.cjs');
function bonus({s,q,handlers},view=scene){
  const reader=segment(library,view,s,handlers),engine=create(library,view,handlers);
  assert.throws(()=>engine.quote(s,{...q,decision:'other'}));
  const quote=engine.quote(s,q),saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  const n=reader.restore(cold(saved));
  assert.deepEqual(n,saved.state);assert.deepEqual(n.last.rolls,[]);
  assert.equal(n.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining-1);
  assert.equal(n.turn.bonus,false);assert.equal(n.turn.actions,1);
  return n;
}
const next=(n,k)=>({...n,turn:Timing.next(n.turn,k),turnNo:n.turnNo+1,revision:n.revision+1});
if(require.main===module){
  const f=ready(h,3,null,'hero',[]),{s,q,a}=f;
  q.point=p(2,0);a.center=q.point;a.volumeReviewed=true;
  Object.assign(s.units.ally,{hp:1,remaining:20});
  const n=bonus(f);
  assert.equal(n.effects[0].remaining,5);
  const request=(t,actor,kind)=>({actor,kind,reviewed:true,revision:t.revision,
    instance:n.revision,turn:t.turnNo,stamp:t.sceneStamp});
  const walk=(t,x,heal)=>h.step(t,{...request(t,'ally','walk'),to:p(x,0),heal},d=>{
    assert.equal(d,6);return 2;
  },scene).world;
  const entered=walk(next(n,'ally'),2,true);
  assert.equal(entered.units.ally.hp,5);assert.equal(entered.effects[0].remaining,4);
  const left=walk(entered,1);
  assert.throws(()=>walk(left,2,true));
  const back=walk(left,2);assert.equal(back.units.ally.hp,5);
  const fresh=next(back,'ally');
  const start=t=>h.start(t,{...request(t,'ally','start'),heal:true},scene,()=>3);
  const pulse=start(fresh);
  assert.equal(pulse.units.ally.hp,11);assert.equal(pulse.effects[0].remaining,3);
  assert.throws(()=>start(pulse));
  const host=next(pulse,'hero');
  const moved=h.move(host,{...request(host,'hero','move'),volumeReviewed:true,contactFree:true,
    path:[p(3,0),p(4,0),p(5,0)]});
  assert(!moved.turn.bonus);assert.equal(moved.effects[0].remaining,3);
  assert.deepEqual(moved.casters,n.casters);
  assert.deepEqual(Links.advance(moved,60).effects,[]);
  console.log('Healing Spirit · bonus replay, 5 charges, entry and start heal 4 and 6, no repeat entry, measured move and expiry');
}
module.exports={bonus,next};
