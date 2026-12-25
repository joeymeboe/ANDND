'use strict';
const {fixture,pay,none,assert,eq,event,change,replay,advance,dismiss,Conditions,hash,counter,reach,reject,
  report,scene,p,cold}=require('./mental-prison.cjs');
const h=require('../../../campaign/spell-levels/6/eyebite.cjs');
function room(actor,rank,mode='asleep',react=false){
  const f=fixture(actor,h.id,rank,react);
  for(const t of Object.values(f.s.units))t.magicSleepImmune=false;
  f.a.mode=mode;
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,other,a}=f;
  reach(f,60);a.mode='other';reject(f);a.mode='asleep';
  const r=pay(f,()=>1),n=r.next;
  assert(!Conditions.traits(n,other).canAct&&!Conditions.traits(n,other).canMove);
  const shake=change(n,actor);
  const awake=h.wake(shake,event(shake,actor,'shake',actor,{target:other,clear:true}));
  eq(awake.turn.actions,0);assert(Conditions.traits(awake,other).canAct);
  const hit=event(n,other,'damage',actor,{target:other,amount:1});
  const woke=h.wake(n,hit);eq(woke.effects.length,1);
  const pick=(x,k,mode,draw)=>h.retarget(x,event(x,actor,'retarget',actor,{target:k,mode,turn:x.turnNo}),scene(x,actor),draw);
  assert.throws(()=>pick(woke,other,'sickened',none));
  const turn=change(woke,actor);
  const sick=replay(turn,x=>pick(x,other,'sickened',()=>1));
  eq(h.restrictions(sick,other),{attackDisadvantage:true,checkDisadvantage:true});
  eq(sick.casters,n.casters);eq(sick.turn.actions,0);
  const end=change(sick,other);
  const resist=event(end,other,'end-turn',actor,{turn:end.turnNo,attempt:true});
  const fail=h.endTurn(end,resist,()=>1);
  assert.throws(()=>h.endTurn(fail,{...resist,revision:fail.revision},()=>20));
  const saved=h.endTurn(end,resist,()=>20);
  eq(h.restrictions(saved,other),null);
  const again=change(saved,actor);
  assert.throws(()=>pick(again,other,'asleep',()=>1));
  const newTarget=pick(again,'watcher','panicked',()=>1);
  assert(h.restrictions(newTarget,'watcher').frightened);
  eq(dismiss(newTarget,actor).effects,[]);
  eq(advance(newTarget,60).effects,[]);
  const immune=room(actor,rank);
  immune.s.units[other].magicSleepImmune=true;
  const protectedTarget=pay(immune,()=>1).next;
  assert(!h.restrictions(protectedTarget,other)&&protectedTarget.effects[0].anchor);
  const success=pay(room(actor,rank),()=>20).next;
  assert.throws(()=>pick(change(success,actor),other,'panicked',()=>1));
  const panic=room(actor,rank,'panicked');
  panic.s.units[other].position=p(9,0);
  const panicked=change(pay(panic,()=>1).next,other);
  const route=event(panicked,other,'walk',actor,{turn:panicked.turnNo,safest:true,shortest:true,
    reactionsSettled:true,path:[p(10,0),p(11,0),p(12,0)],sight:[false,false,false]});
  assert.throws(()=>h.walk(panicked,{...route,shortest:false}));
  const visible=h.walk(panicked,{...route,sight:[false,false,true]});
  assert(h.restrictions(visible,other).frightened);
  const escaped=replay(panicked,x=>h.walk(x,route));
  eq(escaped.units[other].position,p(12,0));eq(escaped.turn.actions,0);eq(h.restrictions(escaped,other),null);
  const forced=cold(panicked);forced.units[other].position=p(11,0);
  const crossing=event(forced,other,'moved',actor,{from:p(9,0),seesCaster:false});
  assert(h.restrictions(h.moved(forced,crossing),other));
  forced.units[other].position=p(12,0);
  eq(h.restrictions(h.moved(forced,crossing),other),null);
  return report(f,r,{escape:hash(escaped),retarget:hash(newTarget),counter:counter(room(actor,rank,'asleep',true),'counter'),
    pass:counter(room(actor,rank,'asleep',true),'pass')});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6)));
