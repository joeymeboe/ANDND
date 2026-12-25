'use strict';
const assert=require('node:assert/strict');
const {host,each,start,cold,confirm,noRoll}=require('./protection-from-energy.cjs');
const {save}=host('spell-engine/saves');
const {earned}=require('../../dm-spell-earned.cjs');
const {next}=require('../../../game/spell-timing.js');
const id='beacon-of-hope';
const n=each(id,60,({other,rule},s)=>{
  for(const key of ['wis','death']){
    if(key==='death')s.units[other].hp=0;
    const dice=[3,17];
    assert.equal(save(s,other,key,10,0,()=>dice.shift()).kept,17);
  }
  assert.deepEqual(save(s,other,'int',10,0,()=>3).die,[3]);
  assert.equal(rule.amount(s,other,3,19),19);
  assert.equal(rule.amount(s,'guardian',3,19),3);
  s.effects[0].suppressed=true;
  assert.equal(rule.amount(s,other,3,19),3);
});
const f=start(id),{q,engine,state:s}=f;
s.units.ally.willing=false;s.units.ally.unseen=true;
for(let i=0;i<9;i++)s.units['extra-'+i]={...s.units.ally,position:{q:i%5,r:1+Math.floor(i/5),z:0}};
const all=Object.keys(s.units);
const many=confirm({...f,q:{...q,targets:all}});
assert.deepEqual(many.effects.map(e=>e.target),all);
const healer=earned('ally','mass-healing-word').caster;
s.casters.ally={...healer,components:cold(s.casters.hero.components)};
s.casters.ally.components.items=[];
const active=confirm(f);
active.turn=next(active.turn,'ally');
active.units.ally.unseen=false;
active.units.hero.hp=30;active.units.ally.hp=30;
const healing={...q,id:'mass-healing-word',actor:'ally',revision:2};
function restore(targets,draw,state=active){
  return confirm({other:'hero',state,engine,q:{...healing,targets}},draw);
}
const mixed=restore(['hero','ally'],()=>1);
assert.deepEqual(mixed.last.rolls,[{sides:4,value:1}]);
assert.deepEqual([mixed.units.hero.hp,mixed.units.ally.hp],[35,38]);
const full=restore(['ally'],noRoll);
assert.deepEqual(full.last.rolls,[]);assert.equal(full.units.ally.hp,38);
for(const diff of [{hp:97},{noHealing:true},{type:'undead'}]){
  const before=cold(active);Object.assign(before.units.ally,diff);
  assert.equal(restore(['ally'],noRoll,before).units.ally.hp,diff.hp?100:30);
}
console.log('PASS',id,n,'slot cases, 12 selected, Wisdom and death save advantage, paid mixed and maximized healing.');
