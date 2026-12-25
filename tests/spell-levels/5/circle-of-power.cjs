'use strict';
const assert=require('node:assert/strict');
const {each,boundaries,scene,p}=require('../4/aura-of-life.cjs');
const power=require('../../../campaign/spell-levels/5/circle-of-power.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
function run(s){
  boundaries(power,s,true);
  const roll=(diff={},dice=[3,15])=>{
    const event={key:'dex',dc:14,cover:0,magical:true,half:true,causes:[],...diff};
    return power.save(s,scene(s),'ally',event,()=>dice.shift());
  };
  function apply(diff,dice){
    const clone=structuredClone(s),result=roll(diff,dice);
    if(!result.negated)damage(clone,{id:'ally'},[{type:'cold',sum:11}],
      {savedHalf:result.save.passes&&diff.half!==false},()=>assert.fail());
    return s.units.ally.hp-clone.units.ally.hp;
  }
  assert.deepEqual(roll().save.die,[3,15]);
  assert.equal(apply({}),0);
  assert.equal(apply({},[1,2]),11);
  assert.equal(apply({magical:false},[15]),5);
  assert.equal(apply({magical:false}),11);
  assert(!roll({half:false}).negated);
  assert(!roll({disadvantage:true}).save.passes);
  assert.throws(()=>roll({magical:undefined}));
  s.units.ally.saveModifiers={dex:{advantage:1}};
  assert.deepEqual(roll().save.die,[3,15]);
  delete s.units.ally.saveModifiers;
  s.units.ally.autoFailSaves=['dex'];
  assert(roll().save.automatic);assert(!roll().negated);
  delete s.units.ally.autoFailSaves;
  s.units.ally.position=p(9);
  assert.equal(apply({},[15]),5);
}
console.log('PASS Circle of Power',each(power,600,run),'paid casts, magical saves, successful half-damage saves and exceptions.');
