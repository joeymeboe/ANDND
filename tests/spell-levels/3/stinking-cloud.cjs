'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none,each,turn,ray}=require('./wall-of-sand.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const h=require('../../../campaign/spell-levels/3/stinking-cloud.cjs');
const Z=require('../../../campaign/spell-world/zones.cjs');
function run(actor,rank){
  const a={center:p(3,0),coverageReviewed:true,fringe:[p(7,0)]};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  a.center=p(19,0);denied(f);a.center=p(3,0);
  a.coverageReviewed=false;denied(f);a.coverageReviewed=true;
  // A direct connection is closed. The 20-foot route through the next row remains open.
  const g=s.places.room;
  for(const x of g.links)if(!x.from.r&&!x.to.r&&x.from.q+x.to.q===5)x.spread=false;
  s.units[other].needsBreath=true;
  const {next,report}=commit(f),n=turn(next,other);
  assert(Z.perception(n,other).obscured);
  assert.deepEqual(Z.sight(n,'room',[p(1,0),p(2,0)],ray),{...ray,visible:false});
  const start=t=>follow(t,other,{kind:'start'});
  const lose=h.start(cold(n),start(n),()=>1);
  assert(!lose.save.passes);assert.equal(lose.world.turn.actions,0);assert.equal(lose.world.turn.bonus,true);
  assert.throws(()=>h.start(lose.world,start(lose.world),none));
  const resist=h.start(n,start(n),()=>20);assert.equal(resist.world.turn.actions,1);
  for(const edit of [u=>u.needsBreath=false,u=>u.immune=['poison']]){
    const m=cold(n);edit(m.units[other]);
    assert(h.start(m,start(m),none).save.automatic);
  }
  const fringe=cold(n);fringe.units[other].position=p(7,0);
  assert(Z.perception(fringe,other).obscured);assert.throws(()=>h.start(fringe,start(fringe),none));
  const wind=(mph,sec)=>{
    const t=cold(n);advance(t,sec);
    return h.disperse(t,follow(t,actor,{mph,since:n.clock,sustained:true}));
  };
  for(const [mph,sec] of [[9,24],[10,23],[19,6],[20,5]])assert.throws(()=>wind(mph,sec));
  for(const gone of [wind(10,24),wind(20,6),release(n,actor),{...n,clock:160}])
    assert(!Z.perception(gone,other).obscured);
  return {...report,windSeconds:[24,6],failedActions:0,passedActions:1,automatic:2};
}
if(require.main===module)each(run);
