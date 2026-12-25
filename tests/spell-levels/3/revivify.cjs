'use strict';
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,spec,bind,apply}=require('../../../campaign/spell-levels/3/revivify.cjs');
const C=require('../../../game/spell-components.js');
let count=0;
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {state:s,scene,other}=load(actor,'room',false);
  s.clock=100;s.sceneStamp='room';
  const e={actor,spell:id,rank,instance:'once',stamp:'room',revision:1,kind:'resolved',targets:[other]};
  const {target,material}=spec({rank}),components={verbal:true,somatic:true,material};
  const profile=s.casters[actor];
  assert.throws(()=>C.plan(profile,components));
  const diamond={id:'gift',type:'diamonds',quantity:1,owner:actor,copper:30000};
  profile.components.items.push(diamond);
  const receipt=C.plan(profile,components);
  assert.equal(receipt.consume,true);
  assert(!C.pay(profile,receipt).components.items.some(x=>x.id==='gift'&&x.quantity));
  assert.throws(()=>bind(scene(s,actor),actor,target,[other]));
  const u=s.units[other];
  Object.assign(u,{dead:true,diedAt:40,hp:0,deathSaves:{failure:3,success:0},missing:['hand'],
    conditions:[{kind:'unconscious',cause:'zero-hp'},{kind:'poisoned'}]});
  const proof={subject:other,at:40,touch:true,body:true,oldAge:false,willing:true,available:true,viable:true};
  assert.deepEqual(bind(scene(s,actor),actor,target,[other]).result.ids,[other]);
  const restored=apply(s,e,proof);
  assert.equal(restored.units[other].hp,1);assert.equal(restored.units[other].dead,false);
  assert.deepEqual(restored.units[other].missing,['hand']);assert.deepEqual(restored.units[other].conditions,[{kind:'poisoned'}]);
  assert.throws(()=>apply(restored,{...e,revision:2},proof));
  for(const change of [{oldAge:true},{willing:false},{available:false},{viable:false}])
    assert.deepEqual(apply(s,e,{...proof,...change}).units,s.units);
  for(const change of [{body:false},{willing:null},{touch:false},{at:39}])assert.throws(()=>apply(s,e,{...proof,...change}));
  for(const clock of [39,101])assert.throws(()=>apply({...s,clock},e,proof));
  count++;
}
console.log(JSON.stringify({id,count,seconds:60,hp:1,consumedCopper:30000}));
