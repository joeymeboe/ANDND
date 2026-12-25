'use strict';
// Exercise the same instructions, mesh validation and section stream used
// by the GL renderer. Browser evidence is separate in world73-land-game.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pack=require('../campaign/adventures/pool-road-preview/pack.json');
const raw=require('../campaign/adventures/pool-road-preview/world.json');
const geo=require('../game/world72-geometry.js'),mesh=require('../game/room-mesh.js'),distance=require('../game/room-distance.js');
const env=require('../campaign/world72/index.cjs').environment(pack,raw);
const village=env.areas[pack.start],grid=pack.areas.find(a=>a.id===pack.start).grid;
const before=JSON.stringify(village),parts=geo.chunks(village,null,env.assets);
const counters={cells:0,sections:parts.length,buildings:{},triangles:[0,0,0]};
const routes=new Set(village.cells.map(String)),covered=new Set();
const key=(x,y)=>x+','+y;
const cells=new Map();
for(const c of parts)if(c.kind==='countryside'){
 const [a,b]=c.min,[right,bottom]=c.max;
 for(let i=a;i<right;i++)for(let j=b;j<bottom;j++)cells.set(key(i,j),c);
}
for(const [y,row] of grid.entries())for(const [x,ch] of [...row].entries()){
 assert(cells.has(key(x,y)),'Missing ground section');
 assert.equal(routes.has(key(x,y)),ch==='.');
}
const totals=[0,0,0];
for(const c of parts){
 const counts=[];
 for(let lod=0;lod<=2;lod++){
   const o=c.build(lod);
   const item=mesh.transient(o,null);
   assert(item.data.every(Number.isFinite));
   totals[lod]+=item.data.byteLength;counts.push(o.tri.length);
   counters.triangles[lod]+=o.tri.length;
   if(!lod&&c.kind==='countryside'){
     for(const [x,y,z] of o.xyz){
       const k=key(Math.floor(x),Math.floor(y));
       if(!routes.has(k))continue;
       if(z===0)covered.add(k);
       assert(!(z>.02&&Math.abs(x-Math.floor(x)-.5)<.32&&Math.abs(y-Math.floor(y)-.5)<.32),'Obstruction at '+k);
     }
   }
 }
 if(c.kind==='building'){
   assert(counts[0]>counts[1]&&counts[1]>counts[2]&&counts[0]>200,'Missing building detail');
   counters.buildings[c.role]=counts;
 }
}
assert.deepEqual(covered,routes);
counters.cells=routes.size;
assert.deepEqual(Object.keys(counters.buildings).sort(),['church','death house','house','mansion','mercantile','tavern']);
const measured=pack.links.find(l=>l.from===pack.start&&l.id==='enter');
const church=village.objects.find(o=>o.role==='church');
assert.deepEqual(church.entrance,measured.at);
assert.deepEqual(church.front,[29.5,23,0,1]);
assert.equal(village.objects.filter(o=>o.entrance).length,1);
const panel=geo.mesh();geo.frontDoor(panel,church);
assert(panel.o.xyz.some(([x,y,z])=>x===29.5&&y>23&&z>2));
assert(panel.o.xyz.every(([x,y,z])=>y<=24||z<.1));
assert(counters.triangles[0]>counters.triangles[1]&&counters.triangles[1]>counters.triangles[2]);
// Survey contains no shoreline polygons. This fixture proves water is
// drawn off-road only and deck geometry needs both a route and a descriptor.
const fixture={cells:[[1,2],[2,2],[3,2]],outdoor:true,walls:[],openings:[],stairs:[],objects:[],
 land:{bounds:[0,0,6,6],water:[[2,1],[2,2],[2,3]],bridges:[[2,2],[2,3]],relief:.75}};
const water=geo.chunks(fixture,null,{}).find(c=>c.min[0]===0&&c.min[1]===0);
const wet=water.build(0);
assert(wet.xyz.some(([x,y,z])=>x>2&&x<3&&y>3&&y<4&&z<-.1));
assert(wet.xyz.some(([x,y,z])=>x===2&&y===2&&z===-.23));
assert(!wet.xyz.some(([x,y,z])=>x>2&&x<3&&y>3&&y<4&&z===0));
assert(wet.xyz.some(([, ,z])=>z>.05&&z<.72));
assert.deepEqual(fixture.cells,[[1,2],[2,2],[3,2]]);
counters.fixture={water:true,shore:true,bridgeOnRouteOnly:true};
const runs=[];
for(const preset of [[6,14,26],[10,25,50],[16,36,72]]){
 assert(distance.set(preset));
 let bytes=0,peak=0;
 const stream=distance.stream(parts,[0,0,0],o=>{
   const m=mesh.transient(o,null);bytes+=m.data.byteLength;peak=Math.max(peak,bytes);return m;
 },m=>bytes-=m.data.byteLength);
 const look=(x,y,px)=>stream.update([x,y,.68],[.82,.57,0],[.32,-.46,.827],390,844,px);
 const t0=performance.now();
 const initial=look(29.5,24.5,41).map(r=>r.mesh.key);
 const ms=performance.now()-t0;
 assert(initial.length>0&&initial.length<parts.length);
 const view=stream.stats();
 look(60.5,41.5,15);
 const wide=stream.stats();
 assert(wide.resident<1024);
 look(-350,-350,41);assert.equal(stream.stats().resident,0);assert.equal(bytes,0);
 assert.deepEqual(look(29.5,24.5,41).map(r=>r.mesh.key),initial);
 stream.dispose();assert.equal(bytes,0);
 assert(peak<=16*1024*1024,'Section buffer limit');
 runs.push({preset,view,wide,peakBytes:peak,coldPrepareMs:Math.round(ms),matchedReturn:true,disposedBytes:bytes});
}
assert.equal(JSON.stringify(village),before);
const out=path.resolve(__dirname,'../evidence/production/world73/land');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(out+'/checks.json',JSON.stringify({...counters,runs},null,2)+'\n');
console.log('5.1–5.3 and 8.1 · section stream, landscape and route checks',counters,runs.map(r=>r.peakBytes));
