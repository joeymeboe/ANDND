'use strict';
const styleModule=require('./style/index.cjs');
const architecture=require('./architecture/index.cjs');
const cameras=require('./cameras/index.cjs');
const inspection=require('./inspect/index.cjs');
const shell=require('../../room-build/render/shell/index.cjs');
const style=(environment,overrides)=>styleModule.style(environment,overrides);
function renderPair(visibleScene,styleResult,width,targets,delivery){
 if(!styleResult||styleResult.version!==1||!styleResult.value||styleResult.findings?.some(f=>f.severity==='hold'))return {version:1,value:null,findings:[{code:'unresolved-style',owner:'chat4',severity:'hold',subject:'style',cause:'No approved style result',suggestedChange:'Resolve style findings',evidenceRef:null}]};
 const scene=structuredClone(visibleScene),value=styleResult.value;
 if(value.finish==='stone'||value.finish==='earth')scene.finish=value.finish;else delete scene.finish;
 scene.lights=value.emitters.map(({at,tone,radius})=>({at,tone,radius}));
 if(targets?.sections){
  const built=architecture.build(targets.sections);
  if(built.findings.some(f=>f.severity==='hold'))return {version:1,value:null,findings:built.findings};
  const faces=built.value.faces.map(({points,material})=>({points,material}));
  if(faces.length)scene.pieces=[...scene.pieces,{faces}];
 }
 const result=cameras.select(scene,targets,width,delivery);
 if(result.value?.cameras)delete result.value.cameras;
 // A digest fixes the chosen pair while its actor positions change.
 if(result.value){result.value.scene=scene;result.value.width=width;}
 return result;
}
function retain(pair){
 if(!pair||pair.version!==1||!pair.value?.scene||!['south','north','east','west'].includes(pair.value.bearing))throw Error('Invalid camera pair');
 const scene=structuredClone(pair.value.scene),bearing=pair.value.bearing;
 delete scene.bearing;if(bearing!=='south')scene.bearing=bearing;
 const fixed=shell.render(scene,pair.value.width);
 return Object.freeze({project(anchors){return {version:1,value:fixed.views(anchors).map(v=>v.points),findings:[]}}});
}
function inspect(pair,targets,limits,delivery){return inspection.inspect(pair,targets,limits,delivery)}
function measureObjects(objects,protectedRects=[]){
 const overlaps=(a,b)=>a[0]<b[0]+b[2]&&b[0]<a[0]+a[2]&&a[1]<b[1]+b[3]&&b[1]<a[1]+a[3];
 return objects.map(o=>({id:o.id,baseZ:o.bounds[2],supportZ:o.supportZ,mountValid:o.mountValid,
  intersections:objects.filter(p=>p!==o&&o.rect&&p.rect&&o.bounds[2]<p.bounds[5]&&p.bounds[2]<o.bounds[5]&&overlaps(o.rect,p.rect)).map(p=>p.id)
   .concat(protectedRects.filter(p=>o.rect&&overlaps(o.rect,p)).map(()=> 'protected')),
  facingVisible:o.facingVisible,crop:o.crop}));
}
function sections(items){return architecture.build(items)}
module.exports={style,renderPair,retain,inspect,sections,measureObjects,measureViews:inspection.measureViews};
