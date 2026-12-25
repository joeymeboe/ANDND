'use strict';
// No section infers movement, elevation or an opening from a picture.
const allowed=new Set(['stairs','rail','column','opening','niche','partition','raised-floor','water','slope','curve']);
const materials=new Set(['stone','slab','iron','wood','oak','floor','plank','velvet','slate','lead','shadow']);
const finding=(id,cause)=>({code:'unmeasured-section',owner:'chat3',severity:'hold',subject:id,cause,suggestedChange:'Provide a reviewed measured profile',evidenceRef:null});
const pt=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
function build(room,profiles,contacts=[]){
 if(!room||!Array.isArray(room.samples)||!Array.isArray(profiles)||!Array.isArray(contacts))return {version:1,value:null,findings:[finding('input','Invalid section input')]};
 const sections=[],findings=[],ids=new Set();
 for(const p of profiles){
  const id=typeof p?.id==='string'?p.id:'section';
  const fail=s=>findings.push(finding(id,s));
  if(!p||!p.id||ids.has(p.id)||!allowed.has(p.kind)){fail('Unknown or repeated section');continue}
  ids.add(p.id);
  if(p.reviewed!==true||typeof p.evidenceRef!=='string'||!p.evidenceRef){fail('Independent measurement evidence required');continue}
  if(!Array.isArray(p.points)||p.points.length<2||p.points.length>64||!p.points.every(pt)||
     !Number.isFinite(p.baseZ)||!Number.isFinite(p.topZ)||p.topZ<p.baseZ||!materials.has(p.material)){fail('Measured points, material and elevations required');continue}
  if(['rail','partition','curve','niche','opening'].includes(p.kind)&&(!Number.isFinite(p.thickness)||p.thickness<=0)){fail('Profile thickness required');continue}
  if(p.kind==='rail'&&p.topZ-p.baseZ>1.2){fail('Renderer currently supports a rail profile at most 1.2 half-foot units high');continue}
  if(['water','raised-floor','slope','stairs'].includes(p.kind)&&p.points.length!==4){fail('Four measured corners required');continue}
  if(p.kind==='stairs'&&(!Number.isInteger(p.steps)||p.steps<1||p.steps>64||p.topZ===p.baseZ)){fail('Measured tread count and rise required');continue}
  if(p.kind==='opening'){
   const c=contacts.find(x=>x.token===p.openingRef);
   if(!c||c.status!=='confirmed'||c.kind!=='cardinal'||!c.aperture||p.points.length!==2||
      !Number.isFinite(p.springZ)||p.springZ<p.baseZ||p.springZ>=p.topZ){fail('Reviewed current opening geometry and spring required');continue}
   const e=c.edge,a=c.aperture,axis=e[0][0]===e[1][0]?1:0,k=1-axis,lo=Math.min(e[0][axis],e[1][axis]),hi=Math.max(e[0][axis],e[1][axis]);
   if(!p.points.every(q=>q[k]===a.center[k]&&q[axis]>=lo&&q[axis]<=hi)||
      Math.abs(Math.abs(p.points[0][axis]-p.points[1][axis])-a.span)>1e-8||
      Math.abs((p.points[0][axis]+p.points[1][axis])/2-a.center[axis])>1e-8){fail('Opening must match registered aperture');continue}
  }
  const x={id:p.id,kind:p.kind,points:structuredClone(p.points),baseZ:p.baseZ,topZ:p.topZ,material:p.material,
    openingRef:p.openingRef??null,evidenceRef:p.evidenceRef};
  for(const k of ['thickness','steps','springZ','voids'])if(Object.hasOwn(p,k))x[k]=structuredClone(p[k]);
  sections.push(x);
 }
 return {version:1,value:{sections,samples:structuredClone(room.samples)},findings};
}
module.exports=Object.freeze({build});
