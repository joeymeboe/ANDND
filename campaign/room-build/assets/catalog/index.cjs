'use strict';
const {compile,hash,lock,token,sorted}=require('./compile.cjs');
const models=require('../models/index.cjs');
const {check}=require('../conversions/mesh.cjs');
const {onTop}=require('../fixtures.cjs');
const normals=[[0,1],[-1,0],[0,-1],[1,0]];
function fail(code) {
  // Never echo untrusted room keys or display payloads.
  const err=new RangeError('Model catalog '+code);
  err.name='ModelCatalogError';
  err.code=code;
  throw err;
}
function fromModels(records,expected) {
  const {catalog,meshes}=compile(records);
  if(expected && (expected.revision!==catalog.revision||hash(expected)!==hash(catalog)))fail('stale-pin');
  const rows=new Map(catalog.models.map(m=>[m.id,m]));
  function get(id) {
    if(!rows.has(id))fail('missing-model');
    return rows.get(id);
  }
  function byKind(kind,support) {
    return catalog.models.filter(m=>m.kind===kind&&(support===undefined||m.support===support));
  }
  // Filter visual requirements before the solver tests the transformed
  // region, walls, other geometry, protected paths and actual attachment.
  function candidates({kind,support,top=false,above=false,maxSize,anchor}) {
    const base=typeof support==='object'&&support?.surface==='top'?'top':support;
    check(['top','floor','wall','ceiling'].includes(base)&&token(kind),'Bad role');
    if(maxSize)check(Array.isArray(maxSize)&&maxSize.length===3&&Array.from(maxSize).every(n=>Number.isFinite(n)&&n>0),
      'Bad local size limit');
    return byKind(kind,base).filter(m=>
      (!top||m.surfaces.length)&&(!above||!m.builtInArt)&&
      (anchor===undefined||Object.hasOwn(m.anchors,anchor))&&
      (!maxSize||[...m.footprint,m.height].every((v,i)=>v<=maxSize[i])));
  }
  function pose(id,center,turn=0) {
    const m=get(id);
    if(!Array.isArray(center)||center.length!==3||!Array.from(center).every((v,i)=>Number.isFinite(v)&&Number.isSafeInteger(i===2?v:2*v))||
      !m.rotations.includes(turn)||center[2]<0||center[2]+m.height>18)fail('invalid-pose');
    const [x,y,z]=center,[nx,ny]=normals[turn];
    const rotate=([u,v,h])=>[x+ny*u+nx*v,y-nx*u+ny*v,z+h];
    const swap=([w,d])=>turn%2?[d,w]:[w,d];
    const [w,d]=swap(m.footprint);
    return lock({id,center:[...center],turn,front:catalog.front[turn],normal:normals[turn],
      region:[x-w/2,y-d/2,w,d],height:m.height,support:m.support,
      surfaces:m.surfaces.map(s=>({id:s.id,center:rotate(s.center),size:swap(s.size)})),
      anchors:Object.fromEntries(Object.entries(m.anchors).map(([k,v])=>[k,rotate(v)]))});
  }
  function piece(id,center,turn,colors,detail='near'){
    pose(id,center,turn);
    return models.piece(meshes.get(id),center,turn??0,colors,detail);
  }
  // Frozen scenes depend on chosen IDs only. During search, also record
  // each queried kind/support, even an empty set, to catch future repairs.
  function dependencies(ids,queries=[]) {
    check(Array.isArray(ids)&&Array.from(ids).every(token)&&Array.isArray(queries),'Bad dependency list');
    const keys=sorted(ids);
    const selections=keys.map(id=>[id,rows.get(id)?.revision??null]);
    const roles=sorted(queries.map(({kind,support})=>{
      check(token(kind)&&['floor','wall','ceiling','top'].includes(support),'Bad dependency role');
      return kind+':'+support;
    }));
    const families=roles.map(role=>[role,(catalog.variants[role]||[]).map(id=>[id,get(id).revision])]);
    const missing=keys.filter(id=>!rows.has(id));
    const missingRoles=families.filter(([,all])=>!all.length).map(([role])=>role);
    const scope={version:catalog.version,units:catalog.units,unitsPerSquare:catalog.unitsPerSquare,
      front:catalog.front,selections,families};
    return lock({selections,families,missing,missingRoles,revision:hash(scope)});
  }
  return Object.freeze({catalog,get,byKind,candidates,pose,onTop,piece,dependencies});
}
let library;
function open() {
  return library??=fromModels(models.build(),require('./catalog.json'));
}
module.exports=Object.freeze({open,fromModels});

