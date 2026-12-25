'use strict';
// R1. Read approved survey inputs only. Store the joined source manifest
// privately. No actor history, release action or external requests.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const load=name=>require('../campaign/'+name+'.cjs');
const space=load('combat-space'),T=load('dm-house-crossings43'),P=load('encounter-placement');
const {index}=load('continuous-space'),C=load('mapmaking/v2/release/catalog'),audit=load('mapmaking/v2/floor-audit');
const data=space.read(),{geo,x}=data,world=index(geo),{head,rooms}=C.current(),lookup=C.lookup();
A.equal(world,index(geo));A.deepEqual(world.issues,[]);
const {rows,issues}=audit.transfers(data);
A.deepEqual(issues,[]);A.equal(rows.length,Object.keys(geo.endpoints).length);
const layout={},keys=new Set(),bases=new Map(),floorSamples=[];
for(const p of Object.values(geo.places))for(const c of p.cells){
  if(!c.solid)bases.set(c.at[0],c.at);
  floorSamples.push(c.at);
}
for(const at of floorSamples)for(const base of bases.values()){
  const p=world.point(at,base);A.deepEqual(world.unproject(p,base),at);
  A.deepEqual(world.point(at,at),[.5,.5,0]);
}
for(const [place,digest] of Object.entries(rooms)){
  const rec=lookup(place),r=T.registeredFloor(rec.registered),p=geo.places[place];
  A.equal(C.describe(rec).digest,digest);A.deepEqual(audit.registration(r,data),[]);
  const f={place,spatial:{places:[place],links:[]},field:{version:1,places:[place],links:[]}};
  const expected=new Set(p.cells.filter(c=>!c.solid).map(c=>String(c.at)));
  const board=space.grid(f,{id:place,links:[]}),field=P.grid(f);
  A.deepEqual(new Set(board.cells.map(c=>String(space.world(f,c)))),expected);
  A.deepEqual(new Set(field.cells.map(c=>String(P.world(c)))),expected);
  for(const c of r.samples){
    const a=world.cell(c.at);
    A.equal(a.walkable,!c.solid);A.equal(a.place,place);
    if(!c.solid){A(!keys.has(String(c.at)));keys.add(String(c.at))}
  }
  layout[place]={digest,status:p.status,contacts:r.contacts.length,cells:expected.size,
    revision:rec.scene.revision,cache:audit.seams(place,rooms,data)};
}
const stair=rows.find(e=>e.vertical&&e.mode==='stairs'),ends=[stair.origin,stair.destination].sort();
function altered(change){
  const copy=structuredClone(geo);
  change(copy.endpoints);
  const test={...data,geo:copy},report=audit.transfers(test);
  A(report.issues.length);A.deepEqual([...new Set(report.issues.flatMap(i=>i.places))].sort(),ends);
  const invalid=Object.keys(layout).filter(id=>layout[id].cache!==audit.seams(id,rooms,test));
  A.deepEqual(invalid.sort(),ends);
}
altered(edges=>edges[stair.token].landing[1]++);
altered(edges=>delete edges[stair.reverse]);
const single=structuredClone(geo);
delete single.endpoints[stair.reverse];single.endpoints[stair.token].reverse=null;
A(index(single).edge(stair.token));A.equal(index(single).edge(stair.reverse),null);
for(const type of ['lock','hidden','spring','free'])A(rows.some(r=>r.gate===type));
for(const r of rows){
  const e=world.edge(r.token);
  if(e.status==='named')A.equal(e.costFeet,null);
  if(e.vertical)A.equal(e.costFeet,e.measuredFeet??5);
  if(e.landing){
    const arrival=load('room-geometry43').arrival(e,{grouped:true});
    A.equal(!!arrival,e.pair==='adjacent');
    if(arrival)A.notDeepEqual(...arrival);
  }
}
A.equal(C.current().head,head);
const totals={layouts:Object.keys(layout).length,layers:bases.size,walkable:keys.size,all:world.cellCount,
  transfers:rows.length,measured:rows.filter(r=>r.status==='measured').length,named:rows.filter(r=>r.status==='named').length,
  vertical:rows.filter(r=>r.vertical).length,explicitVertical:rows.filter(r=>r.vertical&&r.measuredFeet).length,
  contacts:Object.values(layout).reduce((n,r)=>n+r.contacts,0)};
const dir=path.resolve(__dirname,'../private/continuous-space/r1');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
C.atomic(path.join(dir,'world.json'),{head,survey:T.version(),revision:geo.revision,totals,layout,rows});
console.log('PASS world transforms, both combat readers, named and one-way transfers, isolated seam faults',totals);
