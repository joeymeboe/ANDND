'use strict';
// Local section vertices use half-foot XY and Z. Faces are triangles in the
// same shape accepted by the existing shell. No section creates an action.
const kinds=new Set(['stairs','rail','column','opening','niche','partition','raised-floor','water','slope','curve']);
const palettes=new Set(['stone','slab','iron','wood','oak','floor','plank','velvet','slate','lead','shadow']);
const finding=(s,c)=>({code:'unresolved-section',owner:'chat4',severity:'hold',subject:s.id||'section',cause:c,suggestedChange:'Provide reviewed measurements for this section.',evidenceRef:s.evidenceRef??null});
function build(sections){
 const faces=[],occlusion=[],findings=[];
 if(!Array.isArray(sections))return {version:1,value:null,findings:[finding({},'Expected an array of measured sections')]};
 const ids=new Set();
 for(const s of sections){
  if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id)||!kinds.has(s.kind)||!palettes.has(s.material)||!Array.isArray(s.points)||s.points.length<2||s.points.length>64||!s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||!Number.isFinite(s.baseZ)||!Number.isFinite(s.topZ)||s.topZ<s.baseZ){findings.push(finding(s||{},'Missing or unsupported section measurements'));continue}
  ids.add(s.id);
  const points=s.points,mat=s.material,local=[];
  const tri=(a,b,c)=>local.push({points:[a,b,c],material:mat,kind:s.kind,section:s.id});
  const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d)};
  const p=(v,z)=>[v[0],v[1],z];
  const wall=(a,b,lo,hi)=>{if(hi>lo)quad(p(a,lo),p(b,lo),p(b,hi),p(a,hi))};
  const distinct=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])>1e-8;
  if(points.some((v,i)=>i&& !distinct(v,points[i-1]))){findings.push(finding(s,'Repeated endpoints'));continue}
  if(s.voids&&(!Array.isArray(s.voids)||s.voids.length>1||!['raised-floor','water'].includes(s.kind))){findings.push(finding(s,'Only one measured rectangular void is supported'));continue}
  if(['raised-floor','water'].includes(s.kind)){
   if(points.length!==4){findings.push(finding(s,'A measured four-corner surface is required'));continue}
   const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
   const turns=points.map((v,i)=>cross(v,points[(i+1)%4],points[(i+2)%4]));
   if(!turns.every(x=>x>1e-8)&&!turns.every(x=>x< -1e-8)){findings.push(finding(s,'Surface must be convex and ordered'));continue}
   if(s.voids?.length){
    const xs=[...new Set(points.map(v=>v[0]))].sort((a,b)=>a-b),ys=[...new Set(points.map(v=>v[1]))].sort((a,b)=>a-b),v=s.voids[0];
    if(xs.length!==2||ys.length!==2||!Array.isArray(v)||v.length!==4||!v.every(Number.isFinite)||v[0]<=xs[0]||v[1]<=ys[0]||v[2]>=xs[1]||v[3]>=ys[1]||v[0]>=v[2]||v[1]>=v[3]){findings.push(finding(s,'Void and surface must be measured axis-aligned rectangles'));continue}
    const [x0,x1]=xs,[y0,y1]=ys,[l,t,r,b]=v;
    const rectangle=(x,y,u,w)=>quad(p([x,y],s.topZ),p([u,y],s.topZ),p([u,w],s.topZ),p([x,w],s.topZ));
    rectangle(x0,y0,x1,t);rectangle(x0,b,x1,y1);rectangle(x0,t,l,b);rectangle(r,t,x1,b);
    const loop=[[l,t],[r,t],[r,b],[l,b]];
    for(let i=0;i<4;i++)wall(loop[i],loop[(i+1)%4],s.baseZ,s.topZ);
   }else quad(...points.map(v=>p(v,s.topZ)));
   for(let i=0;i<4;i++)wall(points[i],points[(i+1)%4],s.baseZ,s.topZ);
  } else if(s.kind==='stairs'){
   if(points.length!==4||!Number.isInteger(s.steps)||s.steps<1||s.steps>64||s.topZ===s.baseZ){findings.push(finding(s,'Stair tread corners, count and rise required'));continue}
   const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
   for(let i=0;i<s.steps;i++){
    const t=i/s.steps,u=(i+1)/s.steps,z=s.baseZ+(s.topZ-s.baseZ)*(i+1)/s.steps;
    const a=lerp(points[0],points[3],t),b=lerp(points[1],points[2],t),c=lerp(points[1],points[2],u),d=lerp(points[0],points[3],u);
    quad(p(a,z),p(b,z),p(c,z),p(d,z));wall(a,b,s.baseZ+(s.topZ-s.baseZ)*t,z);
    wall(a,d,s.baseZ,z);wall(c,b,s.baseZ,z);
   }
   wall(points[3],points[2],s.baseZ,s.topZ);
  } else if(s.kind==='opening'){
   // Opening spans must already be split into reviewed jamb and arch profiles.
   // Refuse a solid fill or a guessed arch.
   if(!s.openingRef||points.length!==2||!Number.isFinite(s.springZ)||s.springZ<s.baseZ||s.springZ>=s.topZ){findings.push(finding(s,'Opening reference and measured arch spring required'));continue}
   const [a,b]=points,segments=12,span=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=s.thickness;
   if(!Number.isFinite(depth)||depth<=0||depth>span/2){findings.push(finding(s,'Measured arch thickness required'));continue}
   const nx=-(b[1]-a[1])/span*depth,ny=(b[0]-a[0])/span*depth;
   const back=q=>[q[0]+nx,q[1]+ny,q[2]];
   const arch=[];
   for(let i=0;i<=segments;i++){
    const t=i/segments,z=s.springZ+(s.topZ-s.springZ)*Math.sin(Math.PI*t);
    arch.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z]);
   }
   for(let i=1;i<arch.length;i++)quad(arch[i-1],arch[i],back(arch[i]),back(arch[i-1]));
   quad(p(a,s.baseZ),p(a,s.springZ),back(p(a,s.springZ)),back(p(a,s.baseZ)));
   quad(p(b,s.baseZ),back(p(b,s.baseZ)),back(p(b,s.springZ)),p(b,s.springZ));
   faces.push(...local);occlusion.push({id:s.id,kind:s.kind,points,openingRef:s.openingRef});continue;
  } else if(s.kind==='niche'){
   if(points.length<3||!Number.isFinite(s.thickness)||s.thickness<=0){findings.push(finding(s,'Measured return and thickness required'));continue}
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const n=[-(b[1]-a[1])*s.thickness/len,(b[0]-a[0])*s.thickness/len];
    const c=[b[0]+n[0],b[1]+n[1]],d=[a[0]+n[0],a[1]+n[1]];
    wall(a,b,s.baseZ,s.topZ);wall(c,d,s.baseZ,s.topZ);
    wall(d,a,s.baseZ,s.topZ);wall(b,c,s.baseZ,s.topZ);
    quad(p(a,s.topZ),p(b,s.topZ),p(c,s.topZ),p(d,s.topZ));
   }
  } else if(s.kind==='column'){
   if(points.length<3){findings.push(finding(s,'Measured column footprint required'));continue}
   for(let i=0;i<points.length;i++)wall(points[i],points[(i+1)%points.length],s.baseZ,s.topZ);
   for(let i=1;i<points.length-1;i++)tri(p(points[0],s.topZ),p(points[i],s.topZ),p(points[i+1],s.topZ));
  } else if(s.kind==='slope'){
   if(points.length!==4||s.topZ===s.baseZ){findings.push(finding(s,'Measured slope corners and elevations required'));continue}
   quad(p(points[0],s.baseZ),p(points[1],s.baseZ),p(points[2],s.topZ),p(points[3],s.topZ));
   wall(points[2],points[3],s.baseZ,s.topZ);
   tri(p(points[0],s.baseZ),p(points[3],s.baseZ),p(points[3],s.topZ));
   tri(p(points[1],s.baseZ),p(points[2],s.topZ),p(points[2],s.baseZ));
  } else {
   if(s.kind==='rail'&&s.topZ-s.baseZ>1.2){findings.push(finding(s,'Rail height exceeds measured profile limit'));continue}
   if(!Number.isFinite(s.thickness)||s.thickness<=0){findings.push(finding(s,'Measured profile thickness required'));continue}
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const n=[-(b[1]-a[1])*s.thickness/len,(b[0]-a[0])*s.thickness/len];
    const c=[b[0]+n[0],b[1]+n[1]],d=[a[0]+n[0],a[1]+n[1]];
    wall(a,b,s.baseZ,s.topZ);wall(c,d,s.baseZ,s.topZ);
    wall(d,a,s.baseZ,s.topZ);wall(b,c,s.baseZ,s.topZ);
    quad(p(a,s.topZ),p(b,s.topZ),p(c,s.topZ),p(d,s.topZ));
   }
  }
  faces.push(...local);occlusion.push({id:s.id,kind:s.kind,points,baseZ:s.baseZ,topZ:s.topZ});
 }
 return {version:1,value:{faces,occlusion,targets:[]},findings};
}
module.exports={build};
