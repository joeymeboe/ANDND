'use strict';
const assert=require('node:assert/strict');
const {each,host,p,focus,cold,scene}=require('./investiture-of-flame.cjs');
const rule=host('spell-levels/6/investiture-of-wind');
each(rule,p(2),({s,actor,other,next,hits,event,view})=>{
  assert.deepEqual(hits.map(h=>h.delta.damage),[3,6]);
  assert.deepEqual(next.lastInvestiture.rolls.map(r=>r.sides),[10,10,20,20]);
  assert.deepEqual(next.units[other].position,p(1));
  assert.deepEqual(next.units.guardian.position,p(5));
  assert.equal(rule.flight(s,actor),60);
  assert(rule.disadvantage(s,actor,{weaponAttack:true,ranged:true}));
  assert(!rule.disadvantage(s,actor,{weaponAttack:false,ranged:true}));
  assert.throws(()=>rule.aim(s,scene(s,actor,true),event));
  const bad=cold(s);bad.windOffers[actor]['2,0,0'].paths.guardian=[p(2)];
  assert.throws(()=>rule.aim(bad,view,event));
  const wall=scene(s,actor);
  wall.links=wall.links.map(e=>e.to.q===5?{...e,walk:false}:e);
  const stopped=rule.use(s,wall,event,()=>1);
  assert.deepEqual(stopped.units.guardian.position,p(4));
  assert.deepEqual(stopped.units[other].position,p(1));
  const huge=cold(s);huge.units.guardian.size='huge';
  huge.windOffers[actor]['2,0,0'].order=[other];
  const still=rule.use(huge,view,event,()=>1);
  assert.deepEqual(still.units.guardian.position,p(3));
  const high=cold(s);high.units[actor].position.z=3;
  const gone=focus.resolve(high,{actor,reason:'release',instance:2,revision:s.revision});
  assert.equal(rule.falls(high,gone,()=>p(0))[0].feet,15);
  gone.units[actor].otherFlight=true;
  assert.deepEqual(rule.falls(high,gone,()=>p(0)),[]);
},(s,actor,other)=>{
  s.units.guardian.size='large';
  s.windOffers={[actor]:{'2,0,0':{verified:true,actor,revision:s.revision,stamp:s.sceneStamp,
    contactFree:true,order:[other,'guardian'],paths:{[other]:[p(0)],guardian:[p(4),p(5)]}}}};
});
