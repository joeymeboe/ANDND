'use strict';
const {fixture,pay,assert,eq,reject,event,change,replay,dismiss,advance,Conditions,countered,report,p,cold}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/hypnotic-pattern.cjs');
function room(actor,rank,reaction=false){
  const f=fixture(actor,h.id,rank,{reaction});
  f.q.targets=[];
  f.s.units.watcher.hidden=true;
  f.a.point=p(3,0);
  f.a.observers={[f.other]:{seesPattern:true},watcher:{seesPattern:true}};
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{a,other}=f;
  a.point=p(25,0);reject(f);a.point=p(3,0);
  delete a.observers.watcher;reject(f);a.observers.watcher={seesPattern:true};
  const r=pay(f,()=>1),n=r.next;
  eq(n.last.rolls.length,2);
  assert(h.affected(n,other)&&h.affected(n,'watcher')&&!h.affected(n,actor));
  const t=Conditions.traits(n,other);assert(t.incapacitated&&!t.canAct&&!t.canMove);
  const restored=cold(n);
  Conditions.remove(restored,other,restored.effects.find(e=>e.target===other).conditionId);
  assert(Conditions.traits(restored,other).canAct&&Conditions.traits(restored,other).canMove);
  const ev=event(n,other,'damage',actor,{target:other,amount:2});
  const awake=replay(n,s=>h.wake(s,ev));
  assert(!h.affected(awake,other)&&h.affected(awake,'watcher'));
  assert.throws(()=>h.wake(awake,ev));
  const helper=change(n,actor),shake=event(helper,actor,'shake',actor,{target:other,clear:true});
  const clear=h.wake(helper,shake);
  eq(clear.turn.actions,0);assert(Conditions.traits(clear,other).canMove);
  assert(!h.affected(dismiss(n,actor),'watcher')&&h.affected(advance(n,59),other)&&!h.affected(advance(n,60),other));
  if(rank===3){
    const self=room(actor,rank);
    self.a.point=p(2,0);self.a.observers[actor]={seesPattern:true};
    eq(pay(self,()=>1).next.effects,[]);
    const partial=room(actor,rank);
    partial.a.observers.watcher.seesPattern=false;
    partial.s.units[other].conditionImmunities.push('charmed');
    const miss=pay(partial,()=>1).next;
    eq(miss.last.rolls.length,1);eq(miss.effects,[]);
    eq(pay(room(actor,rank),()=>20).next.effects,[]);
  }
  return report(f,r,rank===3?{counter:countered(room(actor,rank,true),'counter'),pass:countered(room(actor,rank,true),'pass')}:{});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
