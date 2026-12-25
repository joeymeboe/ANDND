// Host-only spatial part of a quote. Rebuild the frame on every request.
// Never send a binding, a cover value or the set of unseen victims to a client.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const T=require('../../game/spell-targets.js');
const cell=({q,r,z=0})=>({q,r,z});
const key=p=>[p.q,p.r,p.z??0].join(',');
const valid=x=>{if(!x)throw Error('Unmeasured spell scene.')};
function scene(frame,cells,ray){
  const {id,revision,entities,observers}=frame;
  valid(typeof id==='string'&&id.length&&Number.isSafeInteger(revision)&&revision>=0&&
    Array.isArray(entities)&&observers&&typeof ray==='function');
  const points=new Set(cells.map(key)),eyes=new Map(),units=new Map(entities.map(u=>[u.id,u]));
  for(const [actor,o] of Object.entries(observers)){
    valid(units.has(actor)&&Array.isArray(o.ids)&&Array.isArray(o.cells));
    const known=new Set(o.ids),visible=new Set(o.cells.map(key));
    valid(known.has(actor)&&o.ids.every(k=>units.has(k)&&visible.has(key(units.get(k).position)))&&
      o.cells.every(p=>points.has(key(p))));
    eyes.set(actor,{known,visible});
  }
  return {id,revision,cells,entities,ray,
    known:(a,k)=>eyes.get(a)?.known.has(k)===true,
    knownPoint:(a,p)=>eyes.get(a)?.visible.has(key(p))===true};
}
function board(map,frame){
  valid(map?.measurement&&map.id===frame.id&&typeof map.sight==='function'&&frame.feet===5);
  const cells=map.cells.filter(c=>!c.block).map(c=>({q:c.q,r:c.r,z:map.height(c)/5}));
  valid(cells.every(c=>Number.isSafeInteger(c.z)));
  const units=Object.fromEntries(frame.entities.map(u=>[u.id,{...cell(u.position),id:u.id,
    invisible:u.invisible===true,outlined:u.outlined===true,dead:u.dead===true}]));
  // A loose object is targetable, but is not a creature-sized obstruction.
  // Terrain cover already belongs to the measured map.
  const blockers=Object.fromEntries(frame.entities.filter(u=>u.kind==='creature').map(u=>[u.id,units[u.id]]));
  return scene(frame,cells,(a,b,target)=>map.sight({units:blockers},a,target?units[target]:b));
}
function field(frame){
  valid(frame.feet===5&&Array.isArray(frame.cells)&&Array.isArray(frame.rays));
  const lines=new Map(),points=new Set(frame.cells.map(key));
  for(const {from,to,clear,visible,cover} of frame.rays){
    const id=key(from)+'>'+key(to);
    valid(!lines.has(id)&&points.has(key(from))&&points.has(key(to))&&
      typeof clear==='boolean'&&typeof visible==='boolean'&&
      (clear?[0,2,5].includes(cover):!visible&&cover===null));
    lines.set(id,{clear,visible,cover:clear?cover:Infinity});
  }
  return scene(frame,frame.cells,(from,to)=>lines.get(key(from)+'>'+key(to)));
}
function bind(scene,actor,spec,targets,point){
  valid(scene.known(actor,actor));
  const result=T.query(scene,actor,spec,targets,point);
  const units=new Map(scene.entities.map(u=>[u.id,u]));
  const positions=[actor,...result.ids].map(id=>cell(units.get(id).position));
  return structuredClone({scene:scene.id,revision:scene.revision,actor,spec,targets,point:point&&cell(point),positions,result});
}
function verify(previous,...args){
  const current=bind(...args);
  if(!equal(previous,current))throw Error('Spell selection changed.');
  return current.result;
}
function preview(scene,actor,...args){
  valid(scene.known(actor,actor));
  return T.preview(scene,actor,...args);
}
module.exports={board,field,bind,verify,preview};
