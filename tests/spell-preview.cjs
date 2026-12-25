'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const library=require('./spell-source-join.cjs');
const {handlers}=require('../campaign/spell-engine/handlers.cjs');
const {describe}=require('../campaign/spell-preview.cjs');
const resolve=handlers(library,[
  require('../campaign/spell-levels/0/fire-bolt.cjs'),
  require('../campaign/spell-levels/1/goodberry.cjs'),
  require('../campaign/spell-levels/2/scorching-ray.cjs'),
  require('../campaign/spell-levels/2/hold-person.cjs'),
  require('../campaign/spell-levels/3/fireball.cjs'),
  require('../campaign/spell-levels/5/flame-strike.cjs'),
  require('../campaign/spell-levels/6/chain-lightning.cjs')
]);
function effect(id,rank,characterLevel=1,boost){
  const grant={id,rank,attack:5,dc:15};
  return {id,...resolve(library.lookup(id),grant,{characterLevel},boost)};
}
test('scaled damage per hit, critical and ray before defenses',()=>{
  for(const [level,dice,avg,crit] of [[1,1,5.5,2],[4,1,5.5,2],[5,2,11,4],[10,2,11,4],
    [11,3,16.5,6],[16,3,16.5,6],[17,4,22,8],[20,4,22,8]]){
    assert.equal(describe(effect('fire-bolt',0,level)),
      dice+'d10 fire on hit (avg '+avg+'), '+crit+'d10 on crit · Hit chance unknown');
  }
  assert.equal(describe(effect('scorching-ray',3)),
    '4 rays, each 2d6 fire on hit (avg 7), 4d6 on crit · Hit chance unknown');
});
test('area and save previews use rank, split damage and chosen boost',()=>{
  assert.equal(describe(effect('fireball',3)),
    '20 ft radius · 8d6 fire (avg 28) · DEX save DC 15 for half · Save chance unknown');
  assert.equal(describe(effect('fireball',7)),
    '20 ft radius · 12d6 fire (avg 42) · DEX save DC 15 for half · Save chance unknown');
  assert.equal(describe(effect('flame-strike',6,11,'radiant')),
    '10 ft radius, 40 ft high · 4d6 fire (avg 14) + 5d6 radiant (avg 17.5) · DEX save DC 15 for half · Save chance unknown');
  assert.equal(describe(effect('chain-lightning',6)),
    '10d8 lightning (avg 45) · DEX save DC 15 for half · Save chance unknown');
});
test('only fully witnessed defenses give odds, natural one and twenty override attacks alone',()=>{
  const hit=effect('fire-bolt',0),save=effect('fireball',3);
  const attack=(ac,roll='normal')=>({kind:'attack',roll,ac});
  const defense=(modifier,roll='normal')=>({kind:'save',roll,modifier});
  // +5 against AC 15 requires a 10. +2 against DC 15 requires a 13.
  for(const [roll,hitPct,savePct] of [['normal',55,40],['advantage',79.75,64],['disadvantage',30.25,16]]){
    assert(describe(hit,attack(15,roll)).endsWith(' · '+hitPct+'% to hit'));
    assert(describe(save,defense(2,roll)).endsWith(' · '+savePct+'% to save'));
  }
  assert(describe(hit,attack(30)).endsWith(' · 5% to hit'));
  assert(describe(hit,attack(1)).endsWith(' · 95% to hit'));
  assert(describe(save,defense(-6)).endsWith(' · 0% to save'));
  assert(describe(save,defense(14)).endsWith(' · 100% to save'));
  for(const partial of [{ac:15},attack(15,'unsure'),attack(null),{...attack(15),bonus:[4]},defense(2)])
    assert.equal(describe(hit,partial),describe(hit));
  assert.equal(describe(save,attack(15)),describe(save));
});
test('duration, concentration, healing range and unresolved modifier',()=>{
  assert.equal(describe(effect('guidance',0)),'Concentration up to 1 min');
  assert.equal(describe(effect('detect-magic',1)),'Concentration up to 10 min');
  assert.equal(describe(effect('death-ward',4)),'Up to 8 h');
  assert.equal(describe(effect('hold-person',2)),
    'WIS save DC 15 or paralyzed · Save chance unknown · Concentration up to 1 min');
  assert.equal(describe(effect('goodberry',1)),'10 berries · Last 24 h');
  assert.equal(describe(effect('heal',7)),'Heal 80 HP');
  assert.equal(describe(effect('regenerate',7)),'Heal 19–47 HP · Up to 1 h');
  const cure=effect('cure-wounds',2);
  assert.equal(describe(cure),'');
  cure.heal.flat=3;
  assert.equal(describe(cure),'Heal 5–19 HP');
  cure.heal.flat=-3;
  assert.equal(describe(cure),'Heal 0–13 HP');
});
test('hidden AC, resistance and occupants cannot influence the string or trigger a draw',t=>{
  t.mock.method(Math,'random',()=>assert.fail('Unexpected random draw'));
  const trap=()=>assert.fail('Unexpected private lookup');
  for(const e of [effect('fire-bolt',0),effect('fireball',3)]){
    const publicText=describe(e);
    const before=JSON.stringify(e);
    for(const ac of [10,25]){
      const mixed=Object.freeze({...e,ac,resist:ac===10?[]:['fire'],get units(){return trap()},
        get result(){return trap()},bind:trap});
      assert.equal(describe(mixed),publicText);
    }
    assert.equal(JSON.stringify(e),before);
  }
});
