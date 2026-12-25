'use strict';
// Geometry and depth samples are supplied by the trusted renderer adapter.
// Missing evidence is held instead of silently marked as a successful view.
const {file}=require('../../../reply-limits.cjs');
function inspect(pair,targets,limits,delivery=file){
 const findings=[],packets=new Map();
 const add=(code,subject,cause,severity='hold',crop=null)=>{
  const key=code+':'+subject;
  if(findings.some(f=>f.code===code&&f.subject===subject))return;
  const f={code,owner:'chat4',severity,subject,cause,suggestedChange:'Review the measured scene or retain text actions.',evidenceRef:null};
  findings.push(f);
  if(crop)packets.set(key,{code,subject,crop});
 };
 if(!pair||!Array.isArray(pair.views)||pair.views.length!==2||!targets||!limits||![320,390].includes(pair.width))return {version:1,value:null,findings:[{code:'invalid-inspection',owner:'chat4',severity:'hold',subject:'scene',cause:'Missing pair or inspection data',suggestedChange:'Provide both authorized views and measurements',evidenceRef:null}]};
 const rect=x=>Array.isArray(x)&&x.length===4&&x.every(Number.isFinite)&&x[2]>0&&x[3]>0;
 const overlaps=(a,b)=>a[0]<b[0]+b[2]&&b[0]<a[0]+a[2]&&a[1]<b[1]+b[3]&&b[1]<a[1]+a[3];
 for(const o of targets.objects||[]){
  if(!o.id||!Number.isFinite(o.baseZ)||!Number.isFinite(o.supportZ)){add('missing-support',o.id||'object','Measured object and support elevations required');continue}
  const delta=o.baseZ-o.supportZ;
  if(delta>.05)add('floating',o.id,'Object base is above its support');
  if(delta<-.05)add('buried',o.id,'Object base is below its support');
  if(o.mountValid===false)add('bad-mount',o.id,'Mount does not match the measured support');
  if(o.intersections?.length)add('intersection',o.id,'Intersects another object or protected route');
  if(o.facingVisible===false)add('back-facing',o.id,'The required visible face points away','review',o.crop);
 }
 for(const [i,v] of pair.views.entries()){
  if(!Array.isArray(v.labels)||!Array.isArray(v.depthSamples)){add('missing-visibility','view-'+i,'Labels and depth samples are required');continue}
  for(const d of v.depthSamples){
   if(!d.subject||!Number.isFinite(d.expected)||!Number.isFinite(d.visible)){add('missing-depth','view-'+i,'Depth measurements must be finite');continue}
   if(d.visible>d.expected+(limits.depthTolerance??.05))add(d.role==='actor'?'hidden-actor':'occluded-marker',d.subject,'A nearer surface hides the target','hold',d.crop);
  }
  for(const label of v.labels){
   if(!label.id||!rect(label.rect)){add('missing-label','view-'+i,'Measured label bounds required');continue}
   const [x,y,w,h]=label.rect;
   if(x<0||y<0||x+w>pair.width||y+h>pair.height)add('label-outside',label.id,'Label extends beyond the frame');
   if(v.labels.some(other=>other!==label&&rect(other.rect)&&overlaps(label.rect,other.rect)))add('label-overlap',label.id,'Labels overlap');
   if(rect(v.actorRect)&&overlaps(label.rect,v.actorRect))add('label-actor-overlap',label.id,'Label covers the actor');
  }
 }
 if(!pair.budget||!Number.isFinite(pair.budget.frameBytes)||!Number.isFinite(pair.budget.houseBytes)||!Number.isFinite(pair.budget.sessionBytes))add('missing-budget','scene','Full serialized message sizes are required');
 else if(pair.budget.frameBytes>delivery.frame||pair.budget.houseBytes>delivery.house||pair.budget.sessionBytes>delivery.session)add('oversize','scene','Message exceeds selected delivery limits');
 if(!Number.isFinite(pair.lightLevel))add('missing-light','scene','Measured light level is required');
 else if(pair.lightLevel<(limits.minLight??0)||pair.lightLevel>(limits.maxLight??255))add('lighting-outlier','scene','Measured light is outside the approved range','review',pair.lightCrop);
 return {version:1,value:{passed:!findings.some(f=>f.severity==='hold'),packets:[...packets.values()],fallback:'text-actions'},findings};
}
// Rasterize only an already-authorized mesh. Callers provide its fitted
// projection and current visible targets, never hidden object data.
function measureViews(mesh,views,subjects){
 const {raster}=require('../../../room-preview31.cjs');
 return views.map(view=>{
  const {width,height,project,labels,actorRect}=view;
  const image=raster(mesh,{width,height,project});
  const depthSamples=subjects.map(subject=>{
   const [x,y,z]=project(subject.point),u=Math.floor(x),v=Math.floor(y);
   if(u<0||v<0||u>=width||v>=height)return {subject:subject.id,role:subject.role,expected:z,visible:Infinity};
   const visible=image.depth[v*width+u],radius=12,left=Math.max(0,u-radius),top=Math.max(0,v-radius),right=Math.min(width,u+radius),bottom=Math.min(height,v+radius);
   const pixels=Buffer.alloc((right-left)*(bottom-top)*4);
   for(let row=top;row<bottom;row++)image.pixels.copy(pixels,(row-top)*(right-left)*4,(row*width+left)*4,(row*width+right)*4);
   return {subject:subject.id,role:subject.role,expected:z,visible:Number.isFinite(visible)?visible:z,crop:{width:right-left,height:bottom-top,rgba:pixels.toString('base64')}};
  });
  return {labels,actorRect,depthSamples};
 });
}
function measureObjects(objects,protectedRects=[]){
 const overlaps=(a,b)=>a[0]<b[0]+b[2]&&b[0]<a[0]+a[2]&&a[1]<b[1]+b[3]&&b[1]<a[1]+a[3];
 return objects.map(o=>({id:o.id,baseZ:o.bounds[2],supportZ:o.supportZ,mountValid:o.mountValid,
 intersections:objects.filter(p=>p!==o&&o.rect&&p.rect&&overlaps(o.rect,p.rect)).map(p=>p.id).concat(protectedRects.filter(p=>o.rect&&overlaps(o.rect,p)).map(()=> 'protected')),
 facingVisible:o.facingVisible,crop:o.crop}));
}
module.exports={inspect,measureViews,measureObjects};
