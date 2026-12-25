'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {pay,event,cold,none,p,turn}=require('../spell-levels/3/magic-circle.cjs');
const temple=require('../../campaign/spell-levels/7/temple-of-the-gods.cjs');
const mirage=require('../../campaign/spell-levels/7/mirage-arcane.cjs');
const motion=require('../../campaign/spell-world/motion.cjs');
const stride=require('../../campaign/spell-world/stride.cjs');
const raw=require('../../campaign/spell-world/movement.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
function run(f,caster,rule){
  const actor=f.other,place='room';
  const {n}=pay(f),start=stride.begin(turn(n,actor),actor,30);
  const at=(s,extra={})=>event(s,actor,{caster,...extra});
  const step=(s,to,draw=none,extra={})=>motion.leg(s,at(s,{kind:'walk',permitted:true,
    contactFree:true,to,...extra}),{},draw);
  const enter=(s,draw=none)=>step(s,p(2,0),draw);
  const pre=cold(start),map=start.places[place];
  const bare=s=>raw.step(s,map,{subject:actor,kind:'walk',revision:s.revision,path:[p(2,0)],
    reviewed:true,instance:4,contactFree:true,permitted:true});
  assert.throws(()=>bare(start));assert.throws(()=>step(start,p(2,0),none,{instance:12}));
  assert.throws(()=>step(start,p(2,0),none,{kind:'forced',feet:5}));
  const route={from:start.sceneStamp,to:'next',mode:'room',next:actor,seconds:0,cells:map.cells,allowed:true,
    anchors:Object.fromEntries(Object.entries(start.units).map(([k,u])=>[k,k===actor?p(2,0):u.position]))};
  assert.throws(()=>transfer(start,route));
  const clear=cold(start);delete clear.wards;
  eq(transfer(clear,route).sceneStamp,'next');eq(bare(clear).world.units[actor].position,p(2,0));
  if(rule===temple){
    assert.throws(()=>enter(start));
    const open=temple.toggle(start,at(start,{open:true,permitted:true,reachable:true}));
    assert.throws(()=>bare(open));
    let rolls=0;
    const die=x=>sides=>{eq(sides,20);rolls++;return x};
    const lost=enter(open,die(1));
    assert(!lost.save.passes);eq(lost.world.stride.spent,0);assert.throws(()=>enter(lost.world));
    const hit=enter(cold(open),die(20));assert(hit.save.passes);eq(hit.world.stride.spent,5);
    const back=step(cold(hit.world),p(1,0));eq(back.world.stride.spent,10);eq(rolls,2);
    eq(start,pre);return {caster,id:rule.id,rolls,closed:true,spent:[0,5,10]};
  }
  const entry=enter(cold(start)).world;eq(entry.stride.spent,10);
  assert.throws(()=>step(entry,p(2,1)));
  const carrying=mirage.take(entry,at(entry,{item:'reed',accessible:true,interactionApproved:true}));
  const next=step(cold(carrying),p(3,0)).world;eq(next.stride.spent,15);
  const back=step(cold(carrying),p(1,0)).world;eq(back.stride.spent,15);
  eq(back.wards['ward-4'].pieces,[]);eq(next.places,start.places);
  eq(start,pre);return {caster,id:rule.id,spent:[10,15],propLeft:true};
}
console.log(JSON.stringify([
  run(require('../spell-levels/7/temple-of-the-gods.cjs').prepare('ally'),'ally',temple),
  run(require('../spell-levels/7/mirage-arcane.cjs').prepare('hero'),'hero',mirage)
]));
