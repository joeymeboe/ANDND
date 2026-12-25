'use strict';
const {fixture,pay,assert,eq,none,reject,event,change,replay,advance,dismiss,p,report,hash}=require('./haste.cjs');
const h=require('../../../campaign/spell-levels/3/slow.cjs');
function room(actor,rank,counter=false){
  const f=fixture(actor,h.id,rank,counter);
  f.a.point=p(3,0);f.q.targets.push('watcher');return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,q,a,other}=f;
  a.point=p(25,0);reject(f);a.point=p(3,0);
  s.units.watcher.hidden=true;reject(f);s.units.watcher.hidden=false;
  s.units.watcher.position=p(8,0);reject(f);s.units.watcher.position=p(5,0);
  q.targets.push(other);reject(f);q.targets.pop();
  const r=pay(f,()=>1),n=r.next;
  eq(n.last.rolls.length,2);eq(h.constraints(n,other),
    {ac:-2,dex:-2,speedFactor:0.5,reactions:false,actionOrBonus:true,maxAttacks:1});
  eq(require('../../../campaign/spell-engine/saves.cjs').save(n,other,'dex',15,0,()=>9).mod,-2);
  const turn=change(n,other);
  const use=event(turn,other,'use',actor,{turn:turn.turnNo,use:'action',option:'act',attacks:1});
  assert.throws(()=>h.spend(turn,{...use,attacks:2},none));
  const spent=h.spend(turn,use,none);
  eq(spent.turn.actions,0);assert(!h.constraints(spent,other).actionOrBonus);
  assert.throws(()=>h.spend(spent,{...use,use:'bonus',revision:spent.revision},none));
  const bonus=h.spend(turn,{...use,use:'bonus'},none);
  assert(!bonus.turn.bonus);
  assert.throws(()=>h.spend(bonus,{...use,revision:bonus.revision},none));
  const option={...use,nextTurn:turn.turnNo+2,cast:{authorized:true,actor:other,kind:'action',id:'fire-bolt',rank:0}};
  assert(!h.spend(turn,option,()=>10).lastSlow.delayed);
  const held=replay(turn,x=>h.spend(x,option,()=>11));
  assert(held.lastSlow.delayed);
  const end=event(held,other,'end-turn',actor,{turn:held.turnNo});
  const fail=h.endTurn(held,end,()=>1);
  assert.throws(()=>h.endTurn(fail,{...end,revision:fail.revision},()=>20));
  const off=h.endTurn(held,end,()=>20);
  assert(!h.constraints(off,other)&&h.constraints(off,'watcher'));
  const due=change(change(off,actor),other),complete=event(due,other,'complete',actor,{option:'act',permitted:true});
  const done=replay(due,x=>h.resume(x,complete));
  eq(done.turn.actions,0);assert(done.lastSlow.released);
  assert.throws(()=>h.resume(done,{...complete,revision:done.revision}));
  assert(h.resume(due,{...complete,permitted:false}).lastSlow.wasted);
  assert(!h.constraints(dismiss(n,actor),other)&&!h.constraints(advance(n,60),other));
  if(rank===3){
    const many=room(actor,rank);
    for(let i=0;i<5;i++){
      const k='extra-'+i,position=p(i,1);
      many.s.places.room.cells.push(position);
      many.s.units[k]={...structuredClone(many.s.units[other]),position};
      many.q.targets.push(k);
    }
    reject(many);many.q.targets.pop();
    eq(pay(many,(_,i)=>i%2?20:1).next.effects.length,3);
  }
  f.room=()=>room(actor,rank,true);
  return report(f,r,{delay:hash(done.lastSlow)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
