'use strict';
const {assert,setup,run,paid,view}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/negative-energy-flood.cjs');
run(h,()=>{},({other},s)=>{
  assert.equal(s.units[other].hp,105);assert.equal(s.last.rolls.length,6);
  assert(!s.floodDeaths);
},()=>{
  const f=setup(h),u=f.s.units[f.other];
  assert.equal(paid(f,n=>n===20?20:3).units[f.other].hp,113);
  u.type='undead';
  const out=paid(f);assert.equal(out.units[f.other].temp,7);assert.equal(out.last.rolls.length,5);
  u.temp=4;
  const pending=paid(f),e={actor:f.other,revision:2,instance:2,replace:true,authorized:true};
  const after=h.choose(pending,e);
  assert.equal(after.units[f.other].temp,7);
  assert.equal(h.choose(pending,{...e,replace:false}).units[f.other].temp,4);
  assert.throws(()=>h.choose(after,e));
  const lethal=setup(h);
  lethal.q.targets=['guardian'];Object.assign(lethal.s.units.guardian,{hp:2,maxHp:8});
  const dead=paid(lethal);
  assert.deepEqual(dead.floodDeaths,[{caster:lethal.actor,instance:2,target:'guardian',turn:2}]);
  const r={revision:2,instance:2,startVerified:true,placementVerified:true,templateVerified:true,
    unit:{id:'risen',type:'undead',hp:22,maxHp:22,place:'room',position:dead.units.guardian.position},template:'zombie'};
  assert.throws(()=>h.rise(dead,r));dead.turnSerial++;
  const arrived=h.rise(dead,r);
  assert.deepEqual(h.pursuit(arrived,'risen',view(arrived)),[lethal.other]);
  assert.throws(()=>h.rise(arrived,{...r,revision:3}));
  const down=setup(h);down.s.units[down.other].hp=3;
  assert(!paid(down).floodDeaths);
});
