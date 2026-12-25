'use strict';
const assert=require('node:assert/strict');
const {compile,digest,dirs}=require('./compile.cjs');
const {audit,fault,faults,reachable}=require('./audit.cjs');
const {fixture,inject,probe,refit,reviews}=require('./review.cjs');
const {load,address,local,surfaces,canStep}=require('./index.cjs');
const {query}=require('../../unified-route.cjs');
const spec=require('./ivlis.cjs');
const env=require('../../catalog66/index.cjs').authored('pool-road-preview').environment.areas['village-1'];
const w=load(),a=w.anchors;
const bytes=require('node:fs').readFileSync(__dirname+'/world.json','utf8');
for(const reverse of [false,true]){
 const compiled=compile(spec,{env,reverse});
 assert(JSON.stringify(compiled)+'\n'===bytes,'production byte mismatch '+compiled.revision);
}
const hillside=require('./hillside.cjs')(spec,env);
assert.deepEqual(audit(w),[]);
for(const p of [...w.cells,...env.cells])assert.deepEqual(local(address(p)),p);
const named=Object.keys(env.anchors);
for(const id of named)assert.deepEqual(w.village.sites[id],env.anchors[id].at);
let deckCount=0,maxGrade=0;
const road=new Set(w.road);
for(const [k,t] of Object.entries(w.tiles)){
 if(t.material==='deck'){
  deckCount++;
  const layers=surfaces(w,k);
  assert.equal(new Set(layers.map(v=>v.id)).size,3);
  for(const other of layers.slice(1)){
   assert(!canStep(w,t.surface,other.id));
   assert(!canStep(w,other.id,t.surface));
  }
 }
 if(road.has(k))for(const [i,j] of dirs){
  const m=String([t.x+i,t.y+j]);
  if(road.has(m))maxGrade=Math.max(maxGrade,Math.abs(t.z-w.tiles[m].z));
 }
}
assert.equal(deckCount,24);
assert.equal(reachable(w).size,w.cells.length);
assert(!reachable(w,t=>t.material!=='deck').has(String(a.far)));
const passable=new Map([...env.cells,...w.cells].map(p=>[String(p),address(p)]));
const walls=new Set([...env.walls,...w.walls].map(String));
const graph={cell:p=>{
 const [x,y]=local(p);
 if(!passable.has(String([x,y])))return;
 return {place:'village-1',walkable:true,neighbors:dirs.flatMap(([i,j])=>{
  const v=passable.get(String([x+i,y+j]));
  return !v||walls.has(String([x,y,i,j]))||walls.has(String([x+i,y+j,-i,-j]))?[]:[v];
 })};
},edges:()=>[]};
function walk(path,allow=()=>true){
 let count=0;
 for(let i=1;i<path.length;i++){
  const result=query(graph,{from:address(path[i-1]),to:address(path[i]),known:at=>allow(String(local(at)))});
  assert.equal(result.reason,null,String(path[i]));
  assert.equal(result.cost,5*result.path.length);
  count+=result.path.length;
 }
 return count;
}
const villageSteps=walk([a.approach,a.west,a.entry]);
assert.equal(walk([a.entry,a.west,a.approach]),villageSteps);
const woods=walk([a.entry,a.woods,a.bank,a.near,a.far,a.continuation]);
const returnSteps=walk([a.continuation,a.far,a.near,a.entry],k=>road.has(k));
for(const lot of w.lots)walk([a.entry,lot.door,a.entry]);
for(const code of faults)assert(audit(fault(w,code)).some(i=>i.code===code),code);
const bad=structuredClone(spec);
bad.road.grade=.001;
assert.throws(()=>compile(bad,{env}),/Withheld.*grade/);
const findings={};
for(const budget of [Infinity,5]){
 for(const kind of [...Object.keys(inject),'scenery','one-way']){
  const f=fixture(kind);
  assert.deepEqual(probe(kind,f,{budget}),[]);
  if(kind==='gate')assert.deepEqual(probe(kind,f,{budget,open:true}),[]);
  if(!inject[kind])continue;
  inject[kind](f);
  findings[kind]=probe(kind,f,{budget});
  assert(findings[kind].length,kind);
 }
}
const trees=Object.values(w.tiles).filter(t=>t.tree).map(t=>[t.x,t.y]);
const placed=structuredClone(w),from=w.lots[0].door;
Object.assign(placed.tiles[from],{tree:true,sight:false,walk:false});
Object.assign(placed.tiles[trees[0]],{tree:false,sight:true,walk:true});
placed.cells=Object.values(placed.tiles).filter(t=>t.walk).map(t=>[t.x,t.y]);
const before=digest(placed),allowed=[from,trees[0],trees[1],a.near];
const held=refit(w,placed,from,[a.near,trees[1],a.near],allowed);
assert(!held.world&&held.hold&&held.attempts.length===2);
const accepted=refit(w,placed,from,[a.near,trees[1],a.near,trees[0]],allowed);
assert.deepEqual(accepted.world,w);
assert.equal(digest(placed),before);
const review=reviews();
for(const kind of ['tree','bank','gate']){
 const changed=structuredClone(w);
 if(kind==='tree')changed.tiles[trees[0]].sight=true;
 if(kind==='bank')changed.tiles[a.bank].corners[0]=-1;
 if(kind==='gate')changed.anchors.approach=[99,45];
 const cold=audit(changed);
 assert(cold.length,kind);
 assert.deepEqual(review(changed),cold);
 assert.deepEqual(review(changed),cold);
 assert.deepEqual(review(w),[]);
}
console.log(JSON.stringify({revision:w.revision,sections:Object.keys(w.sections).length,tiles:Object.keys(w.tiles).length,
 cells:w.cells.length,street:env.cells.length,sites:named.length,deckCount,maxGrade,villageSteps,woods,returnSteps,
 hillside,faults,findings,attempts:accepted.attempts,clearings:w.clearings},null,2));
