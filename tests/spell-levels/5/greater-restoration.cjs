'use strict';
// PHB 2014 p. 246. Reuse the shared support handler and component payment.
const assert=require('node:assert/strict');
const {cold,seats,start,confirm}=require('../../dm-spell-upper.cjs');
let n=0;
for(const actor of seats)for(const rank of [5,6,7])for(const context of ['field','board']){
  for(const kind of ['exhaustion','charmed','petrified','curse','ability-loss','maximum-hp-loss']){
    const f=start(actor,'greater-restoration',rank,context),{state,other,q,engine}=f;
    const u=state.units[other];
    u.conditions=[{id:'unrelated',kind:'blinded'}];u.scores={int:8};u.attuned=['ring','charm'];
    q.condition=kind==='exhaustion'?'exhaustion':'remove';
    if(kind!=='exhaustion')u.conditions.push({kind,id:'remove',reversible:true,stat:'int',loss:2,item:'ring'});
    const after=confirm(f),t=after.units[other];
    assert.equal(t.exhaustion,kind==='exhaustion'?1:2);
    assert.equal(t.scores.int,kind==='ability-loss'?10:8);
    assert.equal(t.maxHp,kind==='maximum-hp-loss'?62:60);
    assert.deepEqual(t.attuned,kind==='curse'?['charm']:['ring','charm']);
    assert.deepEqual(t.conditions,[{id:'unrelated',kind:'blinded'}]);
    assert.equal(after.casters[actor].components.items.find(i=>i.id==='dust').quantity,1);
    assert.throws(()=>engine.quote(state,{...q,condition:'unrelated'}));
    const short=cold(state);short.casters[actor].components.items[1].copper=9999;
    assert.throws(()=>engine.quote(short,q));
    n++;
  }
}
console.log('Greater Restoration',n,'one condition, exact cost, cold confirmation and duplicate denial');
