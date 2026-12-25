'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('../../spell-world/travel.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply}=require('../../../campaign/spell-levels/6/word-of-recall.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,e}=setup(actor,id,rank);
  const a={revision:1,stamp:'room',actor,dedicated:true,origin:'room',allowed:true};
  const mark={...e,option:'designate'};
  assert.equal(apply(s,mark,{...a,dedicated:false}).sanctuaries,undefined);
  assert.deepEqual(apply(s,{...e,option:'return'},a).units,s.units);
  const away=apply(s,mark,a);away.sceneStamp='hall';
  for(const k of [actor,other])away.units[k].place='hall';
  away.units.watcher.position=p(0,0);away.units.watcher.hidden=true;
  const recall={...e,revision:2,instance:'next',stamp:'hall',option:'return',targets:[other]};
  const route={revision:2,stamp:'hall',actor,origin:'hall',allowed:true,destination:'room',passengers:[other]};
  const back=apply(cold(away),recall,route);
  assert.equal(back.units[actor].place,'room');assert.deepEqual(back.units[actor].position,p(1,0));
  assert.deepEqual(back.units[other].position,p(2,0));
  assert.deepEqual(back.units[other].items,['pack']);assert.deepEqual(back.effects,s.effects);
  assert.deepEqual(back.sanctuaries,away.sanctuaries);
  assert.throws(()=>apply(back,recall,route));
  for(const change of [n=>n.units[other].willing=false,n=>n.units[other].position=p(3,0),
    n=>n.places.room.authorized=false,n=>n.places.room.landingComplete=false,n=>n.places.room.landingOrder=[p(1,0)]]){
    const n=cold(away);change(n);const keep=cold(n);
    assert.throws(()=>apply(n,recall,route));assert.deepEqual(n,keep);
  }
  results.push({actor,rank,clock:back.clock,positions:[actor,other].map(k=>back.units[k].position.q),passengers:1});
}
console.log(JSON.stringify(results));
