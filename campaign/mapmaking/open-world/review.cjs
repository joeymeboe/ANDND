'use strict';
const {digest}=require('./compile.cjs');
const {audit}=require('./audit.cjs');
const {address}=require('./index.cjs');
const {steps}=require('../../unified-route.cjs');
// Synthetic two-position probes keep intended access separate from the
// candidate links. The ordinary game step reader evaluates each direction.
function fixture(kind){
 const a=address([98,45]),b=kind==='stack'?[101,45,22]:address([99,45]);
 const direct=!['gate','stack','scenery','one-way'].includes(kind);
 return {a,b,links:direct?[[a,b],[b,a]]:kind==='one-way'?[[a,b]]:[],
  solid:false,contacts:[0,0],seat:true,stage:[-.65,-.65]};
}
const inject={
 dry:f=>f.links=[],entrance:f=>f.solid=true,footing:f=>f.contacts[1]=-.1,
 bearing:f=>f.seat=false,stage:f=>f.stage[1]+=.0001,rug:f=>f.solid=true,
 gate:f=>f.links.push([f.a,f.b]),stack:f=>f.links.push([f.a,f.b])
};
function probe(kind,f,{open=false,budget=Infinity}={}){
 const {a,b,links}=f;
 const errors=[];
 if(!f.seat||f.contacts.some(v=>v!==0)||f.stage[0]!==f.stage[1]||f.solid)errors.push('geometry');
 for(const [from,to,reverse] of [[a,b,false],[b,a,true]]){
  const expected=kind==='gate'?open:kind==='one-way'?!reverse:!['stack','scenery'].includes(kind);
  const ordinary=links.some(([p,q])=>String(p)===String(from)&&String(q)===String(to));
  const graph=ordinary||kind==='gate'&&open;
  if(graph!==expected)errors.push('reach');
  const transfers=[];
  if(kind==='gate'||kind==='stack'&&ordinary)transfers.push({at:from,landing:to,traversable:true,costFeet:5,geometry:{},locked:kind==='gate'});
  const space={cell:p=>({walkable:!(f.solid&&String(p)===String(b)),place:'pair',
   neighbors:String(p)===String(from)&&ordinary&&kind!=='stack'?[to]:[]}),edges:()=>transfers};
  const actual=steps(space,{from,budget,allow:e=>!e.locked||open}).some(v=>String(v.at)===String(to));
  if(actual!==expected)errors.push('step');
 }
 return [...new Set(errors)];
}
// Only the named optional obstruction in this trial may change. The prior
// approved cover, registration, gate and supports are immutable. Never accept
// a new pose merely because it restores traversal.
function refit(original,placed,from,poses,authorized){
 const seen=new Set(),attempts=[];
 const previous=digest(original);
 if(!placed.tiles[from]?.tree||!original.tiles[from]?.walk||!authorized.some(p=>String(p)===String(from)))
  return {world:null,attempts,hold:{revision:original.revision,reason:'not movable'}};
 for(const p of poses){
  const key=String(p);
  if(seen.has(key)||!authorized.some(q=>String(q)===key))continue;
  seen.add(key);
  const copy=structuredClone(placed);
  Object.assign(copy.tiles[from],{tree:false,sight:true,walk:true});
  const tile=copy.tiles[p];
  if(!tile||!original.tiles[p]?.tree){attempts.push([key,'protected']);continue}
  Object.assign(tile,{tree:true,sight:false,walk:false});
  copy.cells=Object.values(copy.tiles).filter(t=>t.walk).map(t=>[t.x,t.y]);
  const errors=audit(copy);
  if(errors.length||digest(copy)!==previous){attempts.push([key,errors[0]?.code??'cover']);continue}
  attempts.push([key,'accepted']);
  return {world:copy,attempts};
 }
 return {world:null,attempts,hold:{revision:original.revision,reason:'no approved pose',poses:[...seen]}};
}
// Full audit is the only acceptance path. Memoize exact repeats, including
// holds, never a subset of dependency keys.
function reviews(){
 const cache=new Map();
 return candidate=>{
  const key=digest(candidate);
  if(!cache.has(key))cache.set(key,audit(candidate));
  return structuredClone(cache.get(key));
 };
}
module.exports={fixture,inject,probe,refit,reviews};
