'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilot}=require('./pilot.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const L=require('../../campaign/spell-engine/links.cjs');
const Support=require('../../campaign/spell-support.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const Bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const no=()=>assert.fail('unexpected die');
const low=()=>2;
function rolls(s){
  const check=Support.abilityCheck(s,'ally',{dc:10,mod:1,ability:'wis'},low);
  const save=Saves.save(s,'ally','wis',10,0,low);
  const {attack}=A.attackOnly(s,{actor:'ally',id:Bolt.id},{attack:2},{ids:['guardian'],cover:[0]},low);
  const out=Focus.resolve(s,{actor:'ally',instance:2,reason:'damage',revision:s.revision,damage:1},low);
  return [check.die.length,save.die.length,attack.die.length,out.lastFocus.rolls.length,C.traits(s,'ally').canMove];
}
test('Exhaustion from a source follows the target and drops out of the actual rolls and movement on release',()=>{
  const {state:s}=pilot();
  s.units.ally.saves={wis:3};s.units.ally.exhaustion=0;
  const light={spell:'sickening-radiance',rank:4,caster:'hero',target:'hero',concentration:true,
    instance:1,start:0,until:600,surface:{recipients:{ally:1}}};
  const other={spell:'detect-magic',rank:1,caster:'ally',target:'ally',concentration:true,instance:2,start:0,until:600};
  s.effects.push(light,other);
  assert.deepEqual(rolls(s),[2,1,1,1,true]);
  light.surface.recipients.ally=3;
  assert.deepEqual(rolls(s),[2,2,2,2,true]);
  s.units.ally.exhaustion=2;
  assert.deepEqual(rolls(s),[2,2,2,2,false]);
  const out=Focus.resolve(s,{actor:'hero',revision:s.revision,instance:1,reason:'release'},no);
  assert.deepEqual(rolls(out),[2,1,1,1,true]);assert.equal(out.units.ally.exhaustion,2);
  assert.deepEqual(out.effects,[other]);
});
test('Contagion r21 · Dispel ends the sustaining spell while an ordinary disease cure still works',()=>{
  const {state:s}=pilot();
  const ward={spell:'death-ward',caster:'hero',target:'ally',instance:4,start:0,until:600,rank:4};
  const disease={spell:'contagion',caster:'hero',target:'ally',instance:5,start:0,until:604800,
    condition:'disease',conditionId:'sickness',disease:'flesh-rot',magical:true,naturalDisease:true,rank:5};
  s.effects.push(ward,disease);
  const cmd={reviewed:true,revision:s.revision,actor:'hero',rank:7,mod:0,kind:'dispel',target:'ally'};
  const cleared=L.event(s,cmd,no);
  assert.deepEqual(cleared.effects,[]);assert.equal(C.disease(cleared,'ally'),null);
  const out=L.event(s,{...cmd,rank:4},()=>14);
  assert.deepEqual(out.lastDispel.results.map(r=>[r.dc,r.ended]),[[null,true],[15,false]]);
  assert.deepEqual(out.effects,[disease]);
  const event={id:'ally'};out.units.ally.resist=['cold'];
  A.damage(out,event,[{type:'cold',sum:5},{type:'force',sum:3}],{},no);
  assert.equal(event.delta.damage,10);
  const cure={id:'lesser-restoration',targets:['ally'],condition:disease.conditionId};
  Support.apply(out,cure,{},no);assert.deepEqual(out.effects,[]);
  assert.equal(out.units.ally.hp,5);assert.deepEqual(out.units.ally.resist,['cold']);
});
test('A blocked interplanar suppression fails before changing focus or occupancy',()=>{
  const {state:s}=pilot();
  const source={spell:'banishment',rank:4,instance:2,start:0,until:60,caster:'hero',target:'ally',concentration:true};
  s.effects.push(source);
  const before=structuredClone(s);
  assert.throws(()=>L.event(s,{kind:'suppress',source,by:'zone',until:3,reviewed:true,revision:s.revision},no));
  assert.deepEqual(s,before);
});
