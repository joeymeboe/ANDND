'use strict';
const assert=require('node:assert/strict');
const {audit,manifest,diff}=require('../campaign/mapmaking/v2/floor-coverage.cjs');
const {reference}=require('../campaign/room-build/placement/coordinates.cjs');
const bounds=[4,6,3,4];
const coord=reference({layer:2,elevation:null,fit:{feet:5,north:'left',extent:[20,20],
  origin:[10,5],pixelSize:[32,32],residual:0,tolerance:1}},bounds);
const A=[2,4,9],B=[2,4,8],C=[2,4,7];
const outline={basis:'reviewed-mask',width:40,depth:30,solids:[],loops:[
  [[0,0],[30,0],[30,10],[40,10],[40,30],[0,30]],[[10,10],[10,20],[20,20],[20,10]]]};
const registered={id:'fixture',registration:{layer:2,bounds},status:'measured',outline,
  samples:[],contacts:[{token:'one',at:A}]};
const scene={room:'fixture',placements:[],revision:'r1'};
const initial=audit({registered,scene});
for(const {point,at,kind} of initial.cells){
  assert.deepEqual(coord.cell([...point,0]),at);
  assert.deepEqual(coord.fromPlan(coord.toPlan([...point,0])),[...point,0]);
  if(kind==='floor')registered.samples.push({at,point,solid:false});
}
assert.deepEqual(initial.cells.filter(c=>c.kind==='outside').map(c=>c.point),[[35,5],[15,15]]);
const record={registered,scene};
assert.deepEqual(audit(record).missing,[]);
registered.samples.splice(1,1);
const gap=audit(record);
assert.deepEqual(gap.missing,[B]);
scene.placements.push({id:'rug',kind:'rug',layer:'rug',rect:[0,0,30,10]});
assert.deepEqual(audit(record),gap);
scene.placements.push({id:'bed',kind:'bed',layer:'floor',rect:[12,3,6,4]});
assert.deepEqual(audit(record).missing,[]);
assert.deepEqual(audit(record).cells.filter(c=>c.kind==='blocked').map(c=>c.blockers),[['bed']]);
scene.placements[1].rect=[12,0,6,4];
assert.deepEqual(audit(record).review,[B]);
scene.placements.pop();
outline.solids.push([15,5]);
assert.deepEqual(audit(record).review,[B]);
assert.deepEqual(audit({...record,verified:[B]}).missing,[B]);
outline.solids.pop();
outline.loops.push([[11,1],[13,1],[13,3],[11,3]]);
assert.equal(audit(record).cells[1].covered,96);
assert.deepEqual(audit(record).review,[B]);
assert.equal(manifest(['fixture','absent'],id=>id==='fixture'?record:null)[1].reason,'missing-registration');
assert.throws(()=>manifest(['fixture','fixture'],()=>record),/Duplicate/);
const line=[{at:A,neighbors:[B]},{at:B,neighbors:[C]},{at:C,neighbors:[]}];
const reverse=[line[0],{at:B,neighbors:[]},{at:C,neighbors:[B]}];
const entries=[{id:'one',at:A},{id:'other',at:C}];
const change=diff(line,reverse,entries);
assert.deepEqual(change.missingEdges,[[B,C]]);
assert.deepEqual(change.extraEdges,[[C,B]]);
assert.deepEqual(change.entries[0].witnesses,[{reason:'unreachable',at:C,path:[A,B,C]}]);
assert.deepEqual(change.entries[1].extra,[B]);
assert.equal(diff(line,line.slice(0,2),entries).entries[0].witnesses[0].reason,'missing-node');
console.log('floor coverage controls passed');
