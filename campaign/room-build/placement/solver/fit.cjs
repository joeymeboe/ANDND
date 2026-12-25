'use strict';
const {front,inward}=require('../coordinates.cjs');
const {overlaps}=require('../clearance/index.cjs');
const contains=([x,y,w,d],[a,b,u,v])=>a>=x && b>=y && a+u<=x+w && b+v<=y+d;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const center=([x,y,w,d])=>[x+w/2,y+d/2];
const rotate=([x,y,z],turn)=>[[x,y,z],[-y,x,z],[-x,-y,z],[y,-x,z]][turn];
const size=([w,d],turn)=>turn%2?[d,w]:[w,d];
function edge([x,y,w,d],side) {
  return ({north:y,east:x+w,south:y+d,west:x})[side];
}
function approach(rect,side,n=2) {
  const [x,y,w,d]=rect;
  return {north:[x,y-n,w,n],east:[x+w,y,n,d],south:[x,y+d,w,n],west:[x-n,y,n,d]}[side];
}
// Require the whole back, including spans meeting at a cell edge.
function walls(outline) {
  const internal=outline.internal??[];
  const segments=internal.concat(outline.loops.flatMap(loop=>
    loop.map((p,i)=>[p,loop[(i+1)%loop.length]])));
  function covers(rect,side) {
    const axis=inward[side][0]?0:1, k=1-axis;
    const value=edge(rect,side), end=rect[k]+rect[k+2];
    let cursor=rect[k];
    const runs=segments.filter(([a,b])=>a[axis]===value && b[axis]===value)
      .map(([a,b])=>[Math.min(a[k],b[k]),Math.max(a[k],b[k])]).sort((a,b)=>a[0]-b[0]);
    for(const [l,r] of runs) {
      if(l>cursor) break;
      cursor=Math.max(cursor,r);
    }
    return cursor>=end;
  }
  // Even approach strips must remain in the floor polygon. Starting from
  // validated rectangles, crossing a hole/boundary requires an interior cut.
  function cuts([x,y,w,d]) {
    if(x<0||y<0||x+w>outline.width||y+d>outline.depth) return true;
    return segments.some(([a,b])=>overlaps([x,y,w,d],
      [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])]));
  }
  function touches(rect,side) {
    const axis=inward[side][0]?0:1, k=1-axis, value=edge(rect,side);
    return segments.some(([a,b])=>a[axis]===value && b[axis]===value &&
      Math.max(a[k],b[k])>rect[k] && Math.min(a[k],b[k])<rect[k]+rect[k+2]);
  }
  return {covers,cuts,touches};
}
function conflict(a,b) {
  if (a.layer==='rug' || b.layer==='rug')
    return a.layer===b.layer && overlaps(a.rect,b.rect);
  const intersect=a.at[2]<b.at[2]+b.height && b.at[2]<a.at[2]+a.height;
  return (intersect && overlaps(a.rect,b.rect)) ||
    (b.layer==='floor' && a.access.some(r=>overlaps(r,b.rect))) ||
    (a.layer==='floor' && b.access.some(r=>overlaps(r,a.rect)));
}
function* coords(a,n,length,wall,lo,hi) {
  if(length>n) return;
  if(wall===lo) yield a;
  else if(wall===hi) yield a+n-length;
  else {
    for(let p=a;p<=a+n-length;p++) yield p;
    if(!Number.isInteger(n-length)) yield a+n-length;
  }
}
function fit(m,env,mount) {
  const {catalog,mask,boundary,style}=env, options=[],reasons=new Set();
  const support=typeof m.support==='string'?m.support:'top';
  const reject=why=>reasons.add(why);
  const variants=catalog.models.filter(v=>v.kind===m.kind&&v.support===support)
    .sort((a,b)=>compare(a.id,b.id));
  if (!variants.length) reject('no-model');
  const [x,y,w,d]=m.region, [tx,ty]=mount.target??center(m.region);
  const [cx,cy]=env.mid;
  for(const model of variants) {
    if(!mount.allow(model)) { reject('support'); continue; }
    const z=mount.base(model), height=model.size?.[2]??model.height;
    if(!Number.isFinite(z)||z<0||z+height>env.ceiling) { reject('height'); continue; }
    const layer=mount.layer(model,z);
    for(const turn of model.rotations) {
      const face=front[turn];
      if(!face || (front.includes(m.facing)&&face!==m.facing)) continue;
      const [nx,ny]=rotate([0,1,0],turn);
      if(m.wall && (inward[m.wall][0]!==nx || inward[m.wall][1]!==ny ||
          !mask.permits(m.action,m.wall))) { reject('approach-side'); continue; }
      const [u,v]=size(model.footprint,turn);
      if(u>w||v>d) { reject('size'); continue; }
      for(const a of coords(x,w,u,m.wall,'west','east')) for(const b of coords(y,d,v,m.wall,'north','south')) {
        env.tick(m.id);
        const rect=[a,b,u,v], [px,py]=center(rect);
        if(boundary.cuts(rect)||m.wall&&!boundary.covers(rect,m.wall)) { reject('wall'); continue; }
        const blocked=mask.why(rect,layer);
        if(blocked) { reject(blocked); continue; }
        const sides=m.clearance==='around'?front.filter(s=>s!==m.wall):
          m.action||m.clearance==='front'?[face]:[];
        let reach=rect;
        if(mount.basePose && m.clearance!=='around') {
          // An inset object is reached from the furniture front. Keep its
          // lateral span and reserve the full strip outside that front.
          const base=mount.basePose;
          if(face!==base.face || !contains(base.rect,rect) ||
            Math.abs(edge(base.rect,face)-edge(rect,face))>2) { reject('approach'); continue; }
          reach=nx ? [base.rect[0],b,base.rect[2],v] : [a,base.rect[1],u,base.rect[3]];
        }
        const access=sides.map(s=>approach(reach,s,m.clearance==='around'?1:2));
        if(access.some((r,i)=>boundary.cuts(r)||boundary.touches(reach,sides[i]))) { reject('approach'); continue; }
        const at=[px,py,z];
        const p={id:m.id,model:model.id,kind:m.kind,turn,face,at,height,rect,layer,access,
          parent:mount.parent,wall:m.wall??null,visibility:m.visibility,action:m.action};
        if(!mount.accept(p,model)) { reject('attachment'); continue; }
        const inwardScore=m.facing==='inward'?nx*(cx-px)+ny*(cy-py):0;
        const rank=[style && (model.style===style || model.styles?.includes(style))?0:1,
          ...(mount.rank?.(p,model)??[]), (tx-px)**2+(ty-py)**2,-inwardScore,
          -u*v,model.id,turn,a,b];
        options.push({p,rank});
      }
    }
  }
  options.sort((a,b)=>{
    for(let i=0;i<a.rank.length;i++) {
      const order=compare(a.rank[i],b.rank[i]);
      if(order) return order;
    }
    return 0;
  });
  return {poses:options.map(x=>x.p),reasons:[...reasons].sort()};
}
module.exports={fit,contains,center,rotate,size,compare,conflict,walls};
