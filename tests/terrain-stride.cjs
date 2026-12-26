'use strict';
// Local props raise the visible feet over a flat floor address. Outdoor
// cells carry measured heights in both full frames and compact walk replies.
const check=require('node:assert/strict'),tree=require('../game/waypoint-tree.js');
const view={actor:'hero',actions:[{verb:'step',id:'to'}]};
function read(terrain,compact,z){
  const points=[[.5,.5,z],[1.5,.5,z/2]];
  const walk={v:1,key:'1234567890abcdef',party:[{slot:'hero',point:0}],routes:[{choice:'to',path:[1]}]};
  const data={actors:[0],walk,points};
  const stepReceipt=compact?{...data,...(terrain?{terrainHeights:true}:{})}:undefined;
  const frame={...data,orbit:{points,terrain:!compact&&terrain},floor:compact?undefined:{world:[0,0,0]}};
  return tree.read({...view,stepReceipt,frame});
}
for(const terrain of [false,true]){
  const z=terrain ? .22 : .6;
  const full=read(terrain,false,z),short=read(terrain,true,z);
  check.deepEqual(short.here,full.here);
  check.equal(short.here[2],terrain?z:0);
  check.deepEqual([...short.targets],[...full.targets]);
  check.equal(short.targets.get([1.5,.5,terrain?z/2:0].join()).choice,'to');
  check.equal(!!short.lifts,!terrain);
}
check.equal(read(false,true,3),null);
console.log('Terrain and local floor addresses agree across compact replies');
