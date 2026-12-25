'use strict';
// Only the joined World boundaries. The spell owner's effect checks stand.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,follow,commit,p,turn,cold,none}=require('../spell-levels/3/wall-of-sand.cjs');
const {scene}=require('./authority.cjs');
const h=require('../../campaign/spell-levels/2/cloud-of-daggers.cjs');
const contacts=require('../../campaign/spell-world/contacts.cjs');
const stride=require('../../campaign/spell-world/stride.cjs');
const {speed}=require('../../campaign/spell-world/altitude.cjs');
const {leg}=require('../../campaign/spell-world/motion.cjs');
const {clear}=require('../../campaign/spell-world/transition.cjs');
function run(actor){
  const f=fixture(h,actor,2,{center:p(1,0)},7,1),{other}=f;
  f.s.turnSerial=1;
  const {next}=commit(f),start=s=>contacts.start(s,{...turn(s,other),turnSerial:s.turnSerial+1},scene);
  const first=start(next),pending=first.world;
  assert(!next.pendingContacts&&pending.pendingContacts.length===1);
  eq(pending.units[other].hp,100);assert.throws(()=>start(pending));
  const finish=(s,draw=none)=>contacts.settle(s,s.revision,scene,draw);
  const shifted=cold(pending);shifted.units[other].position=p(2,0);
  assert.throws(()=>finish(shifted));
  const changed=cold(pending);changed.pendingContacts[0].instance++;
  assert.throws(()=>finish(changed));
  let spent=0;
  const draw=d=>{eq(d,4);spent++;return 2};
  const hit=finish(cold(pending),draw);eq(hit.result.length,1);eq(spent,4);
  eq(hit.world.units[other].hp,92);assert.throws(()=>finish(hit.world));
  function move(s,q,die=none,kind='walk'){
    return leg(s,follow(s,other,{kind,to:p(q,0),feet:5}),{scene},die);
  }
  const outside=move(hit.world,2).world;
  const inside=move(cold(outside),1,draw,actor==='hero'?'walk':'forced');
  eq(inside.world.units[other].hp,84);eq(spent,8);
  const again=move(move(inside.world,2).world,1);eq(again.events,[]);eq(spent,8);
  const stopped=['pendingBlast','pendingWhirlwindThrow','pendingWhirlwindFalls','pendingLevitation',
    'shuntVerdict','suspendedShunt'];
  for(const key of stopped){
    const s={...outside,[key]:[{}]};assert.throws(()=>move(s,3));assert.throws(()=>clear(s,0));
    assert.throws(()=>start(s));
  }
  const shunt=cold(outside);shunt.shunted={[actor]:{actor}};
  assert.throws(()=>clear(shunt,0));
  for(const spell of ['whirlwind','reverse-gravity','delayed-blast-fireball']){
    const s=cold(outside);
    s.effects.push({spell,start:s.clock,until:s.clock+8});
    clear(s,7);assert.throws(()=>clear(s,8));
  }
  const pain=cold(outside);
  pain.effects.push({spell:'power-word-pain',target:other,caster:actor,start:pain.clock,until:null});
  eq(speed(pain,other,60),10);eq(speed(pain,other,5),5);
  const limited=stride.begin(pain,other,30);eq(limited.units[other].remaining,10);
  const last=move(move(limited,3).world,4).world;
  eq(last.units[other].remaining,0);
  assert.throws(()=>move(last,3));
  last.effects.at(-1).suppressed=true;eq(speed(last,other,60),60);
  eq(stride.refresh(cold(last)).units[other].remaining,20);
  return {actor,first:92,entry:84,reentry:84,spent,holds:stopped,flight:10,walk:10,restored:20};
}
console.log(JSON.stringify(['hero','ally'].map(run)));
