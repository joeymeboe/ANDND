'use strict';
// Exercise the shared producer and both consumers' RoomTravel reader.
const assert=require('node:assert/strict');
const {attach}=require('../campaign/room-walk.cjs');
const {read}=require('../game/waypoint-tree.js');
const {unitsPerSquare:U}=require('../campaign/room-build/placement/coordinates.cjs');
const width=34,height=20,point=(x,y)=>[(x+.5)*U,(y+.5)*U];
const at=(x,y)=>[0,y,-x],samples=[];
for(let x=0;x<width;x++)for(let y=0;y<height;y++){
  const neighbors=[];
  for(const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]])
    if(a>=0&&b>=0&&a<width&&b<height)neighbors.push(at(a,b));
  samples.push({at:at(x,y),neighbors,point:point(x,y),solid:x===28&&y===14});
}
const actor='hero',position=at(0,0),head='current',place='example';
const o={position,place,head,cells:[],visited:[],known:[],facing:null};
const stamp={actor,head,play:'example'};
const state={play:{members:{hero:o,ally:{status:'away'}}}};
const registered={id:place,samples,contacts:[]};
const action={verb:'step',op:'step',id:'east',label:'East',target:at(1,0)};
const actions=[action],scene={actions,at:{hero:place},positions:{hero:position}};
const far=at(33,19);
function view({stride=false,manual=false}={}){
  const dm={head:()=>head,walkGraph:()=>({cells:samples,manual})};
  const result={anchors:[[...point(0,0),0]],actors:[0],portals:[],
    visible:{loops:[[[0,0],[width*U,0],[width*U,height*U],[0,height*U]]]}};
  attach({state,dm,registered,stamp},result,{o,scene,offer:()=>action,priority:[String(far)],stride,exits:[]});
  const points=result.anchors.map(p=>p.map(a=>a/U));
  return {actor,actions,frame:{actors:[0],walk:result.walk,orbit:{points}}};
}
const v=view(),{walk,orbit:{points}}=v.frame;
const {targets}=read(v);
assert(walk.tree.length&&walk.routes.length<=512&&walk.routes.reduce((n,r)=>n+r.path.length,0)<=4096);
assert.equal(targets.size,width*height-3); // origin, solid and refused adjacent step
assert(walk.routes.some(r=>String(points[r.path.at(-1)])==='33.5,19.5,0'));
for(const {point:[x,y],solid} of samples){
  const key=[x/U,y/U,0].join(),r=targets.get(key);
  if(solid||key==='0.5,0.5,0'||key==='0.5,1.5,0'){assert(!r);continue}
  assert.equal(r.choice,'east');
  const path=r.path;
  assert.equal(String(points[path.at(-1)]),key);
  assert.equal(String(points[path[0]]),'1.5,0.5,0');
  assert(path.every(i=>targets.has(String(points[i]))));
}
for(const options of [{manual:true},{stride:true}]){
  const next=view(options);
  assert.equal(read(next).targets.size,1);
  assert.equal(next.frame.walk.tree,undefined);
}
for(const change of [t=>t.reverse(),t=>t.push(t[0]),t=>t[0][1]=0,t=>t[0][0]=points.length,t=>t[0][1]=t[0][0]]){
  const bad=structuredClone(v);
  change(bad.frame.walk.tree);
  assert.equal(read(bad),null);
}
console.log('PASS',targets.size,'reachable choices,',walk.tree.length,'compact edges, manual and stride restrictions, bad trees refused');
// A side turn can use a non-tree edge, but never invent a geometric
// shortcut. A longer detour is required when the surveyed edge is absent.
const {redirect}=require('../game/waypoint-tree.js');
const graph=read(v);
const id=(x,y)=>targets.get([x+.5,y+.5,0].join()).path.at(-1);
const [left,right]=walk.joins[0],prefix=targets.get(String(points[left])).path;
assert.deepEqual(redirect(graph,prefix,prefix.length,right),prefix.concat(right));
assert(redirect({...graph,joins:[]},prefix,prefix.length,right).length>prefix.length+1);
const line=[id(1,0),id(2,0),id(3,0)];
assert.deepEqual(redirect(graph,line,2,0),[...line.slice(0,2),line[0],0]);
assert.deepEqual(redirect(graph,line,1,line[0]),line.slice(0,1));
assert.equal(redirect(graph,line,1,points.length),null);
assert.equal(redirect(graph,line,0,right),null);
const forged=structuredClone(v);
forged.frame.walk.joins=[[line[0],line[2]]];
assert.equal(read(forged),null);
console.log('PASS lateral route, absent edge, reversal, short landing, invalid junctions');
