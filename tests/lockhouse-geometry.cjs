// The Floodgate uses authored square spans. Independently align the two room
// elevations in the previous geometry compiler, without changing campaign rules.
'use strict';
const assert=require('node:assert/strict');
const {build}=require('../campaign/world3d.cjs');
const doc=require('../campaign/lockhouse-map.json');
const {Square}=require('../campaign/game-runtime.cjs');
const [quay,works,loft]=doc.floors;
const [enter]=quay.links,[leave,ascend]=works.links,[descend]=loft.links;
const origins={quay:[0,0,0],works:[40,0,0],loft:[40,0,10]};
const xyz=(floor,[q,r])=>origins[floor].map((v,i)=>v+[5*q+2.5,5*r+2.5,0][i]);
const point=([q,r])=>({q,r});
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
const {encounters,...base}=doc;
// The one-flight compiler takes precisely the two adjacent interior floors.
const interior={...base,entry:'works',start:{hero:leave.from,ally:[1,2]},
  encounter:encounters[0],floors:[{...works,links:[ascend]},loft]};
const flight=build({format:'andnd.world3d.1',origins:{works:origins.works,loft:origins.loft},map:interior});
const board=Square.map(doc);
for(const floor of doc.floors){
  const g=board.get(floor.id);
  assert.equal(g.columns,7);assert.equal(g.rows,5);
  assert.equal(g.measurement.residual,0);
  assert.equal(g.measurement.pixelWidth,g.measurement.pixelHeight);
  for(const l of floor.links){
    assert(g.land(l.from)&&!g.land(l.via));
    assert(g.neighbors(point(l.from)).length>=2);
  }
  const visited=new Set(),queue=[point(floor.links[0].from)];
  while(queue.length){
    const cell=queue.pop(),k=cell.q+','+cell.r;
    if(visited.has(k))continue;
    visited.add(k);
    queue.push(...g.neighbors(cell));
  }
  assert.equal(visited.size,g.cells.filter(c=>!c.block).length);
}
assert.deepEqual(xyz('quay',enter.via),xyz('works',leave.via));
assert.deepEqual(xyz('quay',enter.via),[37.5,12.5,0]);
assert.deepEqual(flight.steps.bottom,['works',...ascend.from]);
assert.deepEqual(flight.steps.top,['loft',...descend.from]);
assert.equal(flight.steps.run,10);assert.equal(flight.steps.rise,10);
for(const at of [flight.steps.top,flight.steps.bottom])assert.deepEqual(flight.center(at),xyz(at[0],at.slice(1)));
assert(flight.visible(flight.steps.bottom,flight.steps.top));
assert(!flight.visible(['works',5,2],['loft',5,2]));
assert(flight.audible(flight.steps.top,flight.steps.bottom,20));
assert(!flight.audible(flight.steps.top,flight.steps.bottom,19));
for(const [floor,a,b] of [['quay',base.start.hero,base.encounter.at],['works',leave.from,doc.item.at],['loft',descend.from,encounters[0].at]]){
  assert(board.get(floor).sight({units:{}},point(a),point(b)).visible);
}
console.log('PASS 1 · Three connected 35 × 25 ft grids. Shared door at [37.5,12.5,0]. Flight rises 10 ft over 10 ft.');
console.log('PASS 1 · Local sight to both opponents and crank. Reference geometry clears four-foot eye rays on stairs, blocks slab sight and prices open flight sound at 20 ft.');

