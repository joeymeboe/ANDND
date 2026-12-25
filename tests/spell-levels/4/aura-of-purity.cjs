'use strict';
const assert=require('node:assert/strict');
const {each,boundaries,scene,hit}=require('./aura-of-life.cjs');
const purity=require('../../../campaign/spell-levels/4/aura-of-purity.cjs');
const {save}=require('../../../campaign/spell-levels/5/circle-of-power.cjs');
function run(s){
  boundaries(purity,s);
  s.units.ally.conditions=[{id:'prior',kind:'disease'}];
  assert(purity.prevents(s,scene(s),'ally','disease'));
  assert(!purity.prevents(s,scene(s),'ally','poisoned'));
  assert.equal(hit(purity,s,'poison'),5);
  assert.equal(hit(purity,s,'necrotic'),11);
  const effect={key:'con',cover:0,dc:12,magical:false,half:true};
  function roll(causes){
    const dice=[2,16];
    return save(s,scene(s),'ally',{...effect,causes},()=>dice.shift());
  }
  for(const condition of ['blinded','charmed','deafened','frightened','paralyzed','poisoned','stunned']){
    const {save,negated}=roll(['prone',condition]);
    assert.deepEqual(save.die,[2,16]);assert(save.passes);assert(!negated);
  }
  for(const other of ['poison','restrained','exhaustion','disease'])assert(!roll([other]).save.passes);
  s.effects[0].suppressed=true;
  assert.equal(hit(purity,s,'poison'),11);
  assert(!roll(['poisoned']).save.passes);
  assert(!purity.prevents(s,scene(s),'ally','disease'));
  assert.deepEqual(s.units.ally.conditions,[{id:'prior',kind:'disease'}]);
}
console.log('PASS Aura of Purity',each(purity,600,run),'paid casts, poison resistance, seven save conditions and disease prevention.');
