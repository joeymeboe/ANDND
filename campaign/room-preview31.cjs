// Offline orthographic review rasterizer. Includes no source imagery.
// One immutable fit for floor and overlays. Depth-tested, two-sided triangles.
// Square pixel coordinate system. X and Y in the survey plane, Z upward.
'use strict';
const a=require('node:assert/strict');
const {colors}=require('./room-art31.cjs');
function fit(model,{angle=.66,pitch=.81,width=320,height=276,pad=15}={}){
 const cs=Math.cos(angle),sn=Math.sin(angle),s=Math.sin(pitch),c=Math.cos(pitch);
 const turn=([x,y,z])=>[x*cs-y*sn,(y*cs+x*sn)*s-z*c,(y*cs+x*sn)*c+z*s];
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const f of model.faces)for(const v of f.points){
   const [x,y]=turn(v);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
 }
 const scale=Math.min((width-pad*2)/(x1-x0),(height-pad*2)/(y1-y0));
 a(Number.isFinite(scale)&&scale>0);
 const project=v=>{const [x,y,z]=turn(v);return [width*.5+(x-(x0+x1)*.5)*scale,height*.5+(y-(y0+y1)*.5)*scale,z]};
 function ground([u,v],z=0){
   const x=(u-width*.5)/scale+(x0+x1)*.5,y=((v-height*.5)/scale+(y0+y1)*.5+z*c)/s;
   a(s>0);
   return [x*cs+y*sn,y*cs-x*sn,z];
 }
 return {project,ground,width,height,scale};
}
function raster(model,view){
 const {width:w,height:h,project}=view;
 const pixels=Buffer.alloc(w*h*4),depth=new Float64Array(w*h).fill(-Infinity);
 for(let i=0;i<w*h;i++)pixels.writeUInt32BE(0x152732ff,i*4);
 function shade(f){
   const [p,q,r]=f.points,u=q.map((n,i)=>n-p[i]),v=r.map((n,i)=>n-p[i]);
   const [x,y,z]=u.map((_,i)=>u[(i+1)%3]*v[(i+2)%3]-v[(i+1)%3]*u[(i+2)%3]);
   const mag=Math.hypot(x,y,z);a(mag>1e-10,'Degenerate triangle');
   const light=.65+.36*Math.max(0,(-.32*x+.45*y+.83*z)/mag);
   return [0,2,4].map(i=>Math.min(255,Math.round(parseInt(colors[f.material].slice(i,i+2),16)*light)));
 }
 const same=(p,q)=>p[0]===q[0]&&p[1]===q[1]&&p[2]===q[2];
 for(const face of model.faces){
   // A reviewed prop can have coincident corners at the end of a fan.
   // Match the orbit encoder for these zero-area pieces. Keep the source
   // face indices intact for picking and reject other invalid triangles.
   if(face.kind==='piece'){
     const [p,q,r]=face.points;
     if(same(p,q)||same(p,r)||same(q,r))continue;
   }
   const rgb=shade(face),[[x,y,z],[j,k,l],[r,t,q]]=face.points.map(project);
   const div=(k-t)*(x-r)+(r-j)*(y-t);
   if(Math.abs(div)<1e-8)continue;
   const xmin=Math.max(0,Math.floor(Math.min(x,j,r))),xmax=Math.min(w-1,Math.ceil(Math.max(x,j,r)));
   const ymin=Math.max(0,Math.floor(Math.min(y,k,t))),ymax=Math.min(h-1,Math.ceil(Math.max(y,k,t)));
   for(let u=xmin;u<=xmax;u++)for(let v=ymin;v<=ymax;v++){
     const f=((k-t)*(u+.5-r)+(r-j)*(v+.5-t))/div;
     const g=((t-y)*(u+.5-r)+(x-r)*(v+.5-t))/div,b=1-f-g;
     if(Math.min(f,g,b)<-1e-7)continue;
     const d=f*z+g*l+b*q,i=u+w*v;
     if(depth[i]>=d)continue;
     depth[i]=d;
     for(let n=0;n<3;n++)pixels[i*4+n]=rgb[n];
   }
 }
 return {pixels,depth};
}
module.exports={fit,raster};
