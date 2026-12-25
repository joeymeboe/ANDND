'use strict';
const inside=([x,y],[l,t,r,b])=>l<=x&&x<=r&&t<=y&&y<=b;
const round=n=>Math.round(n*10000)/10000;
const corners=([x,y])=>[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
const square=([x,y],w,h)=>Array.from({length:w*h},(_,i)=>[x+i%w,y+Math.floor(i/w)]);
function footprint(lot){return square([lot.x,lot.y],lot.w,lot.h)}
// Sample every structural contact, including interior supports. Foundations
// are separate from terrain. No fill or cut across neighboring ground.
function foundation(lot,height,limit){
 const piers=[];
 for(const [i,j] of square([lot.x,lot.y],lot.w+1,lot.h+1)){
  const base=height(i,j),rise=round(lot.z-base);
  if(!Number.isFinite(rise)||rise<0||rise>limit)return null;
  piers.push([i,j,base,lot.z]);
 }
 return piers.some(p=>p[2]!==p[3])?piers:[];
}
function fitLots(spec,reserved,road,height){
 const {bounds,supportLimit,approachGrade}=spec.parcels;
 const used=new Set(reserved),lots=[];
 // Enumerate outward-facing boundary cells from the actual swept road.
 const edges=[...road].map(k=>k.split(',').map(Number));
 for(const {id,w,h,side,preferred,axis=1} of spec.lots){
  const dx=axis===0?side:0,dy=axis===1?side:0;
  const distance=p=>Array.isArray(preferred)?Math.hypot(p[0]-preferred[0],p[1]-preferred[1]):Math.abs(p[1-axis]-preferred);
  const candidates=edges.filter(([i,j])=>!road.has(String([i+dx,j+dy]))).sort((a,b)=>distance(a)-distance(b)||a[0]-b[0]||a[1]-b[1]);
  let fit;
  for(const [i,j] of candidates){
   const door=[i+dx,j+dy],x=door[0]+(dx<0?-w:dx||-Math.floor(w/2)),y=door[1]+(dy<0?-h:dy||-Math.floor(h/2));
   const land=[...square([x,y],w,h),door];
   if(land.some(p=>!inside(p,bounds)||!inside(p,spec.bounds)||used.has(String(p))))continue;
   const levels=corners(door).map(p=>height(...p)),z=round((levels[0]+levels[2])/2);
   const roadZ=round((height(i,j)+height(i+1,j+1))/2);
   if(Math.abs(z-roadZ)>approachGrade||Math.max(...levels)-Math.min(...levels)>approachGrade)continue;
   const candidate={id,x,y,w,h,z,door,front:[door[0]+.5+.5*dx,door[1]+.5+.5*dy,dx?-dx:0,dy?-dy:0]};
   const supports=foundation(candidate,height,supportLimit);
   if(!supports)continue;
   if(supports.length)candidate.supports=supports;
   fit=candidate;
   for(const p of land)used.add(String(p));
   break;
  }
  if(!fit)throw Error('no supported frontage for '+id);
  lots.push(fit);
 }
 return lots;
}
// Sweep all feasible turning rows and columns in the authorized rectangle.
// Include the direct alignments first. Each pair of bends also covers a
// return leg beyond either seat, enabling a hairpin on a steep hillside.
function* bends({start:[x,y],end:[u,v],bounds:[l,t,r,b],halfWidth:w}){
 if(x===u||y===v)yield [];
 else {yield [[x,v]];yield [[u,y]]}
 if(x!==u)for(let row=t+w;row<=b-w;row++){
  if(row!==y&&row!==v)yield [[x,row],[u,row]];
 }
 if(y!==v)for(let col=l+w;col<=r-w;col++){
  if(col!==x&&col!==u)yield [[col,y],[col,v]];
 }
}
// The author specifies fixed seats and optional elbow sequences. Expand the
// entire width, including bends, before grading. Each attempt is isolated.
// Vertex lower bounds propagate over the real swept grid, so overlapping
// hairpins cannot make an ungraded shortcut through a lower leg.
function fitRoad(plan,height,blocked){
 const {start,end,bounds,halfWidth,grade,maxCut,maxFill}=plan;
 const reports=[],valid=[],seen=new Set();
 function attempt(elbows){
  const path=[start,...elbows,end],cells=new Map(),nodes=new Map();
  for(let n=1;n<path.length;n++){
   const [x,y]=path[n-1],[u,v]=path[n];
   if(x!==u&&y!==v)return 'non-cardinal';
   for(const p of square([Math.min(x,u)-halfWidth,Math.min(y,v)-halfWidth],Math.abs(u-x)+1+2*halfWidth,Math.abs(v-y)+1+2*halfWidth)){
    if(!inside(p,bounds)||blocked.has(String(p)))return 'protected';
    cells.set(String(p),p);
    for(const q of corners(p)){
     if(nodes.has(String(q)))continue;
     const ground=height(...q);
     nodes.set(String(q),{q,ground,lo:ground-maxCut,hi:ground+maxFill,links:new Set()});
    }
    const ring=corners(p).map(q=>nodes.get(String(q)));
    for(let i=0;i<4;i++){
     const a=ring[i],b=ring[(i+1)%4];
     a.links.add(b);b.links.add(a);
    }
   }
  }
  for(const seat of [start,end])for(const p of corners(seat)){
   const v=nodes.get(String(p));
   if(seat[2]<v.lo||seat[2]>v.hi)return 'earthwork';
   v.lo=v.hi=seat[2];
  }
  // Raise only as far as a fixed sill or adjacent lower limit requires.
  const queue=[...nodes.values()];
  for(const v of queue)for(const u of v.links){
   const floor=round(v.lo-grade);
   if(floor>u.hi+1e-8)return 'grade';
   if(floor>u.lo){u.lo=floor;queue.push(u)}
  }
  const heights=new Map(),stats={cut:0,fill:0,peak:0};
  for(const [k,v] of nodes){
   heights.set(k,v.lo);
   stats.cut+=Math.max(0,v.ground-v.lo);
   stats.fill+=Math.max(0,v.lo-v.ground);
   for(const u of v.links)stats.peak=Math.max(stats.peak,Math.abs(v.lo-u.lo));
  }
  if(stats.peak>grade+1e-8)return 'grade';
  valid.push({path,cells,heights,stats,cost:cells.size+stats.fill+stats.cut});
  return 'feasible';
 }
 for(const elbows of plan.candidates??bends(plan)){
  const key=JSON.stringify(elbows);
  if(seen.has(key))continue;
  seen.add(key);
  reports.push(attempt(elbows));
 }
 const result=valid.sort((a,b)=>a.cost-b.cost)[0];
 if(!result)throw Error('Withheld road '+reports.join(','));
 return {...result,reports};
}
module.exports={inside,fitRoad,fitLots,foundation,footprint};
