'use strict';
// Count the rendered faces themselves. A common mistake is to close just
// the bounding box, or to put a wall along every solid furniture cell.
const A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const geometry=require('../game/world72-geometry.js');
const mesh=require('../game/room-mesh.js');
const {compile,verifyFronts}=require('../campaign/interiors74/index.cjs');
const {environment}=require('../campaign/world72/index.cjs');
const {furnish}=require('../campaign/interiors-art74/index.cjs');
const {example}=require('./map63-outline-play.cjs');
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const annex=require('../campaign/adventures/pool-road-preview/interiors.json');
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function projection(site){
  const ann=structuredClone(annex);
  Object.assign(ann.sites.find(s=>s.anchor==='e1'),site);
  const pack=compile(base,ann,world),env=environment(pack,world);verifyFronts(pack,env);
  const room=pack.areas.find(a=>a.id==='interior-e1'),area=env.areas[room.id];
  return {pack,room,env,area};
}
function verify(site,expected){
  const {room,area,env}=projection(site),{rows,door}=site.outline;
  A.deepEqual(area.interior.outline,rows);
  A.deepEqual(area.openings,[[...door,0,1]]);
  const floor=new Set(),sides=new Set(),open=new Set(area.cells.map(String));
  for(const [y,row] of rows.entries())for(const [x,c] of [...row].entries()){
    const fits=area.objects.filter(o=>x>=o.x&&y>=o.y&&x<o.x+o.w&&y<o.y+o.h);
    A.equal(fits.length+Number(open.has(x+','+y)),Number(c==='.'));
    if(c!=='.')continue;
    floor.add(x+','+y);
    for(const [u,v] of [[0,-1],[1,0],[0,1],[-1,0]])
      if(rows[y+v]?.[x+u]!=='.')sides.add(String([x,y,u,v]));
  }
  A.deepEqual([floor.size,sides.size],expected);
  A(sides.delete(String([...door,0,1])));
  const parts=geometry.chunks(area,{grid:room.grid},env.assets);
  // Fittings and mat follow the wall and board chunks in the existing salon.
  const ground=parts.slice(0,-1-area.objects.length);
  const checks=[];
  for(const level of [0,1,2]){
    const boards=[],walls=[];
    for(const chunk of ground){
      const m=chunk.build(level);
      mesh.key(m);
      A(m.tri.length>0);
      for(const [a,b,c,,cut] of m.tri){
        const p=[m.xyz[a],m.xyz[b],m.xyz[c]];
        const range=k=>[Math.min(...p.map(q=>q[k])),Math.max(...p.map(q=>q[k]))];
        const [z,t]=range(2),[x,r]=range(0),[y,s]=range(1);
        if(z===0&&t===0)boards.push([Math.floor((x+r)/2),Math.floor((y+s)/2)].join());
        // Inside wall faces span a full tile, align to a grid line and
        // carry an inward cut normal. Count exactly two triangles per face.
        if(cut<0||t-z<1.8)continue;
        const [u,v]=m.cuts[cut];
        if((u&&x===r&&Number.isInteger(x)&&s-y===1)||(v&&y===s&&Number.isInteger(y)&&r-x===1))
          walls.push([x-(u<0),y-(v<0),-u,-v].join());
      }
    }
    const expect=(keys,n)=>[...keys].flatMap(k=>Array(n).fill(k)).sort();
    A.deepEqual(boards.sort(),expect(floor,10));
    A.deepEqual(walls.sort(),expect(sides,2));
    for(const chunk of parts.slice(ground.length))mesh.key(chunk.build(level));
    const textile=parts.at(-1).build(level).xyz.filter(v=>v[2]>=.003);
    A(textile.length>0);
    for(const [x,y] of textile)A(floor.has([Math.floor(x),Math.floor(y)].join()));
    checks.push({boards:boards.length,walls:walls.length});
  }
  return {measured:floor.size,accessible:open.size,wallSegments:sides.size,levels:checks};
}
const hall=verify(example,[68,38]);
// A central void, two returns, plus a two-square, one-wide entrance.
// No material can bridge either the court or the sides of the landing.
const courtyard={...example,inventory:{...example.inventory,notes:example.inventory.notes.replace(' Keep the aisle clear.','')},
  outline:{rows:[
    '.......',
    '.......',
    '..##...',
    '..##...',
    '.......',
    '.......',
    '###.###',
    '###.###'
  ],door:[3,7]}};
const court=verify(courtyard,[40,38]);
const {room,env}=projection(example);
const mutations=[
 [r=>r.grid[0]='.'+r.grid[0].slice(1),/mask mismatch/],
 [r=>r.grid[1]=r.grid[1].slice(0,8)+'#..',/mask mismatch/],
 [r=>Object.assign(r.interior.objects[0],{x:0,y:0}),/Unreserved fitting/],
 [r=>delete r.interior.outline,/Incomplete measured/],
 [r=>r.spawn=[8,7],/landing mismatch/]
];
for(const [mutate,error] of mutations){
  const copy=structuredClone(room);mutate(copy);
  A.throws(()=>furnish(copy,id=>env.assets[id]),error);
}
const original=compile(base,annex,world),old=environment(original,world);
const rooms=original.areas.filter(a=>a.interior);
const levels=[0,1,2].map(level=>sha(rooms.map(({id,grid})=>
  sha(geometry.chunks(old.areas[id],{grid},old.assets).map(c=>sha(c.build(level)))))));
A.deepEqual(levels,[
  '4e83b75d8b83cabb54f555276c27abbbe5fae066dde041bd52f906fcf93e3b10',
  '2ef0d6c63552533f137ba292f5488014bad88ef59f60ac554621589965b1730e',
  '2ef0d6c63552533f137ba292f5488014bad88ef59f60ac554621589965b1730e'
]);
console.log(JSON.stringify({hall,court,refusals:mutations.length,legacy:rooms.length,levels}));
