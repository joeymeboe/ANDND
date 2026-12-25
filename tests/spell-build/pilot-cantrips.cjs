'use strict';
const assert=require('node:assert/strict');
const {room,cast}=require('../spell-engine/cantrips.cjs');
const library=require('../spell-source-join.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {definitions}=require('../../campaign/spell-build/pilot/cantrips.cjs');
const {count}=require('../../campaign/spell-engine/cantrips.cjs');
const Roll=require('../../campaign/spell-engine/rolls.cjs');
const Riders=require('../../campaign/spell-build/pilot/attacks-riders.cjs');
const dice={'acid-splash':6,frostbite:6,'poison-spray':12,'sacred-flame':8,thunderclap:6,
  'toll-the-dead':12,'vicious-mockery':4,'word-of-radiance':6};
assert.equal(definitions.length,8);
function attack(s,weapon){
  return Roll.attackRoll(s,'ally','hero',weapon,{kind:'attack',mod:1,dc:16},()=>3).die.length;
}
for(const {id} of definitions){
  const f=room({id,handler:lookup=>bind(library,[id],new Map([[id,{lookup}]]))[0]});
  const {q,s,a}=f;
  for(const u of Object.values(s.units))u.saves.wis=2;
  Object.assign(a,{hears:true,nextTargetTurn:3});
  if(id==='thunderclap'){a.complete=true;q.targets=[];}
  if(id==='acid-splash'){
    q.targets.push('watcher');
    assert.throws(()=>f.engine.quote(s,q));
    s.units.watcher.position.q=2;
  }
  if(id==='toll-the-dead')s.units.ally.hp--;
  const n=count(s.casters.hero.characterLevel);
  const out=cast(f,[...Array(n).fill([dice[id],2]),[20,1],...(id==='acid-splash'?[[20,1]]:[])]);
  assert.equal(out.units.ally.hp,s.units.ally.hp-2*n,id);
  assert.equal(out.units.watcher.hp,45-(id==='acid-splash'?2*n:0));
  assert.equal(out.units.hero.hp,45);
  if(id==='thunderclap')assert.equal(out.last.noise.feet,100);
  if(id==='frostbite'){
    assert.equal(attack(out,false),1);
    assert.equal(attack(out,true),2);
    assert.equal(attack(out,true),1);
  }
  if(id==='vicious-mockery'){
    assert.equal(attack(out,false),2);
    assert.equal(attack(out,true),1);
    Riders.attach(out,{id:'guiding-bolt',actor:'watcher',rank:1,instance:3},'hero',4);
    assert.equal(attack(out,false),2);
    assert.equal(attack(out,false),1);
    Riders.attach(out,{id:'chill-touch',actor:'hero',rank:0,instance:4},'ally',5);
    assert.equal(Roll.healTarget(out,'ally',1),0);
    out.turnNo=5;
    assert.equal(Roll.healTarget(out,'ally',1),1);
  }
}
console.log('Eight bound save cantrips passed through confirmed casts and replay. Attack and healing hooks passed.');
