'use strict';
// Shared offline mesh checks. Canonical space is Z up, +Y front, half feet.
// No survey coordinates, actor logic or display grants belong here.
const {createHash}=require('node:crypto');
const digest=b=>createHash('sha256').update(b).digest('hex');
const check=(ok,message)=>{ if (!ok) throw new RangeError(message); };
const round=x=>Math.round(x*1e6)/1e6;
const triple=p=>Array.isArray(p)&&p.length===3&&Array.from(p).every(n=>Number.isFinite(n)&&Math.abs(n)<=1024);
const sub=(p,q)=>p.map((v,i)=>v-q[i]);
const cross=(u,v)=>u.map((_,i)=>u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3]);
const normal=([a,b,c])=>cross(sub(b,a),sub(c,a));

function bounds(faces) {
  check(Array.isArray(faces)&&faces.length>0&&faces.length<=40000,'Invalid triangle count');
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  for(const f of faces) {
    check(Array.isArray(f.points)&&f.points.length===3&&f.points.every(triple),'Invalid vertex');
    // After conversion to five-foot squares the rasterizer divides areas by 100.
    check(Math.hypot(...normal(f.points))>1.01e-8,'Degenerate face');
    for(const p of f.points) for(let i=0;i<3;i++){
      min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);
    }
  }
  return {min,max,size:sub(max,min).map(round)};
}
function center(faces) {
  const b=bounds(faces);
  const shift=b.min.map((n,i)=>i===2?n:(n+b.max[i])/2);
  return faces.map(f=>({...f,points:f.points.map(p=>sub(p,shift).map(round))}));
}
function pack(faces,colors) {
  const positions=[], refs=new Map(), palette={}, seen=new Set(), triangles=[];
  for(const {points,material} of faces) {
    check(/^[a-z0-9-]+$/.test(material)&&Object.hasOwn(colors,material)&&
          /^[a-f0-9]{6}$/.test(colors[material]),'Missing material');
    palette[material]=colors[material];
    const ids=points.map(p=>{
      const k=p.join(',');
      if(!refs.has(k)){ refs.set(k,positions.length); positions.push(p); }
      return refs.get(k);
    });
    const key=ids.join(',')+'|'+material;
    if(!seen.has(key)) triangles.push([...ids,material]);
    seen.add(key);
  }
  return {positions,triangles,colors:palette};
}
function unpack(model) {
  const {geometry:g,kind}=model;
  return g.triangles.map(([a,b,c,material])=>{
    check([a,b,c].every(i=>Number.isInteger(i)&&i>=0&&i<g.positions.length),'Invalid mesh index');
    check(Object.hasOwn(g.colors,material),'Unknown palette key');
    return {kind,material,points:[g.positions[a],g.positions[b],g.positions[c]]};
  });
}
function shape(spec,raw,colors) {
  const faces=center(raw), {min,max,size}=bounds(faces);
  check(size.every(d=>d>0&&d<=80),'Invalid dimensions');
  const geometry=pack(faces,colors);
  return {...spec,units:'half-foot',bounds:{min,max},size,footprint:size.slice(0,2).map(Math.ceil),
    height:Math.ceil(size[2]),pivot:[0,0,0],front:[0,1],rotations:[0,1,2,3],scale:[1,1],
    surfaces:spec.surfaces||[], geometry};
}
module.exports={check,digest,round,normal,bounds,center,pack,unpack,shape};

