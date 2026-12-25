// Analytic stance check on the exported soles. No browser or game state.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(require.resolve('../game/'+name),'utf8');
const demo=read('renderer.js'),room=read('room-hero.js');
const gait=s=>s.slice(s.indexOf('float side=sign(p.x)'),s.indexOf(';',s.indexOf('p.y+=.056*stride'))+1).replace(/\s/g,'').replace('gait.w','stepOffset');
assert(gait(demo).length>200);
assert.equal(gait(room),gait(demo));
const b=Buffer.from(require('../game/hero-pack.cjs').script().split('"')[1],'base64');
const sole=[Infinity,Infinity];
for(let i=0;i<b.length;i+=16){
 const side=+(b.readFloatLE(i)>0);
 sole[side]=Math.min(sole[side],b.readFloatLE(i+8));
}
const scale=.83/1.18;
let drift=0,lift=0,samples=0;
for(const yaw of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
 for(const side of [-1,1]){
   for(let i=-4;i<=4;i++){
     const t=i/16,phase=(side<0?Math.PI:0)+2*Math.PI*t;
     const offset=Math.asin(Math.sin(phase))/(2*Math.PI*scale);
     const slide=t-side*scale*offset;
     drift=Math.max(drift,Math.hypot(Math.cos(yaw)*slide,Math.sin(yaw)*slide));
     const z=sole[+(side>0)]-.00000811368227+Math.max(0,-side*Math.cos(phase))*.139;
     lift=Math.max(lift,Math.abs(z)*scale);samples++;
   }
 }
}
assert(drift<1e-6&&lift<1e-5);
console.log(JSON.stringify({samples,driftSquares:drift,maxSoleHeightSquares:lift,sole,scale}));
