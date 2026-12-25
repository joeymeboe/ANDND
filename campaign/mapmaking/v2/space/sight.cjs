'use strict';
// All coordinates below are room-local half feet. A registered sample is a
// possible observer, never by itself an entitlement to see a cell.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {footprint}=require('../../../room-build/authoring/schema/footprint.cjs');
const {read}=require('../../../room-build/render/shell/surfaces.cjs');
const {unitsPerSquare:step}=require('../../../room-build/placement/coordinates.cjs');
const {prepare:legacy}=require('../../survey/sight/index.cjs');

const check=ok=>{if(!ok)throw Error('Invalid sight geometry')};
const key=p=>p.join(',');
const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
const byPoint=([x,y],[u,v])=>y-v||x-u;
const center=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isSafeInteger(x)&&x%step===step/2);
const move=([x,y],[dx,dy])=>[x+step*dx,y+step*dy];
const square=([x,y])=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+u*step/2,y+v*step/2]);
const edge=(p,i)=>[square(p)[i],square(p)[(i+1)%4]];
const edgeKey=([a,b])=>byPoint(a,b)<0?key([a,b]):key([b,a]);

function contour(points){
  const mask=new Set(points.map(key)),edges=new Map(),loops=[];
  for(const p of [...points].sort(byPoint))for(const [i,d] of dirs.entries()){
    if(mask.has(key(move(p,d))))continue;
    const [a,b]=edge(p,i);
    check(!edges.has(key(a))); // point-touching loops need a reviewed choice
    edges.set(key(a),[a,b]);
  }
  while(edges.size){
    const start=edges.keys().next().value,loop=[];
    let cursor=start;
    do{
      const [a,b]=edges.get(cursor);
      edges.delete(cursor);
      loop.push(a);
      cursor=key(b);
    }while(cursor!==start);
    loops.push(loop);
  }
  return loops;
}

function indexSamples(room){
  const samples=new Map(),positions=new Set();
  for(const s of room.samples){
    check(center(s.point)&&!samples.has(key(s.point))&&s.at.length===3&&s.at.every(Number.isSafeInteger)&&
      !positions.has(key(s.at))&&typeof s.solid==='boolean'&&Array.isArray(s.neighbors));
    samples.set(key(s.point),s);positions.add(key(s.at));
  }
  const partitions=new Map(),boundary=[];
  for(const s of samples.values())for(const [i,d] of dirs.entries()){
    const next=samples.get(key(move(s.point,d)));
    if(!next)boundary.push(edge(s.point,i));
    if(s.solid||!next||next.solid)continue;
    const connected=s.neighbors.some(p=>equal(p,next.at));
    check(connected===next.neighbors.some(p=>equal(p,s.at)));
    if(!connected&&!require('../../../dm-house-crossings43.cjs').furnitureEdge(room.reference,s.at,next.at))partitions.set(edgeKey(edge(s.point,i)),edge(s.point,i));
  }
  return {samples,boundary,partitions};
}

// A calibrated cell union is a private tracing suggestion, never an outline
// accepted by footprint() or a source of new travel or sight permissions.
function proposal(room,coord){
  const {partitions}=indexSamples(room);
  return {basis:'cells-only',width:coord.width,depth:coord.depth,
    loops:contour(room.samples.map(s=>s.point)),internal:[...partitions.values()],
    solids:room.samples.filter(s=>s.solid).map(s=>s.point)};
}
function wallKeys(outline){
  const keys=new Set();
  function add(a,b){
    const d=b.map((n,i)=>Math.sign(n-a[i]));
    while(!equal(a,b)){
      const q=move(a,d);
      keys.add(edgeKey([a,q]));a=q;
    }
  }
  for(const loop of outline.loops)loop.forEach((a,i)=>add(a,loop[(i+1)%loop.length]));
  for(const [a,b] of outline.internal)add(a,b);
  return keys;
}

const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
function hull(source,target){
  const points=[source,...square(target)].sort(byPoint);
  function half(list){
    const result=[];
    for(const p of list){
      while(result.length>1&&cross(result.at(-2),result.at(-1),p)<=0)result.pop();
      result.push(p);
    }
    return result.slice(0,-1);
  }
  return [...half(points),...half(points.reverse())];
}

// Clip a blocker against the OPEN convex hull of the eye and a complete
// target square. Boundary contact is harmless. Any interior cut withholds
// the whole target, even when a ray to its center would just scrape past.
function crosses(polygon,[a,b]){
  let lo=0,hi=1;
  for(const [i,p] of polygon.entries()){
    const q=polygon[(i+1)%polygon.length],s=cross(p,q,a),t=cross(p,q,b);
    if(s<=0&&t<=0)return false;
    if(s<=0)lo=Math.max(lo,s/(s-t));
    if(t<=0)hi=Math.min(hi,s/(s-t));
    if(lo>=hi)return false;
  }
  return true;
}

