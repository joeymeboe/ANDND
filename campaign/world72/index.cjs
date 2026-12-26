'use strict';
// Build-time bridge. Never hand source prose, arbitrary models or private
// reader data to the HTML writer. Pack save pins continue to belong to the
// original rules reducer. The environment can be regenerated independently.
const source=require('./source.cjs'),presentation=require('./presentation.cjs');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Match physical subjects only to touching, unambiguous fixtures. The
// matching noun is already part of the authored visible command. No role
// can create a command or bind through a room partition.
const subjects={
  'single-bed':['bed'],'stone-altar':['altar'],'writing-desk':['desk'],
  'cabinet-low':['cabinet'],bookcase:['shelf','bookshelf','bookcase'],
  'banded-trunk':['chest','trunk'],'trestle-bench':['bench','pew'],
  'table-normal':['table'],chair:['chair'],coffin:['coffin']
};
function fittings(area,at,label){
  const [x,y]=at,words=new Set(label.toLowerCase().split(/[^a-z]+/)),byRole=new Map();
  for(const [n,o] of area.objects.entries()){
    if(!subjects[o.kind]?.some(word=>words.has(word)))continue;
    const u=Math.max(o.x,Math.min(x,o.x+o.w-1))-x,v=Math.max(o.y,Math.min(y,o.y+o.h-1))-y;
    if(Math.abs(u)+Math.abs(v)>1||o.mask&&!o.mask.some(p=>p[0]===x+u&&p[1]===y+v))continue;
    if(area.walls.some(([i,j,a,b])=>i===x&&j===y&&u===a&&v===b))continue;
    byRole.set(o.kind,byRole.has(o.kind)?null:n);
  }
  return [...byRole.values()].filter(Number.isInteger);
}
function environment(pack,data){
  const input=source.resolve(pack,data);
  const world=require('./compiler.cjs').lift(pack,input.surveys);
  const env=presentation.project(pack,world,input);
  for(const room of pack.areas){
    const {cells,width,height,layer,rotation,map,origin}=world.areas[room.id];
    const unique=new Set(cells.map(([x,y])=>x+','+y));
    if(width!==room.grid[0].length||height!==room.grid.length||cells.length!==unique.size||
       cells.length!==room.grid.join('').replace(/[^.]/g,'').length||
       cells.some(([x,y])=>room.grid[y]?.[x]!=='.'))throw Error('World and gameplay grid disagree in '+room.id);
    const row=env.areas[room.id];
    row.cells=cells.map(([x,y])=>[x,y]);
    // Only the reducer can expose a command. These anchors verify mesh
    // ownership and never imply that a command is visible or enabled.
    row.anchors=Object.create(null);
    for(const [id,c] of Object.entries(world.commands))if(c.at[0]===room.id){
      const at=c.at.slice(1);
      const anchor=row.anchors[id]={at,kind:c.kind.slice(0,-1),surface:c.surface};
      if(c.kind==='events'||c.kind==='items'){
        const matches=fittings(row,at,pack[c.kind].find(r=>r.id===id).name);
        if(matches.length)anchor.fittings=matches;
      }
    }
    if(row.interior){
      // Aliases share the reducer's command ID. Bind only the local
      // observation's site, retaining the original street command.
      for(const {id,at} of room.interior.actions||[]){
        const command=world.commands[id];
        if(!['npcs','events'].includes(command?.kind)||!unique.has(String(at)))
          throw Error('Invalid interior action '+id);
        row.anchors[id]={at,kind:command.kind.slice(0,-1),surface:command.surface};
      }
      const seats=row.objects.flatMap(o=>o.pieces.filter(([id])=>['chair','armchair','sofa'].includes(id)));
      for(const a of Object.values(row.anchors)){
        if(a.kind==='link'&&String(a.at)===String(row.interior.stair))a.surface='stair';
        if(a.kind!=='npc')continue;
        const [x,y]=a.at.map(n=>n+.5);
        const distance=p=>Math.hypot(p[1]-x,p[2]-y);
        const seat=seats.sort((p,q)=>distance(p)-distance(q))[0];
        if(seat&&distance(seat)<1.55)a.seat=[seat[1],seat[2],seat[5],seat[0]];
      }
      function bind(i,id){
        const o=row.objects[i],a=row.anchors[id],[x,y]=a?.at||[];
        if(!a||!o||Math.max(0,o.x-x,x-o.x-o.w+1)+Math.max(0,o.y-y,y-o.y-o.h+1)!==1)
          throw Error('Unreachable furniture action '+id);
        (a.fittings??=[]).push(i);
      }
      for(const [i,o] of row.objects.entries())if(o.action){
        bind(i,o.action);
        const a=row.anchors[o.action];
        // A counter may carry a trade offer and an inspection. A used
        // inspection disappears while the social offer can still be live.
        if(o.keeper)for(const {id,at} of room.interior.actions||[]){
          if(id!==o.action&&String(at)===String(a.at))(row.anchors[id].fittings??=[]).push(i);
        }
      }
      // Only the trusted projection holds the binding. Static pieces and
      // lights must not carry the identities of future interactions.
      for(const {id,group} of room.interior.targets||[]){
        if(!Number.isSafeInteger(group)||row.objects[group]?.kind!=='catalog'||
           row.anchors[id]?.kind!=='event'||row.anchors[id].fittings?.length)
          throw Error('Invalid inspection binding');
        bind(group,id);
      }
    }
    const owners=new Map();
    for(const a of Object.values(row.anchors))for(const n of a.fittings||[]){
      const key=String(a.at);
      owners.set(n,!owners.has(n)||owners.get(n)===key?key:null);
    }
    for(const a of Object.values(row.anchors))if(a.fittings)
      a.fittings=a.fittings.filter(n=>owners.get(n)!==null);
    for(const {id,group} of room.interior?.targets||[])
      if(row.anchors[id].fittings[0]!==group)throw Error('Conflicting inspection approaches');
    row.layer=layer;
    row.rotation=rotation;
    if(map){row.map=map;row.origin=origin}
    row.pin=hash([world.digest,room.id,row]).slice(0,24);
  }
  return env;
}
function house(){
  const original=require('../mapmaking/v2/unified/index.cjs').house();
  if(!original.ok)throw Error('Unverified house');
  const world=require('./compiler.cjs').fromGeo(original.geo);
  return {world,source:original.report};
}
module.exports={environment,house};
