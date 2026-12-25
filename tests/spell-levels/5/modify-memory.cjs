'use strict';
const {run,checkMemory,deny,assert,cast,event,describe,C,K,day,high,absent}=require('../../dm-spell-minds.cjs');
const h=require('../../../campaign/spell-levels/5/modify-memory.cjs');
run(h,checkMemory,build=>{
  const g=build();g.a.fighting=true;
  const passed=cast(g,(sides,i)=>i===0?1:sides);
  assert.deepEqual(passed.last.rolls.map(r=>r.value),[1,20]);assert(!passed.effects.length);
  const immune=build();immune.s.units.guardian.conditionImmunities=['charmed'];assert(!cast(immune,absent).effects.length);
  const s=cast(build()),start=s.clock-day;
  for(const patch of [{start:start-1,end:start},{end:start+601},{end:s.clock+1},
    {permitted:false},{witness:'hero'},{original:'Unknown'},{mode:'recall',accurate:false},
    {mode:'command'},{experienced:false},{language:'other'}])deny(()=>describe(h,s,'change',patch));
  const no=cast(build());no.units.guardian.languages=['different'];deny(()=>describe(h,no));
  const first=describe(h,s);
  deny(()=>describe(h,first));
  const release=state=>h.finishEdit(state,event(state,'release'));
  const original=K.view(s,'guardian');
  assert.deepEqual(K.view(release(s),'guardian'),original);
  assert.deepEqual(K.view(release(describe(h,s,'change',{plausible:false})),'guardian'),original);
  for(const [kind,x] of [['damage',{amount:1}],['targeted',{otherSpell:true}]]){
    const next=h.finishEdit(first,event(first,kind,{actor:'guardian',...x}));
    assert.deepEqual(K.view(next,'guardian'),original);assert(!C.traits(next,'guardian').incapacitated);
    assert(!next.memoryEdits.guardian);
  }
  deny(()=>h.finishEdit(first,event(first,'targeted',{actor:'guardian',otherSpell:false})));
  deny(()=>h.finishEdit(first,event(first,'damage',{actor:'guardian',amount:0})));
  for(const mode of ['erase','create','recall']){
    const after=release(describe(h,s,mode)),e=event(after,'greater-restoration',{paid:true,resolved:true});
    assert.deepEqual(K.view(after,'guardian').memories,mode==='erase'?['Unrelated']:['Recalled','Unrelated']);
    deny(()=>h.restore(after,{...e,resolved:false}));
    assert.deepEqual(K.view(h.restore(after,e),'guardian'),original);
  }
  const lost=structuredClone(first);lost.effects=[];
  const ended=event(lost,'ended',{uninterrupted:true,lostFocus:true});
  assert.deepEqual(K.view(h.finishEdit(lost,ended),'guardian').memories,['Recalled','Unrelated']);
  deny(()=>h.finishEdit(first,ended));
  assert(!cast(build(),high).effects.length);
});
