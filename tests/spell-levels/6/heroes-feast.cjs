'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('../../spell-world/knowledge.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,component,apply,eat,traits,expire,strongest}=require('../../../campaign/spell-levels/6/heroes-feast.cjs');
const C=require('../../../game/spell-components.js');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,event}=setup(actor);s.clock=700;
  const e=event(id,rank,[]);
  for(const u of Object.values(s.units)){
    u.place='room';u.conditions=[{kind:'disease'},{kind:'poisoned'},{kind:'prone'}];
  }
  const caster=s.casters[actor];
  assert.throws(()=>C.plan(caster,component));
  caster.components.items.push({id:'bowl',type:'gem-bowl',quantity:1,copper:100000,owner:actor});
  const paid=C.pay(caster,C.plan(caster,component));
  assert(!paid.components.items.some(x=>x.id==='bowl'&&x.quantity));
  const proof={stamp:'room',revision:1,startedAt:100,place:'room',clear:true,position:{q:6,r:0},bowlConsumed:true};
  const nowhere=cold(s);delete nowhere.units[actor].place;
  assert.throws(()=>apply(nowhere,e,{...proof,place:undefined}));
  const dotted={...s,sceneStamp:'fixture.1'};
  assert(apply(dotted,{...e,stamp:'fixture.1'},{...proof,stamp:'fixture.1'}));
  const ready=apply(s,e,proof),q={...e,revision:2},a={stamp:'room',confirmed:true,start:700,instance:e.instance,fullHour:[actor,other]};
  const waiting={...ready,clock:4299},finished={...ready,clock:4300};
  assert.throws(()=>eat(waiting,q,a,()=>4));assert.equal(traits(waiting,actor),null);
  const missing=cold(finished);delete missing.units[other].place;
  assert.throws(()=>eat(missing,q,a,()=>4));
  assert.throws(()=>eat({...finished,sceneStamp:'another'},{...q,stamp:'another'},{...a,stamp:'another'},()=>4));
  for(const patch of [{stamp:undefined},{stamp:'another'},{confirmed:false},{fullHour:[actor,actor]},{fullHour:Array(13).fill(actor)}])
    assert.throws(()=>eat(finished,q,{...a,...patch},()=>4));
  const rolls=[4,9],out=eat(cold(finished),q,a,n=>{assert.equal(n,10);return rolls.shift()});
  assert.equal(rolls.length,0);assert.throws(()=>eat(out,{...q,revision:3},a,()=>4));
  const end=expire({...cold(out),clock:90700});
  for(const k of [actor,other]){
    assert.equal(out.units[k].maxHp,31);assert.equal(out.units[k].hp,28);
    assert.equal(traits(out,k).gain,13);assert.equal(traits(end,k),null);
    assert.deepEqual(end.units[k].conditions,[{kind:'prone'}]);assert.equal(end.units[k].maxHp,18);
    assert.equal(end.units[k].hp,18);
  }
  assert.deepEqual(out.units.guardian,s.units.guardian);
  const clash=cold(out);clash.clock++;
  clash.feastBenefits.extra={target:actor,gain:12,start:4301,until:90701};
  assert.equal(strongest(clash,actor).gain,13);
  clash.feastBenefits.extra.gain=13;assert.equal(strongest(clash,actor).start,4301);
  results.push({actor,rank,paidComponent:100000,ready:700,meal:4300,until:90700,gain:13,participants:2});
}
console.log(JSON.stringify(results));
