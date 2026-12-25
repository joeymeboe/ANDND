'use strict';
const {fixture,pay,assert,eq,reject,event,change,replay,dismiss,advance,Conditions,report,p,hash}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/fear.cjs');
function room(actor,rank){
  const f=fixture(actor,h.id,rank);
  f.q.targets=[];f.a.direction={q:1,r:0};
  f.s.units.watcher.hidden=true;f.s.units[f.other].held=['pack'];
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{a,other,s}=f;
  a.direction.r=1;reject(f);a.direction.r=0;
  s.units[other].held.push('absent');reject(f);s.units[other].held.pop();
  const r=pay(f,()=>1),n=r.next;
  eq(n.last.rolls.length,2);eq(n.droppedItems,[{owner:other,item:'pack',place:'room',position:p(1,0)}]);
  eq(n.units[other].items,[]);eq(n.units[other].held,[]);
  assert(Conditions.traits(n,other).frightened&&h.obligation(n,'watcher'));
  eq(Conditions.disadvantage(n,other,true),1);eq(Conditions.disadvantage(n,other,false),0);
  const turn=change(n,other),walk=event(turn,other,'walk',actor,{turn:turn.turnNo,
    path:[p(2,0),p(3,0),p(4,0)],safe:true,maximum:true,reactionsSettled:true});
  assert.throws(()=>h.walk(turn,{...walk,path:[p(3,0)]}));
  assert.throws(()=>h.walk(turn,{...walk,path:[p(0,0)]}));
  assert.throws(()=>h.walk(turn,{...walk,safe:false}));
  const moved=replay(turn,x=>h.walk(x,walk));
  eq(moved.units[other].remaining,30);eq(moved.turn.actions,0);eq(moved.units[other].position,p(4,0));
  assert(!h.obligation(moved,other));
  assert.throws(()=>h.walk(moved,{...walk,revision:moved.revision}));
  const end=event(moved,other,'end-turn',actor,{turn:moved.turnNo,attempt:true,lineOfSight:false});
  assert.throws(()=>h.endTurn(moved,{...end,lineOfSight:true},()=>20));
  const resist=h.endTurn(moved,end,()=>1);
  assert(Conditions.traits(resist,other).frightened);
  assert.throws(()=>h.endTurn(resist,{...end,revision:resist.revision},()=>20));
  const escaped=replay(moved,x=>h.endTurn(x,end,()=>20));
  assert(!Conditions.traits(escaped,other).frightened&&h.obligation(escaped,'watcher'));
  eq(h.walk(turn,{...walk,path:[],nowhere:true}).turn.actions,1);
  eq(dismiss(n,actor).droppedItems,n.droppedItems);
  assert(!h.obligation(advance(n,60),'watcher'));
  if(rank===3){
    const pass=pay(room(actor,rank),()=>20).next;
    eq(pass.units[other].held,['pack']);eq(pass.effects,[]);
  }
  return report(f,r,{movement:hash(moved),repeat:escaped.lastInfluence.save.passes});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
