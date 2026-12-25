'use strict';
const {assert,setup,run,paid,point}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/synaptic-static.cjs');
function aim(f){
  f.q.targets=[];f.q.point=point(8);f.s.units.guardian.hidden=true;
  f.s.units[f.other].scores.int=2;
  return f;
}
run(h,aim,({actor,other},out)=>{
  assert.deepEqual([actor,other,'guardian'].map(k=>out.units[k].hp),[120,120,96]);
  assert.equal(out.last.rolls.length,9);
  for(const t of ['attack','check','concentration'])assert.equal(h.penalty(out,'guardian',t,()=>4),4);
  assert.equal(h.penalty(out,'guardian','save',()=>assert.fail()),0);
  out.turn.active='guardian';out.turnSerial++;
  const e={actor:'guardian',turn:out.turnSerial,instance:out.revision,endVerified:true,attempt:true,revision:out.revision};
  const failed=h.endTurn(out,e,()=>1).state;
  assert.throws(()=>h.endTurn(failed,{...e,revision:failed.revision},()=>20));
  failed.turnSerial++;
  const cleared=h.endTurn(failed,{...e,turn:failed.turnSerial,revision:failed.revision},()=>20).state;
  assert.equal(h.penalty(cleared,'guardian','check',()=>assert.fail()),0);
},()=>{
  const f=aim(setup(h));f.s.units[f.other].scores.int=3;
  const saved=paid(f,n=>n===20?20:3);
  assert.equal(saved.units[f.other].hp,108);assert.deepEqual(saved.effects,[]);
  const both=paid(f);assert.equal(both.last.rolls.length,10);assert.equal(both.effects.length,2);
  both.clock=60;assert.equal(h.penalty(both,f.other,'attack',()=>assert.fail()),0);
  delete f.s.units.guardian.scores;
  assert.throws(()=>f.engine.quote(f.s,f.q));
});
