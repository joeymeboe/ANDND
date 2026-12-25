'use strict';
// Inspect emitted wall triangles, including cutaway directions, at each LOD.
// Use the assembled campaign input. Never touch a save or infer legal travel.
const assert=require('node:assert/strict');
const g=require('../game/world72-geometry.js');
const {environment:{areas,assets}}=require('../campaign/shared-world/data.cjs').load();
function occupied(objects){
 const result=new Set();
 for(const p of objects)if(p.solid){
   if(p.mask)for(const c of p.mask)result.add(String(c));
   else for(let x=p.x;x<p.x+p.w;x++)for(let y=p.y;y<p.y+p.h;y++)result.add(String([x,y]));
 }
 return result;
}
function perimeter(a,tiles,footprint){
 const known=new Set(a.walls.map(String)),doors=new Set(a.openings.map(String)),walls=[];
 for(const k of tiles){
   const [x,y]=k.split(',').map(Number);
   for(const [u,v] of [[0,1],[0,-1],[1,0],[-1,0]]){
     const edge=String([x,y,u,v]);
     if(!doors.has(edge)&&(known.has(edge)||!footprint.has(String([x+u,y+v]))))walls.push(edge);
   }
 }
 return walls.sort();
}
function emitted(parts,level){
 const walls=[];
 for(const p of parts.filter(p=>!p.kind)){
   const o=p.build(level);
   for(const [i,j,k,c,cut] of o.tri){
     if(String(o.rgb[c])!=='121,81,61'||![i,j,k].every(n=>o.xyz[n][2]===1.34))continue;
     const [u,v]=o.cuts[cut].map(n=>-n);
     const [x,y]=[0,1].map(axis=>Math.floor([i,j,k].reduce((r,n)=>r+o.xyz[n][axis],0)/3-[u,v][axis]*.46));
     walls.push(String([x,y,u,v]));
   }
 }
 return walls.sort();
}
let count=0;
for(const [id,a] of Object.entries(areas)){
 if(a.outdoor||a.interior)continue;
 const before=JSON.stringify(a),walk=a.cells.map(String),prior=occupied(a.objects);
 const objects=a.objects.map(o=>g.roomFitting(a,o)).filter(Boolean),solid=occupied(objects);
 const footprint=new Set([...walk,...solid]),surface=new Set(footprint);
 // The raw survey records a broken pew completely surrounded by other
 // pews. It isn't delivered by the adjacency-based object projection.
 if(id==='church-2'){
   const rows=JSON.parse(require('../campaign/adventures/pool-road-preview/world.json').furniture);
   assert(rows.some(o=>o.map==='church'&&o.floor==='ground'&&o.x===9&&o.y===2&&o.blocks&&o.label==='Broken pew'));
   surface.add('9,2');
 }
 const expected=perimeter(a,footprint,surface);
 const parts=g.chunks(a,{},assets);
 for(let level=0;level<3;level++)assert.deepEqual(emitted(parts,level),expected.flatMap(edge=>Array(2).fill(edge)),id);
 assert.equal(JSON.stringify(a),before);
 if(prior.size){
   const old=perimeter(a,walk,new Set([...walk,...prior]));
   console.log(id,{tiles:[prior.size,solid.size],walls:[old.length,expected.length],added:expected.filter(e=>!old.includes(e)),removed:old.filter(e=>!expected.includes(e))});
 }
 if(id==='church-4')assert(expected.includes('8,6,0,1'));
 if(id==='church-6')assert(expected.includes('8,7,0,-1')&&!solid.has('8,6'));
 if(id==='church-3'||id==='church-5')assert.deepEqual([...solid],[id==='church-3'?'3,6':'3,7']);
 count++;
}
for(const [u,v] of [[0,1],[0,-1],[1,0],[-1,0]]){
 const o={x:3,y:3,w:1,h:1,solid:true};
 const walls=[-1,1].map(n=>[3-u+n*v,3-v+n*u,u,v]);
 assert.equal(g.roomFitting({walls,openings:[]},o),null);
 assert.equal(g.roomFitting({walls,openings:[[3-u,3-v,u,v]]},o),o);
 assert.equal(g.roomFitting({walls:walls.slice(1),openings:[]},o),o);
}
console.log(count,'survey interiors, three detail levels and four opening orientations checked');
