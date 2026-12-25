'use strict';
const {fixture,pay,none,assert,eq,event,change,replay,advance,dismiss,counter,reach,report}=require('./mental-prison.cjs');
const h=require('../../../campaign/spell-levels/6/ottos-irresistible-dance.cjs');
function test(actor,rank){
  const f=fixture(actor,h.id,rank),{other}=f;
  reach(f,30);
  const r=pay(f,none),n=r.next;
  eq(n.last.rolls,[]);
  eq(h.constraints(n,other),{travel:0,attackDisadvantage:true,dexDisadvantage:true,advantageForOthers:true});
  assert(h.active(advance(n,59),other)&&!h.active(advance(n,60),other));
  assert(!h.active(dismiss(n,actor),other));
  assert.throws(()=>h.resist(n,event(n,other,'resist',actor),()=>20));
  const t=change(n,other),e=event(t,other,'resist',actor);
  const failed=replay(t,x=>h.resist(x,e,()=>1));
  assert(h.active(failed,other)&&failed.turn.actions===0&&failed.turn.bonus);
  assert.throws(()=>h.resist(failed,{...e,revision:failed.revision},()=>20));
  const next=change(failed,other),end=h.resist(next,event(next,other,'resist',actor),()=>20);
  eq(end.turn.actions,0);eq(end.effects,[]);
  eq(end.casters,n.casters);
  const immune=fixture(actor,h.id,rank);immune.s.units[other].conditionImmunities=['charmed'];
  eq(pay(immune,none).next.effects,[]);
  return report(f,r,{resist:end.lastInfluence.save.passes,counter:counter(fixture(actor,h.id,rank,true),'counter'),
    pass:counter(fixture(actor,h.id,rank,true),'pass')});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6)));
