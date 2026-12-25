'use strict';
const {fixture,pay,assert,eq,reject,event,replay,dismiss,advance,report,p,none,hash}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/fast-friends.cjs');
function room(actor,rank){
  const f=fixture(actor,h.id,rank),{other,s,a}=f;
  a.observers={[other]:{hears:true,seesCaster:true}};a.language='common';
  for(let i=2;i<=rank-1;i++){
    const k='listener-'+i;
    const position=p(i,1);
    s.places.room.cells.push(position);
    s.units[k]={...structuredClone(s.units[other]),position};
    a.observers[k]={hears:true,seesCaster:true};
    f.q.targets.push(k);
  }
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,a,other}=f;
  reject(f);f.q.targets.pop();
  s.units[other].type='beast';reject(f);s.units[other].type='humanoid';
  s.units[other].languages=['elvish'];reject(f);s.units[other].languages=['common'];
  a.observers[other].hears=false;reject(f);a.observers[other].hears=true;
  const r=pay(f,()=>1),n=r.next;
  eq(n.effects.length,rank-2);eq(h.remembered(n,other),[]);
  const ask=event(n,actor,'ask',actor,{target:other,task:'sort',serial:1,language:'common',hears:true,
    harm:false,conflict:false,certainDeath:false,fighting:false,attempt:false});
  assert.throws(()=>h.instruct(n,{...ask,attempt:true},()=>1));
  const doing=replay(n,x=>h.instruct(x,ask,none));eq(h.service(doing,other),'sort');
  assert.throws(()=>h.instruct(doing,{...ask,serial:2,revision:doing.revision},none));
  const done=h.instruct(doing,event(doing,other,'complete',actor,{target:other,task:'sort'}),none);
  const cancelled=h.instruct(doing,event(doing,actor,'cancel',actor,{target:other,task:'sort'}),none);
  eq(h.service(done,other),null);eq(h.service(cancelled,other),null);
  const danger={...ask,serial:2,revision:done.revision,task:'cross',conflict:true,attempt:true};
  const failed=h.instruct(done,danger,()=>1);eq(h.service(failed,other),'cross');
  eq(failed.lastInfluence.rolls.length,1);
  const freed=replay(done,x=>h.instruct(x,{...danger,fighting:true},(_,i)=>i?20:1));
  eq(freed.lastInfluence.rolls.length,2);eq(freed.effects.length,rank-3);
  const stopped=h.instruct(done,{...danger,attempt:false,certainDeath:true},none);
  eq(stopped.effects,[]);
  for(const state of [freed,stopped,dismiss(n,actor),advance(n,3600)]){
    eq(h.remembered(state,other),[{caster:actor,instance:n.last.local.instance}]);
    eq(h.remembered(state,actor),[]);
  }
  eq(h.remembered(advance(n,3599),other),[]);
  if(rank===3){
    const save=room(actor,rank);save.q.targets.pop();
    const passed=pay(save,()=>20).next;
    eq(passed.effects,[]);eq(h.remembered(passed,other),[]);
  }
  return report(f,r,{service:hash(doing),repeat:freed.lastInfluence.save.passes});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
