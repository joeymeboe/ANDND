'use strict';
// Bind only to a fully verified, immutable pack. No global registry or disk fallback.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const hash=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>hash(JSON.stringify(v));
function check(ok){if(!ok)throw Error('Offline House data unavailable')}
function freeze(v){
 if(v&&typeof v==='object'&&!Object.isFrozen(v)){
  for(const item of Object.values(v))freeze(item);
  Object.freeze(v);
 }
 return v;
}
function arrival(side,{grouped=false,occupied=[]}={}){
 check(typeof grouped==='boolean'&&Array.isArray(occupied)&&occupied.every(q=>Array.isArray(q)&&q.length===3&&q.every(Number.isSafeInteger)));
 const free=q=>q&&!occupied.some(p=>equal(p,q));
 if(!side||!['measured','named'].includes(side.status)||!free(side.landing))return null;
 if(!grouped)return [[...side.landing]];
 const seat=side.alternatives.find(free);
 return seat?[[...side.landing],[...seat]]:null;
}
function bind(read){
 const {worldKey,worldRevision}=require('./format.cjs');
 const world=read(worldKey);
 check(world===null||(world.revision===worldRevision&&digest({pack:world.pack,environment:world.environment})===worldRevision));
 freeze(world);
 const core=freeze(read('house/core.json')),g=read('house/geometry.json');
 // The original signed pack omitted the six explicit null elevations.
 // Preserve the generation and restore the reader's unknown-height sentinel.
 for(const floor of Object.values(g.geometry.floors))if(!Object.hasOwn(floor,'elevation'))floor.elevation=null;
 freeze(g);
 const fit=freeze(read('house/fittings.json')),index=freeze(read('house/catalog.json'));
 const {pins,additions,data,subjects,perception,wisdom,map}=core;
 const {full,geometry,directions,proximity}=g;
 check(core.reader===41&&geometry.edition===data.inventory.edition&&fit.full===full&&
  index.version===2&&Object.keys(index.rooms).length===65&&digest(index.rooms)===index.head);
 function describe(record){
  const {scene,registered,review}=record,id=scene.room;
  const row={scene,registered,review},pin=digest(row);
  check(id===registered.id&&Object.hasOwn(index.rooms,id)&&pin===index.rooms[id]);
  return {id,digest:pin,record:row};
 }
 // Each installed generation owns these immutable source records. Several
 // projections can look up the same neighbor and each remembered outline.
 const recent=new Map();
 function lookup(){
  return id=>{
   if(typeof id!=='string'||!Object.hasOwn(index.rooms,id))return null;
   let previous=recent.get(id);
   if(!previous){
    const [scene,registered,review]=read('rooms/'+index.rooms[id]+'.json');
    previous=freeze(describe({scene,registered,review}));
   }
   check(previous.id===id);
   recent.delete(id);recent.set(id,previous);
   if(recent.size>8)recent.delete(recent.keys().next().value);
   return previous.record;
  };
 }
 function supplement(p,v){check(p===data.profiles||equal(p,data.profiles));return v}
 return Object.freeze({
  world:Object.freeze({load:()=>structuredClone(world)}),
  sources:Object.freeze({pins,additions,sources:()=>data,subjects:()=>subjects,
   wisdom:p=>supplement(p,wisdom),perception:p=>supplement(p,perception)}),
  geometry:Object.freeze({full,hash,check,arrival,load:pin=>{check(pin===full);return geometry},
   directions:pin=>{check(pin===full);return directions},proximity:()=>proximity}),
  fittings:Object.freeze({revision:fit.revision,load:()=>fit}),
  session:Object.freeze({map:()=>structuredClone(map)}),
  catalog:Object.freeze({hash:digest,describe,current:()=>index,lookup})
 });
}
function bindFiles(files){return bind(key=>{check(Object.hasOwn(files,key));return JSON.parse(files[key])})}
module.exports={bind,bindFiles};
