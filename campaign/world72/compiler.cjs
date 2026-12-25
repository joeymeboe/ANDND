'use strict';
// World coordinates use [layer,row,column]. Player controls stay in their
// native [area,x,y] plane. Maps keep independent namespaces for equal floors.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const U=require('../mapmaking/v2/unified/index.cjs');
const {survey}=require('../forge63/compile/survey.cjs');
function check(ok,why){if(!ok)throw Error('World geometry · '+why)}
const digest=record=>createHash('sha256').update(JSON.stringify(record)).digest('hex');
function fromGeo(geo){
  const addresses=new Set(), floor=new Set();
  for(const p of Object.values(geo.places)){
    for(const c of p.cells){
      check(c.at?.length===3&&c.at.every(Number.isInteger),'invalid coordinate');
      addresses.add(c.at.join());
      if(!c.solid)floor.add(c.at.join());
    }
  }
  for(const e of geo.edges)check(floor.has(e.at.join())&&floor.has(e.landing.join())&&e.costFeet>0,'unresolved edge');
  return {version:1,digest:digest(geo),geo,cells:addresses.size,walkable:floor.size};
}
function lift(pack,surveys=[]){
  const areas=Object.create(null),commands=Object.create(null),maps=Object.create(null);
  const local=new Map(),measured=new Set();
  for(const [i,room] of pack.areas.entries()){
    const {id,grid}=room;
    check(!areas[id]&&grid.length&&grid.every(s=>s.length===grid[0].length),'duplicate or malformed area '+id);
    const cells=[];
    for(const [y,row] of grid.entries())for(let x=0;x<row.length;x++)if(row[x]==='.')cells.push([x,y,i,y,x]);
    areas[id]={width:grid[0].length,height:grid.length,cells,layer:i,rotation:0};
    local.set(id,room);
  }
  const point=(id,xy)=>{
    const [x,y]=xy||[];
    check(xy?.length===2&&Number.isInteger(x)&&Number.isInteger(y)&&local.get(id)?.grid[y]?.[x]==='.','unwalkable anchor '+id);
    return [id,x,y];
  };
  for(const a of pack.areas)point(a.id,a.spawn);
  const surfaces={links:'door',items:'loot',npcs:'npc',events:'search',encounters:'encounter',objectives:'objective'};
  for(const [kind,surface] of Object.entries(surfaces))for(const r of (kind==='objectives'?[pack.objective].filter(Boolean):pack[kind]||[])){
    const at=point(r.area||r.from,r.at);
    check(!commands[r.id],'duplicate interaction '+r.id);
    const c=commands[r.id]={kind,at,approach:at,surface};
    if(kind==='links')c.landing=point(r.to,r.arrival);
  }
  for(const {id,source,bindings={}} of surveys){
    check(!maps[id],'duplicate map '+id);
    const m=survey(id,JSON.stringify(source));
    const compiled=U.compile(source),geo=fromGeo(compiled.geo).geo;
    maps[id]=geo;
    for(const r of m.rooms){
      const a=local.get(r.id);
      check(a&&equal(r.grid,a.grid)&&equal(r.spawn,a.spawn)&&!areas[r.id].map,'changed measured area '+r.id);
      Object.assign(areas[r.id],{map:id,cells:[]});
    }
    for(const p of Object.values(geo.places)){
      const f=source.floors.find(f=>f.id===p.floor),w=f.rows[0].length,h=f.rows.length;
      const [east,south,height]=geo.floors[p.floor].anchor;
      for(const {at:[layer,i,j],solid} of p.cells){
        if(solid)continue;
        const rotation=f.rotation||0;
        const [x,y]=[[w-1-j,i],[i,j],[j,h-1-i],[w-1-i,h-1-j]][rotation/90];
        const [key]=m.locate([f.id,y,x]);
        const a=areas[key];a.layer=layer;a.rotation=rotation;
        // Native coordinates rotate clockwise into the source's common
        // frame. Use the island's canonical origin even across gated cuts.
        const [u,v]=[[x,y],[-y,x],[-x,-y],[y,-x]][rotation/90];
        const anchor=[east-j-u,south+i-v,height*2.5];
        check(!a.origin||equal(a.origin,anchor),'inconsistent registration '+key);
        a.origin=anchor;
        a.cells.push([x,y,layer,i,j]);
      }
    }
    for(const l of m.links){
      const c=commands[l.id];
      check(c&&equal(l.from,c.at)&&equal(l.to,c.landing),'displaced crossing '+l.id);
      if(m.gates[l.id])c.gate=m.gates[l.id];
      if((source.stairs||[]).some(stair=>equal(m.locate(stair.at),l.from)))c.surface='stair';
      measured.add(l.id);
    }
    const bound=new Set();
    for(const a of m.actions){
      const key=bindings[a.id],c=commands[key];
      check(c&&!bound.has(key)&&equal(c.at,a.at),'missing or displaced action '+a.id);
      bound.add(key);c.prop=a.id;
      if(c.kind==='events'&&a.verb==='hazard')c.surface='hazard';
    }
  }
  for(const l of pack.links||[]){
    const map=areas[l.from].map;
    check(!map||map!==areas[l.to].map||measured.has(l.id),'unmeasured crossing '+l.id);
  }
  const world={version:1,areas,commands,geo:maps,surveys:surveys.map(m=>m.id)};
  return {...world,digest:digest(world)};
}
module.exports={lift,fromGeo};
