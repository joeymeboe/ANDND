'use strict';
// Offline producer. Only the current approved reader, scene head and typed
// projections can supply data. Never traverse folders or accept input paths.
const S=require('../../dm-house-sources43.cjs'),G=require('../../room-geometry43.cjs');
const C=require('../../mapmaking/v2/release/catalog.cjs');
const {isDeepStrictEqual:eq}=require('node:util');
const {check,identity,roomKey,encode}=require('./format.cjs');
const keys=Object.keys,entries=Object.entries;
const pick=(o,names)=>Object.fromEntries(names.split(' ').filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const project=(o,names)=>Object.fromEntries(entries(o).map(([k,v])=>[k,pick(v,names)]));
function tables(){
 const {profiles:p,conditions:t,rules:r,inventory:i}=S.sources(),subjects=S.subjects();
 const data={
  profiles:pick(p,'edition revision profiles'),
  conditions:{...pick(t,'edition revision'),milestones:t.milestones.map(m=>pick(m,'at when prior proof level'))},
  inventory:{...pick(i,'edition revision scene entry'),
   pages:Object.fromEntries(keys(subjects.chapter).map(k=>[k,i.pages[k]])),
   places:project(i.places,'place floor frame traversable'),
   endpoints:project(i.endpoints,'origin destination route reverse'),
   routes:project(i.routes,'mode')},
  rules:{...pick(r,'edition revision actors locations actions gates items fights'),
   rooms:project(r.rooms,'level line name rules smoke sound'),
   reviewed:Object.fromEntries(r.actors.map(id=>[id,{conditions:pick(r.reviewed[id].conditions,'name influence')}])),
   special:{lift:{at:r.special.lift.at}}}
 };
 const g=G.load(G.full),proximity=G.proximity();
 // The current wire format elides null elevation. Never lose a measured height.
 check(Object.values(g.floors).every(floor=>floor.elevation===null));
 const geometry={...pick(g,'edition revision scene'),
  floors:project(g.floors,'layer frame fit'),
  places:project(g.places,'source frame floor layer cells barriers permissions status ceilingFeet'),
  endpoints:project(g.endpoints,'origin destination route reverse mode source status at landing alternatives permissions distance reference occupied pair discovery descentFeet stairLengthFeet')};
 for(const [k,v] of entries(geometry.places))v.hold=!!g.places[k].hold;
 const near={...pick(proximity,'edition inputs full'),records:project(proximity.records,'source places marks trigger')};
 for(const [k,v] of entries(near.records))v.hold=!!proximity.records[k].hold;
 const map=require('../../house-board-data.cjs').map();
 const core={reader:41,pins:S.pins,additions:S.additions,data,subjects,
  wisdom:project(S.wisdom(p),'save'),perception:project(S.perception(p),'strSave size vision visionFeet proneImmune blindImmune canStand'),map};
 return {core,atlas:{full:G.full,geometry,directions:G.directions(G.full),proximity:near},
  fittings:require('../../room-fittings43.cjs').load()};
}
function compile({rebuild}={}){
 const dm=require('../../dm-house43.cjs').open(),index=C.current();
 check(dm.revision===identity.revision&&dm.rules===identity.rules&&index.head===identity.catalog);
 const {core,atlas,fittings}=tables(),{inventory:i,rules:r}=core.data,g=atlas.geometry;
 const catalog={version:2,head:index.head,previous:null,rooms:index.rooms};
 const files=[['house/core.json',core],['house/geometry.json',atlas],
  ['house/fittings.json',fittings],['house/catalog.json',catalog]];
 const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
 const places=keys(i.places),rooms=keys(index.rooms),links=entries(i.endpoints);
 check(places.length===67&&rooms.length===65&&links.length===144&&keys(g.endpoints).length===links.length);
 check(g.places[i.entry].status==='named'&&!has(index.rooms,i.entry));
 for(const id of places){
  const p=g.places[id],live=i.places[id].traversable;
  check(p&&r.rooms[id]&&live===(has(index.rooms,id)||id===i.entry));
  check(p.status===(live?id===i.entry?'named':'measured':'excluded'));
  check(p.source===i.places[id].place&&p.floor===i.places[id].floor&&p.frame===i.places[id].frame);
  for(const key of r.rooms[id].rules)check(has(r.actions,key)&&r.actions[key].at===id);
 }
 for(const [k,a] of entries(r.actions)){
  check(r.rooms[a.at].rules.includes(k));
  if(a.op==='take')check(has(r.items,a.grant));
 }
 for(const [token,v] of links){
  const e=g.endpoints[token],back=i.endpoints[v.reverse],gate=r.gates[v.route];
  check(back&&back.reverse===token&&back.origin===v.destination&&back.destination===v.origin&&back.route===v.route);
  check(e&&entries(v).every(([k,x])=>e[k]===x)&&i.places[e.origin].traversable&&i.places[e.destination].traversable);
  check(gate&&gate.source===e.source&&i.routes[v.route].mode===e.mode&&!e.permissions.length&&['measured','named'].includes(e.status));
 }
 const lookup=C.lookup(),inventory=[];
 for(const id of rooms.sort()){
  // An optional offline rebuild is subject to the very same immutable
  // approval, geometry, bindings and whole-package checks as published data.
  const source=lookup(id);
  const row=rebuild?rebuild(id,source):source;
  check(row&&C.describe(row).digest===index.rooms[id]);
  const {scene,registered:b,review}=row;
  check(g.places[id].status==='measured'&&b.reference===g.places[id].source);
  for(const s of b.samples)check(g.places[id].cells.some(c=>eq(c.at,s.at)));
  for(const edge of b.contacts){
   const e=i.endpoints[edge.token];
   check(e&&edge.origin===id&&['origin','destination','reverse','route'].every(k=>edge[k]===e[k]));
  }
  for(const a of b.actions)check(r.rooms[id].rules.includes(a.key));
  const ids=new Set(scene.placements.map(v=>v.id));
  check(ids.size===scene.placements.length);
  for(const v of scene.placements)check(has(scene.pieces,v.id)&&Array.isArray(scene.pieces[v.id].faces)&&(!v.parent||ids.has(v.parent)));
  for(const light of scene.lights)check(ids.has(light.owner));
  // Keep the exact reviewed object order needed by fingerprint(). Emit
  // tuples instead of catalog files. No approval manifests or prior heads.
  files.push([roomKey(index.rooms[id]),[scene,b,review]]);
  inventory.push({digest:index.rooms[id],placements:ids.size,lights:scene.lights.length,
   controls:b.actions.length,bindings:review?.bindings.length??0,contacts:b.contacts.length,
   directions:links.filter(([,v])=>v.origin===id).length,actions:r.rooms[id].rules.length,
   incidents:Object.values(r.fights).filter(v=>v.at.includes(id)).length});
 }
 check(C.current().head===index.head);
 files.push([require('./format.cjs').worldKey,require('../../shared-world/data.cjs').load()]);
 return {...encode(files),inventory:{reader:41,rooms:inventory,thresholds:1,excluded:1,
  endpoints:links.length,measured:links.filter(([k])=>g.endpoints[k].status==='measured').length,
  routes:keys(i.routes).length,actions:keys(r.actions).length}};
}
module.exports={compile};
