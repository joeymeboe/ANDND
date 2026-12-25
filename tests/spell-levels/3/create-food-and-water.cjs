'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('../../spell-world/travel.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,remove,contents}=require('../../../campaign/spell-levels/3/create-food-and-water.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,e}=setup(actor,id,rank);
  const site={place:'room',kind:'ground',position:p(0,0),clear:true,viewers:[actor],access:[actor]};
  s.stores={here:site,cask:{...site,kind:'container',free:30,accepts:'water',carriedBy:null},
    bag:{...site,kind:'container',free:10,accepts:'food',carriedBy:actor}};
  const plan={actor,revision:1,stamp:'room',portions:[{site:'here',kind:'food',amount:45},{site:'cask',kind:'water',amount:30}]};
  for(const change of [n=>n.stores.here.position=p(7,0),n=>n.stores.cask.free=29,n=>n.stores.here.clear=false]){
    const n=cold(s);change(n);const before=cold(n);
    assert.throws(()=>apply(n,e,plan));assert.deepEqual(n,before);
  }
  const magic=apply(s,e,plan);
  assert.throws(()=>apply(magic,{...e,revision:2},{...plan,revision:2}));
  assert.deepEqual(contents(magic,other),[]);
  const move={actor,revision:2,kind:'transfer',instance:e.instance,stamp:'room',index:0,amount:10,destination:'bag'};
  const bagged=remove(magic,move);assert.throws(()=>remove(bagged,move));
  const eat={...move,kind:'consume',index:2,revision:3,amount:1};
  const now=remove({...bagged,clock:86499},eat);
  const spoiled=cold(now);spoiled.clock++;
  assert.throws(()=>remove(spoiled,{...eat,revision:4}));
  const after=remove(spoiled,{...eat,revision:4,index:1});
  assert.deepEqual(contents(after,actor).map(o=>[o.amount,o.spoiled]),[[35,true],[29,false],[9,true]]);
  assert.equal(after.stores.bag.free,1);assert.equal(after.stores.cask.free,1);
  assert.deepEqual(after.units,s.units);
  results.push({actor,rank,remainingFood:44,remainingWater:29,spoiledFood:44,containers:2});
}
console.log(JSON.stringify(results));
