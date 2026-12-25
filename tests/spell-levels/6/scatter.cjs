'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('../../spell-world/travel.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,destinations}=require('../../../campaign/spell-levels/6/scatter.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,e}=setup(actor,id,rank);
  const scene={id:'room',revision:1,cells:s.places.room.cells,known:()=>true,knownPoint:()=>true,isGround:()=>true,
    entities:Object.entries(s.units).map(([id,u])=>({id,team:id==='watcher'?'enemy':'ally',kind:'creature',position:u.position})),
    ray:()=>({visible:true,clear:true,cover:0})};
  const q={...e,targets:[other,'watcher']};
  const room={scene,actor,stamp:'room',dc:15,points:[p(24,0),p(23,0)]};
  const roll=n=>d=>{assert.equal(d,20);return n};
  const moved=apply(cold(s),q,room,roll(14)),resisted=apply(s,q,room,roll(15));
  assert.deepEqual(moved.units[other].position,p(24,0));assert.deepEqual(moved.units.watcher.position,p(23,0));
  assert.deepEqual(resisted.units.watcher,s.units.watcher);assert.equal(moved.units[other].remaining,15);
  const never=()=>assert.fail('premature roll');
  for(const points of [[p(8,0),p(8,0)],[p(25,0),p(7,0)],[p(5,0),p(6,0)]])
    assert.throws(()=>apply(s,q,{...room,points},never),/spell ruling|spell target/i);
  for(const change of [{isGround:()=>false},{knownPoint:()=>false},{known:(_,id)=>id!=='watcher'}])
    assert.throws(()=>destinations({...scene,...change},actor,q.targets,room.points));
  assert.throws(()=>apply(moved,q,room,never));
  results.push({actor,rank,distance:120,moved:2,onSave:1,clock:moved.clock});
}
console.log(JSON.stringify(results));
