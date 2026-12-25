'use strict';
const {fixture,pay,none,assert,eq,event,change,replay,advance,dismiss,Conditions,hash,counter,reach,reject,report}=require('./mental-prison.cjs');
const h=require('../../../campaign/spell-levels/6/flesh-to-stone.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const {save}=require('../../../campaign/spell-engine/saves.cjs');
function room(actor,rank,react=false){
  const f=fixture(actor,h.id,rank,react);
  f.s.units[f.other].flesh=true;
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,other}=f;
  reach(f,60);delete s.units[other].flesh;reject(f);s.units[other].flesh=true;
  const r=pay(f,()=>1),n=r.next;
  assert(!Conditions.traits(n,other).canMove&&Conditions.traits(n,other).canAct);
  function turn(st,value){
    const t=change(st,other),e=event(t,other,'end-turn',actor,{turn:t.turnNo});
    const next=replay(t,x=>h.endTurn(x,e,()=>value));
    assert.throws(()=>h.endTurn(next,{...e,revision:next.revision},()=>value));
    return next;
  }
  const split=turn(turn(turn(n,20),1),20);
  eq([split.effects[0].failures,split.effects[0].successes],[2,2]);
  eq(turn(split,20).effects,[]);
  const stone=turn(split,1),t=Conditions.traits(stone,other);
  assert(!t.canAct&&!t.canSpeak&&!t.canMove&&t.attackAdvantage&&t.failPhysical);
  eq(h.traits(stone,other).weightFactor,10);
  assert(save(stone,other,'dex',16,0,none).automatic);
  const probe=structuredClone(stone);
  damage(probe,{id:other},{type:'cold',sum:9},{},none);eq(probe.units[other].hp,96);
  const broken=h.fracture(stone,event(stone,other,'fracture',actor,{injury:'mark'}));
  assert(!h.traits(dismiss(broken,actor),other));
  eq(dismiss(broken,actor).units[other].stoneInjuries.length,1);
  const near=advance(stone,59),finish=event(near,actor,'maintain',actor,{target:other,uninterrupted:true,until:160});
  assert.throws(()=>h.maintain(near,{...finish,until:159}));
  const durable=replay(near,x=>h.maintain(x,finish));
  eq(current(durable,actor),null);eq(durable.clock,160);
  const late=advance(durable,86400);
  assert(h.traits(late,other).resistAll);
  Conditions.remove(late,other,late.effects[0].conditionId);
  assert(!h.traits(late,other)&&Conditions.traits(late,other).canMove);
  const blank=room(actor,rank);blank.s.units[other].flesh=false;
  eq(pay(blank,none).next.effects,[]);eq(pay(room(actor,rank),()=>20).next.effects,[]);
  return report(f,r,{durable:hash(durable),counter:counter(room(actor,rank,true),'counter'),
    pass:counter(room(actor,rank,true),'pass')});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6)));
