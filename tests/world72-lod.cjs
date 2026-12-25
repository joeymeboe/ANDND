'use strict';
// One sweep of all measured sections, then move a lens away and back.
// No game state, save, desktop or phone connection is needed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const world=require('../campaign/world72/index.cjs');
const pack=require('../campaign/adventures/pool-road-preview/pack.json');
const raw=require('../campaign/adventures/pool-road-preview/world.json');
const source=require('../campaign/world72/source.cjs');
const compiler=require('../campaign/world72/compiler.cjs');
const distance=require('../game/room-distance.js'),geometry=require('../game/world72-geometry.js'),mesh=require('../game/room-mesh.js');
const receipt=(branch,data)=>{
  const dir=path.resolve(__dirname,'../evidence/production/world72',branch);
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(dir+'/check.json',JSON.stringify(data,null,2)+'\n');
  console.log(branch,JSON.stringify(data));
};
const inputs=source.resolve(pack,raw),env=world.environment(pack,raw);
const compiled=compiler.lift(pack,inputs.surveys);
assert.equal(compiled.digest,env.digest);
const cells=Object.values(env.areas).reduce((n,a)=>n+a.cells.length,0);
assert.equal(cells,pack.areas.reduce((n,a)=>n+a.grid.join('').replace(/[^.]/g,'').length,0));
const bad=structuredClone(pack);
bad.links[0].arrival=[-1,1];
assert.throws(()=>compiler.lift(bad),/anchor/);
const stale=structuredClone(raw);stale.surveys[0].text+=' ';
assert.throws(()=>source.resolve(pack,stale),/stale survey/);
const broken=structuredClone(pack);
broken.links.push({...pack.links[0],id:'phantom'});
assert.throws(()=>compiler.lift(broken,inputs.surveys),/unmeasured crossing/);
const house=world.house().world,geo=house.geo;
assert(geo.edges.some(e=>e.at[0]!==e.landing[0]));
const solid=inputs.fittings.filter(r=>r.blocks).length;
assert(solid&&solid<inputs.fittings.length);
const measured=Object.values(compiled.areas).filter(a=>a.map);
assert(measured.length&&new Set(measured.map(a=>a.layer)).size>1);
const heights=new Set();
for(const a of measured){
  const floor=Object.values(compiled.geo[a.map].floors).find(f=>f.layer===a.layer);
  const [x,y,,i,j]=a.cells[0];
  const [u,v]=[[x,y],[-y,x],[-x,-y],[y,-x]][a.rotation/90];
  assert.deepEqual([a.origin[0]+u,a.origin[1]+v,a.origin[2]],
    [floor.anchor[0]-j,floor.anchor[1]+i,floor.height*2.5]);
  heights.add(a.origin[2]);
}
assert(heights.size>=2);
const actions=Object.values(compiled.commands);
receipt('B',{digest:env.digest,maps:inputs.surveys.length,areas:pack.areas.length,measured:measured.length,cells,
  elevations:[...heights],solid,walkThrough:inputs.fittings.length-solid,commands:actions.length,links:actions.filter(a=>a.landing).length,
  boundActions:actions.filter(a=>a.prop).length,rejected:['unwalkable arrival','changed source','unmeasured crossing'],
  house:{floors:Object.keys(geo.floors).length,cells:house.cells,walkable:house.walkable,edges:geo.edges.length,transfers:Object.keys(geo.endpoints).length}});
const totals=[0,0,0],max={xyz:0,tri:0,rgb:0,cuts:0,lights:0};
let count=0,lightCount=0,wallMasks=0;
const saved=JSON.stringify(env);
let biggest=[];
for(const [id,a] of Object.entries(env.areas)){
  const parts=geometry.chunks(a,null,env.assets);
  if(parts.length>biggest.length)biggest=parts;
  count+=parts.length;
  for(const part of parts)for(let lod=0;lod<=2;lod++){
    const x=part.build(lod);
    for(const field of Object.keys(max))max[field]=Math.max(max[field],x[field].length);
    totals[lod]+=x.tri.length;
    if(lod===0){lightCount+=x.lights.length;wallMasks+=x.cuts.length}
    try{mesh.transient(x,null)}catch(e){throw Error([id,part.min,part.max,lod,e.message].join(' · '))}
  }
}
assert(lightCount>0&&wallMasks>0);
assert(totals[0]>totals[1]&&totals[1]>totals[2]);
const empty=geometry.chunks({cells:[[6,10]],objects:[],stairs:[],walls:[],openings:[]},null,{});
assert.equal(empty.length,1);
let freed=0;
const stream=distance.stream(biggest,[0,0,0],o=>mesh.transient(o,null),()=>freed++);
const origin=biggest[0].min.slice(0,2);
const look=(x,y,scale=25)=>stream.update([x,y,1],[1,0,0],[0,1,0],390,844,scale);
const first=look(...origin).map(r=>r.mesh.key);
const initial=stream.stats();assert(initial.visible>0&&initial.resident<initial.total);
const furthest=biggest.reduce((t,c)=>Math.hypot(c.min[0]-origin[0],c.min[1]-origin[1])>
  Math.hypot(t.min[0]-origin[0],t.min[1]-origin[1])?c:t).min;
const angle=Math.atan2(furthest[1]-origin[1],furthest[0]-origin[0]);
for(let d=1;d<=16;d++)look(origin[0]+d*Math.cos(angle),origin[1]+d*Math.sin(angle));
const moving=stream.stats();assert(moving.warmHits>0);
look(-500,-500);
assert.equal(stream.stats().resident,0);
assert.deepEqual(look(...origin).map(r=>r.mesh.key),first);
assert.equal(distance.level(10.1,0),0);assert.equal(distance.level(10.8,0),1);
assert.equal(distance.level(10.1,1),1);assert.equal(distance.level(9.3,1),0);
assert.equal(distance.level(51),3);assert.equal(distance.level(45),2);
assert.equal(distance.set([6,14,26]),true);assert.equal(distance.level(45),3);
distance.set([10,25,50]);
stream.dispose();assert.equal(freed,stream.stats().builds);
assert.equal(JSON.stringify(env),saved);
receipt('C',{chunks:count,triangles:totals,max,lightCount,wallMasks,initial,moving,fullyEvicted:true,returnMatched:true,unchangedWorld:true,freed});
