'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none,each,turn,walk}=require('./wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/3/hunger-of-hadar.cjs');
const Z=require('../../../campaign/spell-world/zones.cjs');
function run(actor,rank){
  const a={center:p(4,0),coverageReviewed:true,fringe:[p(8,0)]};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  a.center=p(31,0);denied(f);a.center=p(4,0);
  s.blocked=4;denied(f);s.blocked=5;
  const {next,report}=commit(f),n=turn(next,other);
  assert(!Z.perception(n,'watcher').blinded);
  assert(Z.perception(n,other).blinded);
  assert.equal(Z.illumination(n,'room',p(4,0),'bright'),'none');
  assert.equal(Z.illumination(n,'room',p(9,0),'bright'),'bright');
  assert.equal(walk(n,other,p(2,0)).world.units[other].remaining,20);
  const noise=(feet,hears=true)=>h.audible(n,follow(n,other,{feet,hears}));
  assert(noise(30));assert(!noise(31));assert(!noise(5,false));
  const event=(t,kind)=>follow(t,other,{kind});
  const first=h.start(cold(n),event(n,'start'),()=>3);
  assert.equal(first.world.units[other].hp,94);assert.equal(first.events[0].part.type,'cold');
  assert.throws(()=>h.start(first.world,event(first.world,'start'),none));
  const failed=h.end(cold(first.world),event(first.world,'end'),d=>d===20?1:4);
  assert.equal(failed.world.units[other].hp,86);assert.equal(failed.events[0].part.type,'acid');
  assert.throws(()=>h.end(failed.world,event(failed.world,'end'),none));
  const passed=h.end(first.world,event(first.world,'end'),d=>d===20?20:4);
  assert.equal(passed.world.units[other].hp,94);assert(passed.events[0].negated);
  const partial=cold(n);
  partial.units[other].position=p(8,0);partial.units[other].resist=['cold'];
  assert(!Z.perception(partial,other).blinded);
  assert.equal(h.start(partial,event(partial,'start'),()=>3).world.units[other].hp,97);
  for(const gone of [release(n,actor),{...n,clock:160}]){
    assert(!Z.perception(gone,other).blinded);assert.throws(()=>h.start(gone,event(gone,'start'),none));
    assert.equal(Z.illumination(gone,'room',p(4,0),'bright'),'bright');
  }
  return {...report,grant:n.casters[actor].cls,cold:6,resisted:3,acid:[8,0],heardFeet:30};
}
if(require.main===module)each(run);
