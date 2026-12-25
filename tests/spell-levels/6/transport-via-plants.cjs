'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('../../spell-world/travel.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,cross,expire}=require('../../../campaign/spell-levels/6/transport-via-plants.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,e}=setup(actor,id,rank);
  const plant={position:p(2,0),largeOrLarger:true,inanimate:true,alive:true};
  s.plants={tree:{...plant,place:'room'},exit:{...plant,place:'hall',arrivals:[p(3,0)]}};
  const pair={actor,stamp:'room',from:'tree',to:'exit',permitted:true,clear:true,revision:1};
  for(const change of [n=>n.plants.tree.inanimate=false,n=>n.plants.tree.largeOrLarger=false,
    n=>n.units[actor].knownPlants=[],n=>n.places.hall.plane='other',n=>n.plants.tree.position=p(3,0)])
  {const n=cold(s);change(n);assert.throws(()=>apply(n,e,pair))}
  const active=apply(s,e,pair);
  assert.deepEqual(active.units,s.units);
  const q={revision:2,actor:other,stamp:'room',instance:e.instance};
  const proof={...pair,revision:2,actor:other,canEnter:true,arrival:p(3,0)};
  const moved=cross(cold(active),q,proof);
  assert.equal(moved.units[other].remaining,10);assert.equal(moved.units[other].place,'hall');
  assert.deepEqual(moved.units[actor],s.units[actor]);assert.deepEqual(moved.effects,s.effects);
  assert.throws(()=>cross(moved,{...q,revision:3},{...proof,revision:3}));
  assert.throws(()=>cross(moved,{...q,revision:3},{...proof,revision:3,from:'exit',to:'tree'}));
  for(const change of [n=>n.clock=106,n=>n.places.hall.authorized=false,n=>n.units[other].remaining=4,
    n=>n.plants.exit.alive=false,n=>n.plants.exit.position=p(3,0),n=>Object.assign(n.units.watcher,{place:'hall',position:p(3,0)})])
  {const n=cold(active);change(n);assert.throws(()=>cross(n,q,proof))}
  assert.deepEqual(expire({...moved,clock:106}).linksBySpell,{});
  results.push({actor,rank,opened:s.clock,expired:106,cost:5,passengers:1});
}
console.log(JSON.stringify(results));
