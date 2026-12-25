'use strict';
const assert=require('node:assert/strict');
const {host,each,cold,Timing,damage,focus}=require('../3/feign-death.cjs');
const rule=host('spell-levels/6/primordial-ward');
each(rule,(s,f,actor,other)=>{
  const packet=[{type:'fire',sum:11},{type:'cold',sum:11},{type:'acid',sum:1},{type:'poison',sum:7}];
  const score=state=>damage({...state.units[actor],resist:rule.resist(state,actor),
    immune:rule.immune(state,actor)},packet);
  const before=score(s);
  assert.deepEqual(before.entries.map(e=>e.value),[5,5,0,7]);
  assert.deepEqual(rule.resist(s,actor),['acid','cold','fire','lightning','thunder']);
  assert.deepEqual(rule.resist(s,other),[]);
  assert.deepEqual(rule.choices(s,actor,before),['cold','fire']);
  const q={actor,instance:2,turn:5,event:1,revision:s.revision,type:'fire'};
  const orig=cold(s);
  for(const bad of [{type:'poison'},{type:'acid'},{actor:other},{turn:6},{instance:1},{event:0}]){
    assert.throws(()=>rule.react(s,{...q,...bad},before));
  }
  assert.deepEqual(s,orig);
  const spent=cold(s);spent.turn.reactions[actor]=false;
  assert.throws(()=>rule.react(spent,q,before));
  rule.react(s,q,before);
  assert.equal(s.turn.reactions[actor],false);
  assert.deepEqual(rule.resist(s,actor),[]);
  assert.deepEqual(score(s).entries.map(e=>e.value),[0,11,1,7]);
  assert.throws(()=>rule.react(s,q,before));
  rule.endTurn(s,actor,5);
  assert.deepEqual(rule.immune(s,actor),['fire']);
  const suppressed=cold(s);suppressed.effects[0].suppressed=true;
  assert.deepEqual(rule.immune(suppressed,actor),[]);
  const lost=focus.resolve(s,{actor,instance:2,revision:s.revision,reason:'damage',damage:2},()=>1);
  assert.deepEqual(rule.immune(lost,actor),[]);
  s.turn=Timing.next(s.turn,other);rule.endTurn(s,other,++s.turnNo);
  assert.deepEqual(rule.immune(s,actor),['fire']);
  s.turn=Timing.next(s.turn,actor);rule.endTurn(s,actor,++s.turnNo);
  assert.deepEqual(s.effects,[]);
});
