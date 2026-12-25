'use strict';
const assert=require('node:assert/strict');
const geometry=require('../game/world72-geometry.js'),mesh=require('../game/room-mesh.js');
const {compile}=require('../campaign/interiors74/index.cjs');
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const annex=require('../campaign/adventures/pool-road-preview/interiors.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const pack=compile(base,annex,world);
const env=require('../campaign/world72/index.cjs').environment(pack);
for(const {id,interior,grid} of pack.areas.filter(r=>r.interior)){
 const a=env.areas[id];
 assert.deepEqual(a.openings,interior.door?[[...interior.door,0,1]]:[]);
 assert.equal(a.objects.length,interior.objects.length);
 for(const [i,p] of a.objects.entries()){
   if(p.action)assert.deepEqual(a.anchors[p.action].fittings,[i]);
   const m=geometry.mesh();
   geometry.furnishing(m,p,env.assets,0);
   for(const [x,y,z] of m.o.xyz)assert.ok(x>=p.x-.0001&&x<=p.x+p.w+.0001&&y>=p.y-.0001&&y<=p.y+p.h+.0001&&z>=-.01&&z<=2.2,p.kind+' out of bounds '+[x,y,z]);
   assert(m.o.tri.length>50);
 }
 for(const action of interior.actions)assert.deepEqual(a.anchors[action.id].at,action.at);
 for(const anchor of Object.values(a.anchors)){
   if(anchor.kind==='npc')assert(anchor.seat,'Missing resident seat '+id);
   if(anchor.surface==='stair')assert.deepEqual(anchor.at,interior.stair);
 }
 const chunks=geometry.chunks(a,{grid},env.assets),cost=[];
 for(let level=0;level<3;level++){
   let tris=0;
   for(const part of chunks){
     const o=part.build(level);mesh.key(o);tris+=o.tri.length;
     assert(o.lights.length>0);
   }
   cost.push(tris);
 }
 console.log(id,{cost,chunks:chunks.length,objects:a.objects.length,emitters:a.interior.lights.length});
}
