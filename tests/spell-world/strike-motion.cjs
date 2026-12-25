'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {setup,p,cold}=require('./travel.cjs');
const {pilot}=require('../spell-engine/pilot.cjs');
const {scene,none}=require('./authority.cjs');
const {hash}=require('./knowledge.cjs');
const {begin,refresh}=require('../../campaign/spell-world/stride.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const {leg}=require('../../campaign/spell-world/motion.cjs');
const Z=require('../../campaign/spell-levels/1/zephyr-strike.cjs');
const B=require('../../campaign/spell-levels/0/booming-blade.cjs');
function test(k){
  const {s:world,other}=setup(k,Z.id,1),{state}=pilot(k);
  const s={...state,...world,context:'room',turnNo:1,areas:{}};
  for(const u of Object.values(s.units))Object.assign(u,{maxHp:15,grounded:true,
    type:'humanoid',conditions:[],conditionImmunities:[],saves:{wis:0},conSave:2});
  s.units[other].position=p(26,0);s.units.watcher.position=p(25,0);
  s.effects=[{spell:Z.id,caster:k,target:k,concentration:true,instance:5,start:100,until:160,rank:1}];
  const miss=begin(s,k,15);
  eq(miss.units[k].remaining,15);
  Z.use(miss,{zephyr:5,actor:k,turn:1,verified:true,weaponAttack:true,hit:false,critical:false},none);
  eq(refresh(miss).units[k].remaining,45);assert(Z.mobility(miss,k).preventsOpportunity);
  function walk(st,n,extra={},draw=none){
    return leg(st,{actor:k,kind:'walk',to:p(n,0),turn:st.turnNo,reviewed:true,revision:st.revision,
      stamp:st.sceneStamp,...extra},{scene},draw);
  }
  let moved=cold(miss);
  for(let i=1;i<=9;i++)moved=walk(moved,i).world;
  eq(moved.units[k].remaining,0);eq(moved.stride.spent,45);
  assert.throws(()=>walk(moved,10));moved.effects=[];eq(refresh(moved).units[k].remaining,0);
  const dead=cold(miss);dead.effects[0].suppressed=true;
  eq(refresh(dead).units[k].remaining,15);assert(!Z.mobility(dead,k).preventsOpportunity);
  const link={spell:B.id,caster:other,target:k,rank:0,start:100,until:null,expires:4,instance:3,count:2};
  const x=begin({...s,effects:[link]},k,15),before=hash(x);
  assert.throws(()=>walk(x,1));
  const compelled=walk(x,1,{voluntary:false});eq(compelled.events,[]);eq(compelled.world.stride.spent,5);
  const forced=walk(x,1,{kind:'forced',feet:5});eq(forced.events,[]);eq(forced.world.stride.spent,0);
  const compete={...x,areas:{hazard:area([p(1,0)],{onEntry:true})}};
  assert.throws(()=>walk(compete,1,{voluntary:true}));
  const staged=compelled.world;staged.areas={rubble:area([p(2,0)],{difficult:true})};
  const hit=input=>walk(input,2,{voluntary:true},(d,i)=>{eq(d,8);return [3,4][i]});
  const n=hit(staged);eq(n,hit(cold(staged)));eq(n.world.units[k].hp,8);eq(n.events.length,1);
  eq(n.world.stride.spent,15);eq(n.world.units[k].remaining,0);eq(n.world.units[k].position,p(2,0));
  assert(!n.world.effects.some(r=>r.spell===B.id));eq(hash(x),before);
  return {actor:k,missFeet:moved.stride.spent,thunder:7,remaining:0,digest:hash(n)};
}
console.log(JSON.stringify(['hero','ally'].map(test)));

