'use strict';
const assert=require('node:assert/strict');
const {wall,blocked,land,restricted}=require('../../campaign/spell-world/space.cjs');
const {rail,grid,p}=require('./geometry.cjs');
const {graph}=require('../../campaign/spell-world/geometry.cjs');
function setup(){
  const {cells,links,connect}=grid([rail(7),rail(7,1)]);
  for(let i=0;i<7;i++)connect(p(i,0),p(i,1));
  return {revision:1,walls:{},places:{room:{cells,links,authorized:true},closed:{cells,links,authorized:false}},
    units:{hero:{place:'room',position:p(0,0),items:['pack']},ally:{place:'room',position:p(1,0)},
      secret:{place:'room',position:p(6,0),hidden:true}}};
}
const arrive=(q,r=0)=>[{id:'hero',position:p(q,r)},{id:'ally',position:p(q+1,r)}];
function verify(){
  const s=setup(),start=structuredClone(s);
  const fail=land(s,1,'room',arrive(5));
  assert.deepEqual(fail.affected,['hero','ally']);assert.equal(fail.arrived,false);
  assert.deepEqual(fail.state.units,s.units);
  assert.throws(()=>land(fail.state,1,'room',arrive(2)));
  const pass=land(s,1,'room',arrive(4));
  assert(pass.arrived);
  assert.deepEqual(pass.state.units.hero.items,['pack']);
  assert.deepEqual(land(pass.state,2,'room',arrive(0)).state.units,s.units);
  assert.throws(()=>land(s,1,'closed',arrive(2)));
  assert(!land(s,1,'room',arrive(6,1)).arrived);
  const barrier={place:'room',edges:[[p(2,0),p(3,0)],[p(2,1),p(3,1)]]};
  const raised=wall(s,1,'force',barrier);
  assert(blocked(raised,'room',p(3,0),p(2,0),'ray'));
  assert(!graph(restricted(raised,'room')).edge(p(3,0),p(2,0)).walk);
  assert.deepEqual(graph(restricted(raised,'room')).burst(p(2,0),10).filter(c=>c.q>=3),[]);
  assert(land(raised,2,'room',arrive(4)).arrived);
  assert.throws(()=>wall(raised,1,'force',null));
  const cleared=wall(JSON.parse(JSON.stringify(raised)),2,'force',null);
  assert.deepEqual(restricted(cleared,'room'),s.places.room);
  raised.units.hero.width=2;cleared.units.hero.width=2;
  assert(!land(raised,2,'room',arrive(2).slice(0,1)).arrived);
  assert(land(cleared,3,'room',arrive(2).slice(0,1)).arrived);
  assert(!land(cleared,3,'room',arrive(2)).arrived);
  assert.deepEqual(s,start);
  console.log('PASS ordered two-seat landings, concealed blocker, out-of-bounds, restricted destination, 2x2 footprint, both wall directions, teleport and restored removal.');
}
if(require.main===module)verify();
module.exports={setup,arrive,p};