if(process.argv.includes('--compiler-only')){
  console.log('Compiler checks only. Historical play, restore and rendering assertions are not covered.');
}else{
const states=require('./lockhouse-geometry-state.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const files=['spell-data','spell-practice','characters','tactics-map','tactics','square-map','square','square-ui'];
const js=files.map(k=>fs.readFileSync(path.join(__dirname,'../game/',k+'.js'),'utf8')).join('\n;');
const surface=vm.runInThisContext('(()=>{const TAU=Math.PI*2;'+js+';return SquareSurface})()');
const render=(state,options={},activate=null)=>surface(board,state,{...Square.view(board,state),...options},activate);
const mesh=(sf,c=1)=>sf.geometry([],{c});
const hash=sf=>crypto.createHash('sha256').update(mesh(sf)).digest('hex');
const meshes=new Set(),scenes={};
for(const floor of doc.floors){
  const state=states[floor.id],sf=render(state);
  scenes[floor.id]=sf;
  assert.deepEqual(sf.origin,origins[floor.id]);
  const full=mesh(sf),low=mesh(sf,-1);
  assert(full.length>low.length&&low.length>0);
  assert(full.every(Number.isFinite));assert.equal(full.length%21,0);
  assert.equal(hash(sf),hash(render(state)));meshes.add(hash(sf));
  assert.deepEqual(sf.targets.map(t=>t.id),[...floor.links.map(l=>l.id),...(floor===works?['@take']:[])]);
  for(const l of floor.links){
    const t=sf.targets.find(t=>t.id===l.id),p=sf.xy(point(l.via));
    near(t.x,p.x);near(t.y,p.y);
    const hidden=render(state,{links:floor.links.filter(x=>x!==l)});
    assert(!hidden.targets.some(t=>t.id===l.id));
    assert.notEqual(hash(hidden),hash(sf));
    if(l.kind!=='door')assert(!hidden.targets.some(t=>t.treads));
  }
  console.log('PASS 2 ·',floor.id,full.length/21,'triangles, deterministic, finite, cutaway and passage suppression checked.');
}
assert.equal(meshes.size,3);
const absent=render(states.works,{item:null});
assert.equal(hash(absent),hash(render(states.carried)));
assert.notEqual(hash(absent),hash(scenes.works));
assert(!absent.targets.some(t=>t.id==='@take'));
function world(sf,{x,y,z=0}){
  return [sf.origin[0]+17.5+5*x/1.18,sf.origin[1]+12.5-5*y/1.18,sf.origin[2]+5*z/1.18];
}
for(const f of [quay,works]){
  const sf=scenes[f.id];
  world(sf,sf.targets[0]).forEach((v,k)=>near(v,xyz(f.id,f.links[0].via)[k]));
}
const lower=scenes.works.targets[1],upper=scenes.loft.targets[0];
assert.equal(lower.treads.length,12);
for(const [i,t] of lower.treads.entries()){
  const p=world(scenes.works,t),q=world(scenes.loft,upper.treads[i]);
  p.forEach((v,k)=>near(v,q[k]));
  near(p[0],55+(i+.5)*10/12);near(p[1],2.5);near(p[2],(i+1)*10/12);
}
// Inspect real top triangles at the centers of the descending treads.
// A stray solid plate would cover them at loft level.
function heights(mesh,x,y){
  const result=new Set();
  for(let i=0;i<mesh.length;i+=21){
    if(mesh[i+2]!==mesh[i+9]||mesh[i+2]!==mesh[i+16])continue;
    const sides=[0,7,14].map(k=>{
      const a=i+k,b=i+(k+7)%21;
      return (mesh[b]-mesh[a])*(y-mesh[a+1])-(mesh[b+1]-mesh[a+1])*(x-mesh[a]);
    });
    if(sides.some(d=>Math.abs(d)>1e-8)&&(sides.every(d=>d>=-1e-8)||sides.every(d=>d<=1e-8)))result.add(mesh[i+2]);
  }
  return [...result];
}
for(const t of upper.treads)near(Math.max(...heights(mesh(scenes.loft),t.x,t.y)),t.z);
console.log('PASS 2 · All 12 world-space treads match. Upper opening has no stray covering slab. Collected or unseen crank leaves identical geometry.');

// The lower treads project over walkable floor on the loft cutaway. They
// must not form an invisible hotspot in front of the opening.
const cam={scale:50,xy:(p,z=0)=>({x:50*p.x,y:-50*(p.y+.72*z)})};
const hits=[];
const deck=render(states.loft,{},id=>hits.push(id));
const bottom=upper.treads[0],hidden=cam.xy(bottom,bottom.z);
assert.equal(deck.pick(cam,hidden.x,hidden.y),false);
assert.deepEqual(hits,[]);
for(const q of [3,4]){
  const p=cam.xy(deck.xy({q,r:0}));
  assert(deck.pick(cam,p.x,p.y));
}
assert.deepEqual(hits,['descend','descend']);
console.log('PASS 2 · Both opening cells activate the same descent. Occluded treads leave the loft floor tappable.');

}
