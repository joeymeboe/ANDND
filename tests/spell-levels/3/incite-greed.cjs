'use strict';
const {fixture,pay,assert,eq,reject,event,change,replay,dismiss,advance,report,p,hash,countered}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/incite-greed.cjs');
function room(actor,rank,reaction=false){
  const f=fixture(actor,h.id,rank,{reaction}),{s,other,q}=f;
  f.a.gem='material';f.a.presented=true;
  f.a.observers={[other]:{seesGem:true,seesCaster:true},watcher:{seesGem:true,seesCaster:true}};
  q.targets=[other,'watcher'];s.units[other].position=p(4,0);
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,other,a}=f;
  const material=s.casters[actor].components.items[0];
  material.copper--;reject(f);material.copper++;
  a.presented=false;reject(f);a.presented=true;
  a.observers.watcher.seesGem=false;reject(f);a.observers.watcher.seesGem=true;
  s.units.watcher.position=p(7,0);reject(f);s.units.watcher.position=p(6,0);
  const r=pay(f,()=>1),n=r.next;
  eq(n.casters[actor].components.items[0],material);
  eq(h.constraints(n,other),{actions:false,bonus:false,reactions:false,movement:'safe-approach',caster:actor});
  const turn=change(n,other),walk=event(turn,other,'walk',actor,{turn:turn.turnNo,
    path:[p(3,0),p(2,0),p(1,0)],safe:true,maximum:true,reactionsSettled:true});
  assert.throws(()=>h.walk(turn,{...walk,path:[p(5,0)]}));
  assert.throws(()=>h.walk(turn,{...walk,path:[...walk.path,p(0,0)]}));
  assert.throws(()=>h.walk(turn,{...walk,safe:false}));
  const moved=replay(turn,x=>h.walk(x,walk));
  eq(moved.units[other].remaining,0);eq(h.constraints(moved,other).movement,'still');
  const end=event(moved,other,'end-turn',actor,{turn:moved.turnNo,attempt:true});
  const held=h.endTurn(moved,end,()=>1);
  assert(h.constraints(held,other));
  assert.throws(()=>h.endTurn(held,{...end,revision:held.revision},()=>20));
  const resist=replay(moved,x=>h.endTurn(x,end,()=>20));
  assert(!h.constraints(resist,other)&&h.constraints(resist,'watcher'));
  const harm=event(n,other,'harm',actor,{source:'watcher',harmful:true,companion:false});
  assert(h.constraints(h.harm(n,harm),other));
  assert(!h.constraints(h.harm(n,{...harm,companion:true}),other));
  assert(!h.constraints(h.harm(n,{...harm,source:actor}),other));
  assert(!h.constraints(dismiss(n,actor),other)&&!h.constraints(advance(n,60),other));
  if(rank===3)eq(pay(room(actor,rank),()=>20).next.effects,[]);
  return report(f,r,{movement:hash(moved),gemRetained:true,...rank===3?{counter:countered(room(actor,rank,true),'counter')}:{}});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
