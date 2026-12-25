'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,each,turn,walk}=require('./wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/3/wind-wall.cjs');
const {graph}=require('../../../campaign/spell-world/geometry.cjs');
function run(actor,rank){
  const a={ground:true,clearance:true,path:[p(2,0),p(2,1),p(2,2),p(3,2)]};
  const f=fixture(h,actor,rank,a),{other,s}=f;
  a.path.push(p(7,2));denied(f);a.path.pop();
  a.path.push(p(2,2));denied(f);a.path.pop();
  s.units.watcher.position=p(2,2);s.units.watcher.saves.str=0;
  s.units.second={...cold(s.units.watcher),position:p(3,2)};
  s.units.leaf={position:p(2,1),place:'room',kind:'object',loose:true,lightweight:true,occupies:false};
  const g=s.places.room;
  g.cells.push(p(2,1,1));g.links.push({from:p(2,1),to:p(2,1,1),walk:false,spread:true,feet:5});
  const {next,report}=commit(f,(die,i)=>die===20?(i===3?1:20):5);
  assert.equal(next.units.watcher.hp,85);assert.equal(next.units.second.hp,93);assert.equal(next.last.rolls.length,5);
  const n=turn(next,other),path=[p(1,0),p(2,0),p(3,0)];
  assert.equal(h.projectile(n,'room',path,'ordinary').automaticMiss,true);
  for(const kind of ['siege','boulder'])assert(!h.projectile(n,'room',path,kind).automaticMiss);
  assert.equal(graph(h.gases(n,'room')).edge(path[0],path[1]).spread,false);
  const u=n.units[other];
  Object.assign(u,{flying:true,size:'small',gaseous:false});assert.throws(()=>walk(n,other,p(2,0)));
  u.size='medium';u.gaseous=true;assert.throws(()=>walk(n,other,p(2,0)));
  u.gaseous=false;assert.equal(walk(n,other,p(2,0)).world.units[other].hp,100);
  u.flying=false;u.size='tiny';assert.equal(walk(n,other,p(2,0)).world.units[other].remaining,25);
  const lift=follow(n,other,{object:'leaf',path:[p(2,1,1)],arrivalApproved:true});
  const risen=h.lift(cold(n),lift);assert.deepEqual(risen.units.leaf.position,p(2,1,1));assert.throws(()=>h.lift(risen,lift));
  const held=cold(n);held.units.leaf.heldBy=actor;assert.throws(()=>h.lift(held,lift));
  for(const off of [release(n,actor),{...n,clock:160}]){
    assert.equal(h.projectile(off,'room',path,'ordinary').automaticMiss,false);
    assert.equal(graph(h.gases(off,'room')).edge(path[0],path[1]).spread,true);
  }
  return {...report,appearance:[15,7],entry:0,liftFeet:5,deflected:'ordinary'};
}
if(require.main===module)each(run);