function prepare(room,scenic=[],fullRoom=false){
  const rows=room.samples.filter(s=>!s.solid),a=room.outline;
  if(room.status!=='measured'||room.hold||!a)return null;
  const {samples,partitions}=indexSamples(room);
  const [,,nc,nr]=room.registration.bounds;
  const verify=footprint({width:nr*step,depth:nc*step},a,check);
  const shell={version:1,loops:a.loops,walls:[],partitions:a.internal,openings:[],pieces:[],lights:[]};
  if(fullRoom)shell.walls=a.loops.flatMap(loop=>loop.map((p,i)=>[p,loop[(i+1)%loop.length]]));
  const {bands}=read(shell,{});
  const walls=wallKeys(a);
  for(const k of partitions.keys())check(walls.has(k));
  for(const s of samples.values()){
    verify([s.point[0]-step/2,s.point[1]-step/2,step,step],null,'sample');
    check(s.solid||!a.solids.some(p=>equal(p,s.point)));
  }
  if(fullRoom){
    // Connected exploration reveals only this measured outline, including
    // furniture bays and partitions. Only original non-solid samples can
    // be actor positions or steps. Never fill an outline's bounding box.
    const display=[];
    for(const {x0,x1,y0,y1} of bands)
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)display.push([(x+.5)*step,(y+.5)*step]);
    const positions=rows.map(({at,point})=>({at,point}));
    return {room:room.id,positions,display,shell};
  }
  // The legacy and authoring readers still need individual sight lines.
  check(Array.isArray(scenic)&&scenic.length<=64);
  const transparent=s=>s&&!s.solid;
  const blockers=[];
  for(const s of room.samples.filter(transparent))for(const [i,d] of dirs.entries()){
    const other=samples.get(key(move(s.point,d))),line=edge(s.point,i);
    if(!transparent(other)||walls.has(edgeKey(line)))blockers.push(line);
  }
  const baseline=legacy(room).value.positions;
  // Only expressly surveyed, non-walkable bays are eligible. Keep every
  // occluder except the destination solid's own artificial movement edge.
  const bays=scenic.map(p=>{
    check(center(p)&&a.solids.some(q=>equal(p,q))&&!rows.some(s=>equal(p,s.point)));
    verify([p[0]-step/2,p[1]-step/2,step,step],null,'scenic');
    const sides=new Set(dirs.map((_,i)=>edgeKey(edge(p,i))));
    return {p,edges:blockers.filter(e=>!sides.has(edgeKey(e))||walls.has(edgeKey(e)))};
  });
  const positions=rows.map((s,i)=>{
    const seen=[];
    for(const [j,t] of rows.entries()){
      const cone=hull(s.point,t.point);
      if(i===j||!blockers.some(edge=>crosses(cone,edge)))seen.push(j);
    }
    const dressing=bays.filter(({p,edges})=>{
      const cone=hull(s.point,p);
      return !edges.some(e=>crosses(cone,e));
    }).map(b=>b.p);
    return {at:s.at,point:s.point,seen,legacy:baseline[i].mode,...(bays.length?{dressing}:{})};
  });
  return {room:room.id,positions,walls:[...walls]};
}

// Cache the measured shell once per room and projection mode.
// Only immutable survey inputs belong here, never an observer or a save.
const cache=new Map();
function geometry(r,scenic,fullRoom){
  const id=createHash('sha256').update(JSON.stringify([r,scenic,fullRoom])).digest('hex');
  if(!cache.has(id)){
    const precomputed=prepare(r,scenic,fullRoom);
    if(cache.size>=8)cache.delete(cache.keys().next().value);
    cache.set(id,structuredClone(precomputed));
  }
  return cache.get(id);
}

// Require a real lit observer even when showing the full room. Always
// start with fresh openings, pieces and lights for the current decision.
function slice(prepared,observation){
  const o=observation;
  if(!prepared||o?.place!==prepared.room||o.canSee!==true||o.current!==true||
     o.pending!==false||o.combat!==false||o.paused!==false||o.concluded===true||
     !Array.isArray(o.cells))return null;
  const here=prepared.positions.find(row=>equal(row.at,o.position));
  if(!here||!o.cells.some(p=>equal(p,here.at)))return null;
  if(prepared.shell)return {here,visible:structuredClone(prepared.shell),
    points:prepared.positions.map(s=>s.point),display:prepared.display};
  return view(prepared,here,o.cells);
}

function view(prepared,here,cells){
  const admitted=new Map();
  for(const i of here.seen){
    const s=prepared.positions[i];
    if(cells.some(p=>equal(p,s.at)))admitted.set(key(s.point),s);
  }
  if(!admitted.has(key(here.point)))return null;
  const points=[here.point],walls=new Set(prepared.walls);
  admitted.delete(key(here.point));
  for(const p of points)for(const [i,d] of dirs.entries()){
    const v=move(p,d);
    if(admitted.has(key(v))&&!walls.has(edgeKey(edge(p,i)))){
      points.push(v);admitted.delete(key(v));
    }
  }
  const scenic=(here.dressing??[]).filter(p=>dirs.some((d,i)=>
    points.some(q=>equal(q,move(p,d)))&&!walls.has(edgeKey(edge(p,i)))));
  let loops,display=points.concat(scenic);
  try{loops=contour(display)}
  catch{
    display=points;
    try{loops=contour(points)}
    catch{points.length=1;loops=contour(points)}
  }
  const visible=surface(loops,walls,display);
  return {visible,points,here,...(scenic.length?{display}:{})};
}

function surface(loops,walls,display){
  const physical=[],partitions=[];
  for(const loop of loops)for(const [i,p] of loop.entries()){
    const pair=[p,loop[(i+1)%loop.length]];
    if(walls.has(edgeKey(pair)))physical.push(pair);
  }
  // A partition changes from a boundary to an interior wall once both
  // sides have been seen. Keep that wall exactly once, with no new door.
  const occupied=new Set(display.map(key));
  for(const p of display)for(const i of [1,2]){
    if(!occupied.has(key(move(p,dirs[i]))))continue;
    const pair=edge(p,i);
    if(walls.has(edgeKey(pair)))partitions.push(pair);
  }
  return {version:1,loops,walls:physical,partitions,openings:[],lights:[],pieces:[]};
}

module.exports={prepare,proposal,slice,geometry};
