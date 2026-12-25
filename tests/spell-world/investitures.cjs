'use strict';
const assert=require('node:assert/strict');
const {fixture,scene,none}=require('./authority.cjs');
const {p,cold}=require('./travel.cjs');
const {hash}=require('./knowledge.cjs');
const stride=require('../../campaign/spell-world/stride.cjs');
const motion=require('../../campaign/spell-world/motion.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const {stage,settle}=require('../../campaign/spell-world/falling.cjs');
const host={scene,terrain:()=>({ground:true,enemy:false})};
function test(actor){
  const {s,other}=fixture(actor,'tongues',3);
  const unit=s.units[actor];
  unit.position=p(3,0);s.units.watcher.position=p(12,0);
  const link=(spell,k=other)=>({spell,target:k,caster:k,instance:2,rank:6,concentration:true,start:100,until:700});
  const cmd=(n,kind)=>({stamp:'room',turn:n.turnNo,revision:n.revision,actor,kind,reviewed:true});
  function move(n,x,draw=none){
    return motion.leg(n,{...cmd(n,'walk'),to:p(x,0),feet:5},host,draw).world;
  }
  const base=(e=[],feet=30)=>stride.begin({...s,effects:e},actor,feet);
  const ice=link('investiture-of-ice'),flame=link('investiture-of-flame');
  const b=move(base([ice]),2);
  assert.equal(b.stride.spent,10);
  assert.equal(move(base([{...ice,suppressed:true}]),2).stride.spent,5);
  assert.equal(base([{...ice,slowed:[actor]}]).units[actor].remaining,15);
  for(const [type,material] of [['ice','ice'],['ice','snow'],['stone','earth'],['stone','stone']]){
    const st=base([link('investiture-of-'+type,actor)]);
    st.areas.site={...area([p(2,0)],{difficult:true}),natural:true,material};
    const normal=move(st,2);
    assert.equal(normal.stride.spent,5);assert(normal.areas.site.difficult);
    st.areas.site.natural=false;assert.equal(move(st,2).stride.spent,10);
  }
  const first=move(base([flame]),2,()=>4);
  assert.equal(first.units[actor].hp,11);assert.equal(first.revision,s.revision+2);
  const again=move(move(cold(first),3),2);
  assert.equal(again.units[actor].hp,11);
  const end=n=>motion.end(n,cmd(n,'end-turn'),host,()=>3).world;
  const done=end(again);assert.equal(done.units[actor].hp,8);assert.equal(end(done),done);
  const fast=base([link('haste')],5);
  fast.effects[0].target=actor;
  const spent=move(move(stride.refresh(fast),4),5);
  assert.equal(spent.stride.spent,10);spent.effects=[];
  assert.equal(stride.refresh(spent).units[actor].remaining,0);
  const wind=link('investiture-of-wind',actor);
  const fly={...link('fly'),target:actor,instance:3};
  const airborne=base([wind,fly]);
  airborne.units[actor].position={...p(3,0),z:3};
  const change=effects=>({...airborne,revision:airborne.revision+1,effects});
  for(const row of [wind,fly])assert(!stage(airborne,change([row]),none).pendingFall);
  const floor=()=>p(3,0),pending=stage(airborne,change([]),floor);
  assert.equal(pending.pendingFall.length,1);
  assert.throws(()=>settle({...pending,effects:[wind]},pending.revision,floor,()=>true,none));
  const impact=settle(cold(pending),pending.revision,floor,()=>true,()=>2);
  assert.equal(impact.units[actor].hp,13);assert(!impact.pendingFall);
  return {actor,digest:hash([b,done,spent,impact])};
}
console.log(JSON.stringify(['hero','ally'].map(test)));
