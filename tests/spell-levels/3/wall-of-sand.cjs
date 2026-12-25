'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none}=require('../6/arcane-gate.cjs');
const {next}=require('../../../game/spell-timing.js');
const Z=require('../../../campaign/spell-world/zones.cjs');
const h=require('../../../campaign/spell-levels/3/wall-of-sand.cjs');
const ray={visible:true,clear:true,cover:0};
function each(run){
  console.log(JSON.stringify(['hero','ally'].flatMap(k=>[3,4,5,6,7].map(rank=>run(k,rank))),null,2));
}
function turn(s,actor){
  const n=cold(s);n.turn=next(n.turn,actor);n.turnNo++;n.revision++;
  return n;
}
function walk(s,actor,to,draw=none){
  return Z.step(s,follow(s,actor,{kind:'walk',to}),draw);
}
module.exports={fixture,commit,follow,denied,release,p,cold,none,each,turn,walk,ray};
function run(actor,rank){
  const a={shape:'line',ground:true,clearance:true,axis:'r',feet:25,start:p(2,0)};
  const f=fixture(h,actor,rank,a),{other,s}=f;
  a.start=p(19,0);denied(f);a.start=p(2,0);
  a.ground=false;denied(f);a.ground=true;
  a.feet=35;denied(f);a.feet=25;
  s.blocked=2;denied(f);delete s.blocked;
  const {next,report}=commit(f),n=turn(next,other);
  const line=[p(1,0),p(2,0),p(3,0),p(4,0)];
  assert.deepEqual(Z.sight(n,'room',line,ray),{...ray,visible:false});
  assert(!Z.perception(n,other).blinded);
  n.units[other].remaining=14;assert.throws(()=>walk(n,other,p(2,0)));
  n.units[other].remaining=35;
  const first=walk(n,other,p(2,0)).world,second=walk(cold(first),other,p(3,0)).world;
  assert.equal(first.units[other].remaining,20);assert(Z.perception(first,other).blinded);
  assert.equal(second.units[other].remaining,5);assert(Z.perception(second,other).blinded);
  const out=walk(second,other,p(4,0)).world;
  assert.equal(out.units[other].remaining,0);assert(!Z.perception(out,other).blinded);
  const suppressed=cold(first);suppressed.effects.at(-1).suppressed=true;
  for(const off of [suppressed,release(first,actor),{...first,clock:700}]){
    assert(!Z.perception(off,other).blinded);assert.deepEqual(Z.sight(off,'room',line,ray),ray);
    assert.equal(walk(off,other,p(3,0)).world.units[other].remaining,15);
  }
  return {...report,steps:[15,15,5],blind:[false,true,true,false]};
}
if(require.main===module)each(run);
