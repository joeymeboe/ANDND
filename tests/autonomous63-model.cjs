'use strict';
// Synthetic world coordinates only. No browser or image inspection.
const assert=require('node:assert/strict');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const {scene}=require('../campaign/mapmaking/autonomous63/visual.cjs');
const {geo}=compile({version:1,feet:5,entry:['bay',1,0],
  floors:[{id:'bay',height:1,layer:21,rows:['...','...','...']}],
  inventory:[{id:'box',kind:'chest',floor:'bay',zone:[1,1,1,1]}],actions:[{id:'open',prop:'box'}]});
const [defaultBox]=geo.placements;
const inspect=placements=>scene({...geo,placements},{at:geo.entry},320);
function bounds({actual:{orbit},objects},i=0){
  const {start,count}=objects[i];
  const points=orbit.tri.slice(start,start+count).flatMap(t=>t.slice(0,3).map(j=>orbit.xyz[j]));
  return [0,1,2].map(k=>points.map(p=>p[k])).map(axis=>[Math.min(...axis),Math.max(...axis)]);
}
const chest=state=>inspect([{...defaultBox,model:'detail-chest-6-4-4-'+state+'-plain-empty',
  offsetXY:[2,-1],turn:1}]);
const legacy=inspect([defaultBox]),open=chest('open'),closed=chest('closed');
assert.deepEqual(legacy.actual.orbit.points[1],[-.5,1.5,.42000000000000004]);
assert.notDeepEqual(open.actual.orbit.xyz,closed.actual.orbit.xyz);
assert(bounds(open)[2][1]>bounds(closed)[2][1]+.2);
assert.deepEqual(open.actual.orbit.points[1],[-.3,1.4,.82]);
const table={...defaultBox,kind:'table',model:'table-normal',rect:[0,0,11,11]};
const book={at:table.at,model:'single-book',id:'one',baseZ:6,parent:'box',rect:[3,4,2,1],offsetXY:[-1.5,-1]};
const other={...book,id:'two',rect:[6,4,2,1],offsetXY:[1.5,-1]};
const stack=inspect([table,book,other]);
assert.deepEqual(stack.issues,[]);
assert(Math.abs(bounds(stack,1)[2][0]-.608)<1e-6);
assert.deepEqual(inspect([table,book,{...book,id:'two'}]).issues,['overlap one two']);
assert.deepEqual(inspect([defaultBox,{...defaultBox,id:'other'}]).issues,['overlap box other']);
console.log('PASS default preview, fitted chest states, mounted height, disjoint and overlapping props');
