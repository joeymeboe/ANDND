'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none,turn}=require('./wall-of-sand.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const h=require('../../../campaign/spell-levels/3/call-lightning.cjs');
function each(rule,run){
  console.log(JSON.stringify(['hero','ally'].flatMap(actor=>
    Array.from({length:8-rule.level},(_,i)=>run(actor,i+rule.level))),null,2));
}
module.exports={fixture,commit,follow,denied,release,p,cold,none,turn,scene,each};
function run(actor,rank){
  const a={cloud:p(0,0,24),surveyed:true,clearRadius:60,clearHeight:10,
    outdoors:true,storm:true,verticalClear:true,point:p(5,0)};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  s.places.room.cells.push(a.cloud,p(0,0,8),p(0,0,25),p(1,0,8));
  a.cloud=p(0,0,25);denied(f);a.cloud=p(1,0,8);denied(f);a.cloud=p(0,0,0);denied(f);
  a.cloud=p(0,0,24);
  s.units.watcher.hidden=true;s.units[other].position=p(6,0);
  a.point=p(13,0);denied(f);a.point=p(5,0);
  a.verticalClear=false;denied(f);a.verticalClear=true;
  s.blocked=5;denied(f);delete s.blocked;
  const count=rank+1;
  const {next,report}=commit(f,(d,i)=>d===20?(i===count?20:1):3);
  assert.equal(next.units.watcher.hp,100-3*count);
  assert.equal(next.units[other].hp,100-Math.floor(3*count/2));
  assert.equal(next.last.rolls.length,count+2);
  const cmd=t=>follow(t,actor,{point:p(12,0),verticalClear:true});
  assert.throws(()=>h.repeat(next,cmd(next),scene(next,actor),none));
  const n=turn(next,actor);n.units.watcher.position=p(12,1);
  const cast=t=>h.repeat(t,cmd(t),scene(t,actor),d=>d===20?1:3);
  const r=cast(cold(n));assert.deepEqual(r,cast(n));assert.equal(r.world.turn.actions,0);
  assert.equal(r.world.units.watcher.hp,100-6*count);
  assert.deepEqual(r.world.casters,n.casters);assert.throws(()=>cast(r.world));
  for(const off of [release(n,actor),{...n,clock:700}])assert.throws(()=>cast(off));
  const record={...report,stormDice:count,second:3*count,repeatSlot:0};
  if(rank===3){
    a.storm=false;a.cloud=p(0,0,8);
    const ordinary=commit(f,d=>d===20?1:3);assert.equal(ordinary.next.units.watcher.hp,91);
    record.ordinary=ordinary.report.journal;
    record.failed=[];
    for(const [clearRadius,clearHeight,block] of [[59,10,false],[60,9,false],[60,10,true]]){
      Object.assign(a,{clearRadius,clearHeight});
      if(block)s.blocked=0;
      const lost=commit(f);assert(lost.next.last.local.failed);assert(!lost.next.effects.length);
      record.failed.push(lost.report.journal);
    }
  }
  return record;
}
if(require.main===module)each(h,run);
