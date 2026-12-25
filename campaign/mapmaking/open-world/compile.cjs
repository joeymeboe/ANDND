'use strict';
const {createHash}=require('node:crypto');
const {inside,fitRoad,fitLots}=require('./fitting.cjs');
const source=require('./ivlis.cjs');
const {address,local}=require('./index.cjs');
const key=(x,y)=>x+','+y;
const round=n=>Math.round(n*10000)/10000;
const clamp=n=>Math.max(0,Math.min(1,n));
const digest=a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
const check=(pass,why)=>{if(!pass)throw Error(why)};
const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
function profile(points,t){
 const k=points.findIndex(([a])=>a>=t);
 if(k<0)return points.at(-1)[1];
 if(k===0)return points[0][1];
 const [a,b]=points[k-1],[c,d]=points[k];
 return b+(d-b)*(t-a)/(c-a);
}
function rect(x,y,w,h){
 return Array.from({length:w*h},(_,i)=>[x+i%w,y+Math.floor(i/w)]);
}
function reserve(env,a,frame){
 const street=new Set(env.cells.map(String));
 const sites=Object.fromEntries(Object.entries(env.anchors).map(([id,v])=>{
  check(street.has(String(v.at)),id+' lost access');
  return [id,v.at];
 }));
 check(String(sites[frame.action])===String(a.action)&&String(sites[frame.exit])===String(a.west)&&street.has(String(a.approach)),'Village registration');
 for(const pt of env.cells)check(String(local(address(pt,frame),frame))===String(pt),'address '+pt);
 const footprints=env.objects.filter(o=>o.kind==='building').map(({role,mask,x,y,w,h})=>({role,mask:mask??rect(x,y,w,h)}));
 return {pin:env.pin,sites,footprints,street};
}
function compile(spec=source,{reverse=false,env}={}){
 const {registration,terrain,woods}=spec;
 env??=require('../../catalog66/index.cjs').authored(registration.campaign).environment.areas[registration.area];
 const {bounds:[left,top,right,bottom],anchors:a,river:r,crossing:c,road:g,sectionSize:size}=spec;
 const {street,...village}=reserve(env,a,registration);
 const wet=(x,y)=>{const edge=Math.round(profile(r.reaches,y));return x>=edge&&x<edge+r.width};
 const onDeck=(x,y)=>wet(x,y)&&y>=c.first&&y<=c.last;
 const west=a.far[0],east=a.near[0];
 check(c.deckZ-r.level-c.thickness>=c.clearance,'under-deck clearance');
 const road=new Set(),trail=new Set();
 for(let x=left;x<=right;x++){
  const y=Math.round(profile(g.guide,x));
  for(let dy=-g.halfWidth;dy<=g.halfWidth;dy++){
   check(!wet(x,y+dy)||onDeck(x,y+dy),'road enters water '+key(x,y+dy));
   road.add(key(x,y+dy));
  }
 }
 for(let i=1;i<spec.trail.length;i++){
  const [x,y]=spec.trail[i-1],[u,v]=spec.trail[i];
  check(x===u||y===v,'orthogonal trail');
  for(const p of rect(Math.min(x,u),Math.min(y,v),1+Math.abs(u-x),1+Math.abs(v-y)))trail.add(String(p));
 }
 // Vertex coordinates name the NW corner of a cell. All sections sample
 // the same lattice. River edges are fixed before the upland blend.
 function natural(i,j){
  const x=i-.5,y=j-.5;
  const adj=[[i,j],[i-1,j],[i-1,j-1],[i,j-1]];
  if(adj.some(p=>onDeck(...p)))return c.deckZ;
  const d=Math.max(0,west+.5-x,x-east+.5);
  const ramp=c.deckZ*clamp(1-d/c.run);
  const dy=Math.abs(y-a.deck[1]);
  const apron=clamp((dy-(c.last-c.first+1)/2)/terrain.apronBlend);
  if(!apron)return round(ramp);
  const coast=Math.max(profile(r.reaches,y)-.5-x,x-profile(r.reaches,y)-r.width+.5);
  const [base,swell,fx,fy,detail,f]=terrain.relief;
  const relief=base+swell*Math.sin(x*fx+y*fy)+detail*Math.cos(y*f);
  const hill=relief*clamp((terrain.uplandEdge-x)/terrain.transition)*clamp((Math.abs(y-profile(g.guide,x))-terrain.verge)/terrain.transition);
  const rim=r.level+r.freeboard;
  const land=adj.some(p=>wet(...p))?rim:rim+(hill-rim)*clamp((coast-.5)/terrain.bankBlend);
  const z=round(ramp+(land-ramp)*apron);
  const patch=terrain.slope;
  if(patch&&inside([i,j],patch.bounds)&&!adj.some(p=>wet(...p))){
   const [u,v,h]=patch.origin;
   return round(h+patch.dx*(i-u)+patch.dy*(j-v));
  }
  return z;
 }
 const [depthAmp,depthX,depthY]=terrain.bedVariation;
 const protectedCells=new Set([...street,...road,...trail,...village.footprints.flatMap(o=>o.mask.map(String)),...(spec.reserved??[]).map(String)]);
 for(const p of rect(left,top,right-left+1,bottom-top+1))if(wet(...p))protectedCells.add(String(p));
 const branch=g.branch&&fitRoad(g.branch,natural,protectedCells);
 if(branch)for(const k of branch.cells.keys()){road.add(k);protectedCells.add(k)}
 const vertex=(i,j)=>branch?.heights.get(key(i,j))??natural(i,j);
 const lots=fitLots(spec,protectedCells,road,vertex);
 const solid=new Set(lots.flatMap(l=>rect(l.x,l.y,l.w,l.h).map(String)));
 for(const l of lots)protectedCells.add(String(l.door));
 const sections={},out={},walls=[];
 const coords=rect(left,top,right-left+1,bottom-top+1);
 const indices=new Map();
 for(const p of coords){
  const id=p.map(q=>Math.floor(q/size)).join(',');
  if(!indices.has(id))indices.set(id,[]);
  indices.get(id).push(p);
 }
 const order=[...indices.keys()];
 for(const id of reverse?[...order].reverse():order){
  const peers=indices.get(id);
  sections[id]=peers.map(String);
  for(const [x,y] of peers){
   const k=key(x,y),water=wet(x,y),deck=onDeck(x,y),bank=!water&&dirs.some(([i,j])=>wet(x+i,y+j));
   const vertices=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
   const corners=water&&!deck?Array(4).fill(r.level):vertices.map(p=>vertex(...p));
   const z=round((corners[0]+corners[2])/2);
   const woodland=inside([x,y],woods.bounds)&&Math.abs(y-profile(g.guide,x))>woods.setback;
   const material=deck?'deck':water?'water':road.has(k)?'road':bank?'bank':woodland?'woods':'meadow';
   const tree=woodland&&!water&&!bank&&!protectedCells.has(k)&&!solid.has(k)&&
    ((Math.imul(x,73856093)^Math.imul(y,19349663))>>>0)%100<woods.density;
   const border=x===left||x===right||y===top||y===bottom;
   const walk=(!border||k===String(a.entry))&&(!water||deck)&&!tree&&!solid.has(k);
   const tile=out[k]={x,y,z,material,walk,sight:!tree&&!solid.has(k),corners,tree,
    surface:(deck?'deck':water?'water':'ground')+':'+k};
   if(water){
    const bedCorners=vertices.map(([i,j])=>round(r.level-r.depth+depthAmp*Math.sin(i*depthX+j*depthY)));
    Object.assign(tile,{waterZ:r.level,bedZ:round((bedCorners[0]+bedCorners[2])/2),bedCorners});
   }
  }
 }
 const tiles=Object.fromEntries(coords.map(p=>[String(p),out[p]]));
 // A solitary thicket must not produce a clickable island. Clear only
 // editable trees that connect a trapped component to the reachable side.
 const clearings=[];
 for(;;){
  const reached=new Set([String(a.entry)]);
  for(const k of reached){
   const {x,y}=tiles[k];
   for(const [i,j] of dirs)if(tiles[key(x+i,y+j)]?.walk)reached.add(key(x+i,y+j));
  }
  const trapped=coords.filter(p=>tiles[p].walk&&!reached.has(String(p)));
  if(!trapped.length)break;
  const next=trapped.flatMap(([x,y])=>dirs.map(([i,j])=>tiles[key(x+i,y+j)]))
   .find(t=>t?.tree&&t.x>left&&t.x<right&&t.y>top&&t.y<bottom&&dirs.some(([i,j])=>reached.has(key(t.x+i,t.y+j))));
  check(next,'unreachable ground at '+trapped[0]);
  clearings.push([next.x,next.y]);
  Object.assign(next,{walk:true,sight:true,tree:false});
 }
 const cells=coords.filter(p=>tiles[p].walk);
 for(const [x,y] of cells){
  for(const [i,j] of dirs){
   if(street.has(key(x+i,y+j))&&key(x+i,y+j)!==String(a.west))walls.push([x,y,i,j]);
  }
 }
 const body={version:1,feet:spec.feet,bounds:spec.bounds,sectionSize:size,anchors:a,river:r,crossing:c,village,
  lots,clearings,cells,walls,tiles,sections:Object.fromEntries(order.map(id=>[id,sections[id]])),trail:[...trail],road:[...road].filter(k=>tiles[k].walk),maxGrade:g.grade};
 if(branch)body.branch={path:branch.path,reports:branch.reports,stats:branch.stats};
 const world={...body,revision:digest(body)};
 const faults=require('./audit.cjs').audit(world,spec);
 if(faults.length)throw Error('Withheld '+JSON.stringify(faults[0]));
 return world;
}
module.exports={compile,digest,rect,dirs};
if(require.main===module){
 const world=compile();
 const fs=require('node:fs'),path=__dirname+'/world.json',tmp=path+'.'+process.pid;
 fs.writeFileSync(tmp,JSON.stringify(world)+'\n',{flag:'wx'});
 fs.renameSync(tmp,path);
 console.log(world.revision,world.cells.length,world.lots);
}
