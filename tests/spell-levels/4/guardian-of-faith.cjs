'use strict';
const {assert,point:p,cold,view,setup,run,paid}=require('../../dm-spell-instant.cjs');
const rule=require('../../../campaign/spell-levels/4/guardian-of-faith.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const {step}=require('../../../campaign/spell-world/movement.cjs');
function build({s,q,other}){
  s.turnNo=3;s.areas={};s.units[other].position=p(12);
  Object.assign(s.units.guardian,{saves:{dex:0},position:p(7),remaining:90});
  for(const q of [3,4])s.places.room.cells.push({...p(q),r:1});
  Object.assign(s.localChoice,{kind:'guardian',placementReviewed:true,position:p(3),place:'room'});
  q.targets=[];q.decision=s.localChoice.token;
}
function verify({actor},out){
  assert.equal(out.turn.actions,0);assert.deepEqual(out.last.rolls,[]);
  assert.equal(out.effects.length,1);
  const [link]=out.effects;
  assert.equal(link.caster,actor);assert(!link.concentration);
  assert.equal(link.until,28800);assert.equal(link.cells.length,4);
  assert(rule.occupies(out,'room',{...p(4),r:1}));assert(!rule.occupies(out,'room',p(5)));
  assert(!rule.occupies(out,'other',p(3)));
  assert.equal(out.units.guardian.hp,120);
}
function move(before,q,roll,kind='walk'){
  const {world}=step(before,before.places.room,{subject:'guardian',kind,path:[p(q)],feet:5,revision:before.revision});
  const scene={...view(world),revision:world.revision};
  const result=rule.contact(before,world,scene,'guardian',2,()=>{
    assert(roll);return roll;
  });
  return {world,result};
}
function edges(){
  const f=setup(rule),{s,q,engine}=f;build(f);
  for(const change of [t=>t.localChoice.revision++,t=>t.localChoice.placementReviewed=false,
    t=>t.localChoice.position=p(7),t=>t.blocked=true,t=>t.units.guardian.position={...p(4),r:1}]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
  const cast=paid(f);
  let m=move(cast,6,1);
  assert.equal(m.result.spent,20);assert.equal(m.world.units.guardian.hp,100);
  assert.deepEqual(move(cold(cast),6,1),m);
  m=move(m.world,5,null);assert.equal(m.result,null);
  m.world.turnNo++;m=move(m.world,6,20,'forced');assert.equal(m.result.spent,30);
  m.world.turnNo++;m=move(m.world,5,1);assert.equal(m.result.spent,50);
  m.world.turnNo++;m=move(m.world,6,1);
  assert.equal(m.result.spent,70);assert.equal(m.world.units.guardian.hp,50);
  assert.deepEqual(m.world.effects,[]);
  const resistant=cold(cast);resistant.units.guardian.resist=['radiant'];
  assert.throws(()=>move(resistant,6,1));
  s.localChoice.accounting='actual';s.units.guardian.resist=['radiant'];
  assert.equal(move(paid(f),6,1).result.spent,10);
  s.localChoice.accounting='outgoing';
  assert.equal(move(paid(f),6,1).result.spent,20);
  const suppressed=cold(cast);suppressed.effects[0].suppressed=true;
  assert.equal(move(suppressed,6,null).result,null);
  advance(cast,28800);assert(!rule.occupies(cast,'room',p(3)));
}
run(rule,build,verify,edges);
