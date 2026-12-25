'use strict';
// Desktop only. A catalog row describes a reusable prop, never a room,
// visibility, movement permission, or a live interaction.
const {check,digest,unpack,bounds}=require('../conversions/mesh.cjs');
const {front,unitsPerSquare}=require('../../placement/coordinates.cjs');
const {definitions}=require('../../authoring/groups/groups.cjs');
const {packs}=require('../sources/source-index.json');
const {typesFromCatalog}=require('../../authoring/schema/indicators.cjs');
const token=s=>typeof s==='string'&&s.length<=96&&s!=='constructor'&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(s);
const sorted=xs=>[...new Set(xs)].sort();
const tuple=(p,n,fn)=>Array.isArray(p)&&p.length===n&&Array.from(p).every(fn);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function normalize(v) {
  if(Array.isArray(v))return Array.from(v,normalize);
  if(v && typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalize(v[k])]));
  check(v===null||typeof v==='string'||typeof v==='boolean'||Number.isFinite(v),'Invalid metadata');
  return v;
}
const hash=v=>digest(JSON.stringify(normalize(v)));
function lock(obj) {
  if(obj && typeof obj==='object'&&!Object.isFrozen(obj)) {
    for(const item of Object.values(obj))lock(item);
    Object.freeze(obj);
  }
  return obj;
}
function verifyOrigin(source) {
  if(source?.type==='original') {
    check(token(source.design),'Missing local design');
    return;
  }
  check(source?.type==='kaykit'&&source.sources?.length>0,'Unknown model origin');
  for(const ref of source.sources) {
    const pack=packs.find(p=>p.id===ref.pack);
    check(pack&&pack.revision===ref.revision&&pack.license===ref.license&&ref.license==='CC0-1.0','Pack mismatch');
    const keys=[ref.stem+'.obj',ref.stem+'.mtl',pack.texture,pack.notice];
    check(ref.files.length===keys.length&&keys.every(name=>{
      const input=pack.files.find(p=>p.file===name);
      return input&&ref.files.some(([k,h])=>name===k&&h===input.sha256);
    }),'Source digest mismatch');
  }
}
const look=['cabinet','chest','shelf'];
function describe(m){
  const {id,kind,support,source,bounds:b,size,footprint,height,pivot,front:axis,scale,rotations,surfaces}=m;
  check(token(id)&&token(kind)&&['floor','top','wall','ceiling'].includes(support),'Invalid model ID or role');
  verifyOrigin(source);
  check(m.units==='half-foot'&&same(pivot,[0,0,0])&&same(axis,[0,1])&&same(scale,[1,1])&&
    rotations.length>0&&rotations.every(t=>Number.isInteger(t)&&t>=0&&t<4)&&
    new Set(rotations).size===rotations.length,'Unsupported transform');
  check(tuple(size,3,n=>Number.isFinite(n)&&n>0)&&same(footprint,size.slice(0,2).map(Math.ceil))&&
    height===Math.ceil(size[2])&&height<=18&&b.min[2]===0,'Unsupported extent');
  const detail={};
  for(const k of ['geometry','far']) {
    const g=m[k], actual=bounds(unpack({...m,geometry:g}));
    check(['min','max'].every(key=>actual[key].every((v,i)=>Math.abs(v-b[key][i])<1e-5))&&
      actual.size.every((v,i)=>Math.abs(v-size[i])<1e-5),'Mesh extent changed');
    detail[k==='geometry'?'near':'far']={triangles:g.triangles.length,sha256:hash(g)};
  }
  const anchors={base:pivot,...m.anchors};
  const inside=p=>tuple(p,3,Number.isFinite)&&p.every((n,i)=>n>=b.min[i]-1e-5&&n<=b.max[i]+1e-5);
  if(support==='ceiling')anchors.hanger=[0,0,size[2]];
  if(support==='wall')anchors.back=[0,b.min[1],size[2]/2];
  check(surfaces.length<=1,'Duplicate support');
  for(const s of surfaces){
    check(s.id==='top'&&inside(s.center)&&s.center[2]===height&&tuple(s.size,2,n=>Number.isSafeInteger(n)&&n>0)&&
      s.size.every((n,i)=>2*Math.abs(s.center[i])+n<=size[i]+1e-5),'Invalid top patch');
    anchors.top=s.center;
  }
  check(Object.values(anchors).every(inside),'Anchor out of bounds');
  if(kind==='hearth'||kind==='taper')check(kind==='taper'?anchors.wick:anchors.firebox,'Missing light anchor');
  const row={id,kind,support,source,units:m.units,bounds:b,size,footprint,height,pivot,front:axis,scale,rotations,
    surfaces,anchors,detail,collisionHint:m.collisionHint||(support==='floor'?'solid':'attachment'),
    interactionFaces:look.includes(kind)?['front']:[],builtInArt:id==='hearth-antlers'};
  if(m.measurements)row.measurements=m.measurements;
  return {...row,revision:hash(row)};
}
function compile(records) {
  const meshes=new Map();
  for(const item of records){
    check(!meshes.has(item.id),'Duplicate model ID');
    meshes.set(item.id,lock(structuredClone(item)));
  }
  const models=sorted(meshes.keys()).map(k=>describe(meshes.get(k)));
  const groups=new Map();
  for(const m of models){
    const k=m.kind+':'+m.support;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(m.id);
  }
  const variants=Object.fromEntries(sorted(groups.keys()).map(k=>[k,groups.get(k)]));
  const data={version:1,units:'half-foot',unitsPerSquare,front,authority:'visual-only',models,variants};
  typesFromCatalog(data);
  const required=sorted([...Object.values(definitions.templates).map(t=>t.parent+':floor'),
    ...Object.values(definitions.parts).map(t=>t.kind+':'+t.support)]);
  data.groupContract={revision:hash(definitions),required,missing:required.filter(k=>!groups.has(k))};
  return {catalog:lock(normalize({...data,revision:hash(data)})),meshes};
}
module.exports=Object.freeze({compile,hash,lock,token,sorted});

