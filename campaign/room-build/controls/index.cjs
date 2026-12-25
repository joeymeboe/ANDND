'use strict';
// Host adapter for the 4.4 visible slice only. A label is already an authorized
// choice before we draw a hit region. A model can never introduce a choice.
const delivery=require('../delivery/index.cjs');
const {separate}=require('./badges.cjs');
const {measure}=require('../render/indexed-png.cjs');
const epsilon=.0001;
const same=(a,b)=>Math.abs(a-b)<epsilon;

function bounds({faces}){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const f of faces)for(const p of f.points)for(let i=0;i<3;i++){
    lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);
  }
  return {lo,hi};
}
function objectBounds([x,y,z],models){
  // Match the 4.4 front-center marker at 55% of the admitted height.
  // The placement rect may leave up to half a unit of finish clearance.
  // A competing or missing match keeps just the original point target.
  const matches=models.filter(({lo,hi})=>{
    if(!same(z,lo[2]+(hi[2]-lo[2])*.55))return false;
    const face=(u,v,i,j)=>same(v,(lo[j]+hi[j])/2)&&
      (Math.abs(u-hi[i])<=.501||Math.abs(u-lo[i])<=.501);
    return face(x,y,0,1)||face(y,x,1,0);
  });
  if(matches.length!==1)return [];
  const {lo,hi}=matches[0];
  return [lo[0],hi[0]].flatMap(x=>[lo[1],hi[1]].flatMap(y=>[[x,y,lo[2]],[x,y,hi[2]]]));
}
function opening([x,y],openings,camera){
  const cuts=openings.filter(o=>same(x,o.center[0])&&same(y,o.center[1]));
  if(cuts.length!==1)return [];
  const {edge:[a,b],span}=cuts[0];
  const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);
  // A far edge may still be lowered to preserve another visible branch.
  const tall=camera.raised?camera.raised([a,b]):
    camera.project([...a,0])[0]<camera.project([...b,0])[0];
  return [-span/2,span/2].flatMap(t=>{
    const u=x+t*dx,v=y+t*dy;
    return [[u,v,tall?12.7:1.65],[u-3*dy,v+3*dx,.4]];
  });
}
function hull(points){
  const list=points.sort(([x,y],[u,v])=>x-u||y-v);
  const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function half(ps){
    const result=[];
    for(const p of ps){
      while(result.length>1&&side(result.at(-2),result.at(-1),p)<=0)result.pop();
      result.push(p);
    }
    return result.slice(0,-1);
  }
  return [...half(list),...half(list.reverse())];
}
function regions(frame,{visible,anchors,session},cameras){
  const models=visible.pieces.map(bounds);
  for(const [i,v] of frame.views.entries()){
    const camera=cameras[i],hits=[];
    for(const {point,choice,available} of frame.portals){
      if(!available||frame.portals.filter(p=>p.point===point).length!==1)continue;
      const {verb}=session.actions.find(a=>a.id===choice);
      // Only the observer can issue a reviewed object offer. No scan of
      // actions or scenery can add a missing portal to this frame.
      const vertices=['inspect','check','take'].includes(verb)?objectBounds(anchors[point],models):
        verb==='go'?opening(anchors[point],visible.openings,camera):[];
      if(!vertices.length)continue;
      const polygon=hull(vertices.map(camera.project));
      if(polygon.length>=3)hits.push({point,polygon});
    }
    if(hits.length)v.hits=hits;
  }
}
function create(render=require('../render/shell/index.cjs').render){
  // The only retained pair belongs to 4.3. Borrow its projection functions
  // during the synchronous call, including when it serves a cache hit.
  let active=null;
  const base=delivery.create((visible,width)=>{
    const pair=render(visible,width);
    return {width:pair.width,height:pair.height,views(anchors){
      active=pair.cameras;
      return pair.views(anchors);
    }};
  });
  function clear(){active=null;base.clear()}
  function frame(request,limits){
    try{
      const result=base.frame(request,limits);
      if(!result)return null;
      regions(result,request,active);
      separate(result);
      if(!measure(result,request.house,request.session,limits).fits){clear();return null}
      return result;
    }catch{clear();return null}
    finally{active=null}
  }
  return Object.freeze({frame,clear});
}
module.exports=Object.freeze({create});
