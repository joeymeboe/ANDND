'use strict';
const {canStep,surfaces}=require('./index.cjs');
const {rect,dirs}=require('./compile.cjs');
const {inside,foundation}=require('./fitting.cjs');
const source=require('./ivlis.cjs');
const same=(u,v)=>JSON.stringify(u)===JSON.stringify(v);
function reachable(w,allow=()=>true){
 const seen=new Set([String(w.anchors.entry)]);
 for(const k of seen){
  const a=w.tiles[k];
  for(const [i,j] of dirs){
   const b=w.tiles[[a.x+i,a.y+j]];
   if(b&&allow(b)&&canStep(w,a.surface,b.surface))seen.add(String([b.x,b.y]));
  }
 }
 return seen;
}
function audit(w,spec=source){
 const issues=[],issue=(code,at)=>issues.push({code,at});
 const keys=new Set(w.cells.map(String)),road=new Set(w.road);
 const entries=Object.entries(w.tiles);
 const [x0,y0,x1,y1]=spec.bounds;
 for(const p of rect(x0,y0,x1-x0+1,y1-y0+1))if(!w.tiles[p])issue('missing',p);
 if(issues.length)return issues;
 if(!same(w.crossing,spec.crossing)||!same(w.river,spec.river))issue('profile',spec.river.id);
 if(!same(w.lots.map(l=>l.id),spec.lots.map(l=>l.id)))issue('sites',spec.registration.area);
 const frame=spec.registration;
 if(!same(w.anchors.approach,frame.join))issue('gate',frame.action);
 if(!same(w.anchors,spec.anchors)||!same(w.village.sites[frame.action],spec.anchors.action)||!same(w.village.sites[frame.exit],spec.anchors.west))issue('registration',frame.area);
 if(keys.size!==w.cells.length)issue('duplicate','cells');
 const index=new Set();
 for(const [id,group] of Object.entries(w.sections)){
  for(const k of group){
   const tile=w.tiles[k];
   if(!tile||String([tile.x,tile.y].map(v=>Math.floor(v/w.sectionSize)))!==id||index.has(k))issue('index',k);
   index.add(k);
  }
 }
 for(const [k,t] of entries){
  if(!index.has(k)||k!==String([t.x,t.y])||!t.surface.endsWith(':'+k))issue('index',k);
  if(keys.has(k)!==t.walk||t.tree&&(t.walk||t.sight))issue('permission',k);
  if(t.material==='bank'&&t.corners.some(z=>z<=spec.river.level))issue('bank',k);
  if(t.material==='water'&&(t.walk||t.z!==t.waterZ))issue('ford',k);
  if(t.material==='deck'&&(!t.walk||t.z-t.waterZ-w.crossing.thickness<w.crossing.clearance||!Number.isFinite(t.waterZ)))issue('clearance',k);
  if(t.waterZ!==undefined){
   if(t.waterZ!==spec.river.level||!(t.bedZ<t.waterZ)||!t.bedCorners.every(z=>z<t.waterZ))issue('reach',k);
   if(surfaces(w,k).slice(1).some(a=>a.walk))issue('permission',k);
  }
  if(!Number.isFinite(t.z)||Math.abs(t.z-(t.corners[0]+t.corners[2])/2)>.000051)issue('support',k);
  for(const [i,j,p,q] of [[1,0,[1,2],[0,3]],[0,1,[3,2],[0,1]]]){
   const b=w.tiles[[t.x+i,t.y+j]];
   if(!b)continue;
   for(const attr of ['corners','bedCorners']){
    if(attr==='corners'&&((t.material==='water')!==(b.material==='water')))continue;
    if(t[attr]&&b[attr]&&p.some((v,n)=>t[attr][v]!==b[attr][q[n]]))issue('edge',[k,[b.x,b.y],attr]);
   }
   if(road.has(k)&&road.has(String([b.x,b.y]))&&Math.abs(b.z-t.z)>spec.road.grade)issue('grade',k);
  }
 }
 for(const lot of w.lots){
  const {x,y,w:width,h,z,door,front}=lot;
  const pt=w.tiles[door],atRoad=[door[0]+front[2],door[1]+front[3]];
  if(!pt?.walk||pt.z!==z||!road.has(String(atRoad))||!same([front[0]+.5*front[2],front[1]+.5*front[3]],[door[0]+.5,door[1]+.5]))issue('frontage',lot.id);
  const piers=foundation(lot,(i,j)=>w.tiles[[i,j]]?.corners[0],spec.parcels.supportLimit);
  if(!piers||!same(piers,lot.supports??[]))issue('foundation',lot.id);
  if(!inside(door,spec.parcels.bounds)||Math.abs(pt?.z-w.tiles[atRoad]?.z)>spec.parcels.approachGrade)issue('frontage',lot.id);
  for(const p of rect(x,y,width,h)){
   const t=w.tiles[p];
   if(!t||t.walk||t.sight||!inside(p,spec.parcels.bounds)||road.has(String(p))||w.trail.includes(String(p)))issue('foundation',p);
  }
 }
 for(const {x,y,material,walk} of Object.values(w.tiles)){
  if(material==='deck'&&(x<=spec.anchors.far[0]||x>=spec.anchors.near[0]||y<spec.crossing.first||y>spec.crossing.last))issue('unauthorized-span',[x,y]);
  if(x===x1&&walk&&y!==spec.anchors.entry[1])issue('extra-exit',[x,y]);
 }
 const reached=reachable(w),dry=reachable(w,t=>t.material!=='deck'),byRoad=reachable(w,t=>road.has(String([t.x,t.y])));
 for(const k of keys)if(!reached.has(k))issue('isolated',k);
 if(dry.has(String(w.anchors.far)))issue('bypass',w.anchors.far);
 if(!byRoad.has(String(w.anchors.continuation)))issue('road',w.anchors.continuation);
 for(const k of w.trail)if(!dry.has(k))issue('trail',k);
 for(let y=spec.crossing.first;y<=spec.crossing.last;y++){
  for(let x=spec.anchors.far[0];x<spec.anchors.near[0];x++){
   const a=w.tiles[[x,y]],b=w.tiles[[x+1,y]];
   if(x===spec.anchors.far[0]&&(a.material!=='road'||!a.walk)||b.x===spec.anchors.near[0]&&(b.material!=='road'||!b.walk))issue('bearing',[x,y]);
   if(b.x<spec.anchors.near[0]&&b.material!=='deck'||!canStep(w,a.surface,b.surface)||!canStep(w,b.surface,a.surface))issue('landing',[x,y]);
  }
 }
 return issues;
}
const mutations={
 registration:w=>w.village.sites.e7[0]--,
 index:w=>Object.values(w.sections)[0].pop(),
 edge:w=>w.tiles['-31,82'].corners[1]+=.1,
 ford:w=>w.tiles['-36,89'].walk=true,
 clearance:w=>w.tiles['-36,91'].waterZ=.1,
 reach:w=>w.tiles['-35,84'].bedZ=0,
 grade:w=>w.tiles['-18,94'].z=1,
 frontage:w=>w.lots[0].door=[-5,88],
 foundation:w=>w.lots[1].z=.3,
 landing:w=>w.walls.push([-32,91,-1,0]),
 trail:w=>w.tiles[w.anchors.woods].walk=false
};
function fault(world,code){
 const copy=structuredClone(world);
 if(!Object.hasOwn(mutations,code))throw Error('unknown fault');
 mutations[code](copy);
 return copy;
}
module.exports={audit,reachable,fault,faults:Object.keys(mutations)};
