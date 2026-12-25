'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../game/minimap.js');
const combat=require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../game/combat-overlay.js'),'utf8')+'\nCombatOverlay');
const rect=(x,y,w,h=w)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
function result(opts,poly){
  const tap=RoomView.snap(...opts);
  tap.offer(poly,'ok',[.5,.5]);
  return tap.best();
}
const square=rect(0,0,40);
assert.equal(result([80,20,.5,1],square),'ok'); // 20 CSS px
assert.equal(result([81,20,.5,1],square),undefined);
assert.equal(result([55,55,1,1],square),undefined); // corner > 20
assert.equal(result([12,1,1,1],rect(0,0,4)),'ok');
assert.equal(result([13,1,1,1],rect(0,0,4)),undefined); // zoomed out
const nearest=RoomView.snap(0,0,1,1);
nearest.offer(rect(-5,7,10),'closer center');
nearest.offer([[3,2],[31,-20],[61,1],[33,23]],'closer edge');
assert.equal(nearest.best(),'closer edge');
nearest.offer(rect(-1,-1,2),'inside');
assert.equal(nearest.best(),'inside');
const wall=[[[1,0],[1,1]]];
assert.equal(result([44,20,1,1,wall],square),undefined);
assert.equal(result([20,20,1,1,wall,()=>[-10,20]],square),undefined); // elevated surface beyond wall
assert.equal(result([20,20,1,1,wall,()=>[18,20]],square),'ok');
const move={choice:'step',poly:rect(0,0,4),center:[2,2],z:0};
const enemy={unit:'enemy',poly:rect(20,20,4),head:[2,2],center:[22,22],radius:5,z:0};
assert.equal(combat.pick([move],2,2),move);
assert.equal(combat.pick([move],5,2),undefined); // proximity alone does not force a combat step
assert.equal(combat.pick([move,enemy],2,2),enemy);
console.log('Waypoint snapping geometry, wall and combat priority checks passed.');
