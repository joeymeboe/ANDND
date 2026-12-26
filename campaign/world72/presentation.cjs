'use strict';
// Convert sparse source-space masks to render instructions once per package.
// Native survey X/Y are the gameplay reader's local cell indices. The
// compiler verifies the world transform before these instructions are used.
const {survey}=require('../forge63/compile/survey.cjs');
const {palette}=require('../room-build/assets/models/index.cjs');
const roles=new Map([
 ['bed','single-bed'],['altar','stone-altar'],['desk and chair','writing-desk'],
 ['desk','writing-desk'],['broken pew','trestle-bench'],['bench','trestle-bench'],
 ['cabinet','cabinet-low'],['shelf','bookcase'],['table','table-normal'],['chest','banded-trunk'],
 ['chair','chair'],['coffin','coffin']
]);
const scenery=new Map([
 ['large tent','tent'],['tent','tent'],['campfire','fire'],['wagon','wagon'],['gravestones','grave'],
 ['debris','wood'],['splintered wood','wood'],['post','post'],
 ...['house','church','death house','mansion','mercantile','tavern'].map(k=>[k,'building'])
]);
const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
function groups(rows){
  const out=[],byRole=new Map();
  for(const r of rows){
    const label=r.label.trim().toLowerCase(),kind=roles.get(label)||scenery.get(label);
    if(!kind)throw Error('Unresolved environment role · '+label);
    const key=label+'|'+r.blocks;
    if(!byRole.has(key))byRole.set(key,new Map());
    byRole.get(key).set([r.x,r.y].join(),{...r,kind});
  }
  for(const cells of byRole.values())for(const start of cells.values()){
    const group=[start];
    cells.delete([start.x,start.y].join());
    if(!['post','grave','wood','trestle-bench'].includes(start.kind)){
      for(const c of group)for(const [u,v] of dirs){
        const key=[c.x+u,c.y+v].join();
        if(cells.has(key)){group.push(cells.get(key));cells.delete(key)}
      }
    }
    const min=axis=>Math.min(...group.map(p=>p[axis])),max=axis=>Math.max(...group.map(p=>p[axis]));
    const x=min('x'),y=min('y'),w=max('x')+1-x,h=max('y')+1-y;
    const item={x,y,w,h,kind:start.kind,solid:start.blocks};
    if(item.kind==='building')item.role=start.label.trim().toLowerCase();
    if(start.corner)item.corner=start.corner;
    // Preserve irregular foundations. A bounding box could cover a road.
    if(w*h!==group.length)item.mask=group.map(p=>[p.x,p.y]);
    out.push(item);
  }
  return out;
}
// A surveyed frontage points to the closest street-side interaction or
// street square. A facade never creates a passage. Only a measured link
// directly in front of it can supply an entrance handle.
function frontage(o,links,sites,cells){
  const footprint=o.mask||Array.from({length:o.w*o.h},(_,i)=>[o.x+i%o.w,o.y+Math.floor(i/o.w)]);
  const inside=new Set(footprint.map(String));
  const choices=[];
  for(const [i,j] of footprint)for(const [u,v] of dirs){
    if(inside.has(String([i+u,j+v])))continue;
    for(let step=1;step<=4;step++){
      const at=[i+step*u,j+step*v],k=String(at);
      if(inside.has(k))break;
      if(!cells.has(k))continue;
      const rank=links.has(k)?0:sites.has(k)?1:2;
      const mid=u?Math.abs(j+.5-o.y-o.h/2):Math.abs(i+.5-o.x-o.w/2);
      choices.push({score:rank*100+step*10+mid,front:[i+.5+u/2,j+.5+v/2,u,v],at,rank});
    }
  }
  const best=choices.sort((a,b)=>a.score-b.score)[0];
  if(best){
    o.front=best.front;
    if(!best.rank)o.entrance=best.at;
  }
}
// Optional, hash-verified floor scenery uses native [x,y] addresses.
// Water follows a measured shore. A deck can dress a pre-existing route
// across it, never change a barrier into a route.
function landscape(f,objects){
  const land=f.land===undefined?{}:f.land;
  const check=(ok,reason)=>{if(!ok)throw Error('Invalid landscape · '+f.id+' · '+reason)};
  check(land&&typeof land==='object'&&!Array.isArray(land)&&Object.keys(land).every(k=>['water','bridges','relief'].includes(k)),'descriptor');
  const {water=[],bridges=[],relief=.88}=land;
  check(Number.isFinite(relief)&&relief>=0&&relief<=1,'relief must be normalized');
  const set=(rows,name)=>{
    check(Array.isArray(rows),name);
    const seen=new Set();
    for(const cell of rows){
      check(Array.isArray(cell)&&cell.length===2&&cell.every(n=>Number.isInteger(n)&&n>=0)&&f.rows[cell[1]]?.[cell[0]],name+' outside survey');
      check(!seen.has(String(cell)),name+' duplicate');
      seen.add(String(cell));
    }
    return seen;
  };
  const wet=set(water,'water'),deck=set(bridges,'bridges');
  for(const [x,y] of water){
    check((f.rows[y][x]==='.')===deck.has(String([x,y])),'road water requires a matching deck');
    check(!objects.some(o=>o.mask?o.mask.some(([i,j])=>i===x&&j===y):x>=o.x&&x<o.x+o.w&&y>=o.y&&y<o.y+o.h),'submerged fitting');
  }
  for(const [x,y] of bridges){
    check(wet.has(String([x,y]))&&f.rows[y][x]==='.','deck outside a wet route');
    const spans=[[1,0],[0,1]].filter(([u,v])=>[-1,1].every(d=>{
      let a=x,b=y;
      do{a+=d*u;b+=d*v}while(deck.has(String([a,b])));
      return f.rows[b]?.[a]==='.';
    }));
    check(spans.length===1,'deck needs a single straight crossing with two landings');
  }
  return {bounds:[0,0,f.rows[0].length,f.rows.length],relief,...(water.length?{water,bridges}:{})};
}
let lib;
const stock=new Map();
function asset(id){
  if(!stock.has(id)){
    lib??=require('../room-build/assets/accessories/index.cjs').open();
    const model=lib.get(id);
    function faces(detail){
      return lib.piece(id,[0,0,0],0,palette,detail).faces.map(f=>[...f.points.flat(),palette[f.material]]);
    }
    stock.set(id,{size:model.footprint,near:faces('near'),far:faces('far')});
  }
  return stock.get(id);
}
function project(pack,world,{surveys,fittings}){
  const areas=Object.create(null),assets=Object.create(null);
  let assigned=0;
  const make=(id,grid,walls=[],openings=[],objects=[],outdoor=false,stairs=[])=>{
    if(!Object.hasOwn(world.areas,id)||Object.hasOwn(areas,id))throw Error('Unlinked environment · '+id);
    for(const o of objects)if(!scenery.has(o.kind)&&[...roles.values()].includes(o.kind))assets[o.kind]=asset(o.kind);
    areas[id]={outdoor,walls,openings,objects,stairs};
  };
  for(const {id,source} of surveys){
    const m=survey(id,JSON.stringify(source));
    for(const f of source.floors){
      const raw=fittings.filter(r=>r.map===id&&r.floor===f.id);
      assigned+=raw.length;
      const outdoor=f.land!==undefined||raw.some(r=>['building','tent','wagon','fire'].includes(scenery.get(r.label.toLowerCase())));
      const cells=new Map();
      for(const [y,row] of f.rows.entries())for(const [x,g] of [...row].entries())if(g==='.'){
        const [area]=m.locate([f.id,y,x]);
        if(!cells.has(area))cells.set(area,new Set());
        cells.get(area).add([x,y].join());
      }
      const objects=groups(raw),land=outdoor?landscape(f,objects):null;
      for(const [area,here] of cells){
        const room=m.rooms.find(r=>r.id===area);
        const edges=entries=>(entries||[]).flatMap(({a,b})=>{
          const fits=([floor,y,x])=>floor===f.id&&here.has([x,y].join());
          if(!fits(a)&&!fits(b))return [];
          const [q,r]=fits(a)?[a,b]:[b,a];
          return [[q[2],q[1],r[2]-q[2],r[1]-q[1]]];
        });
        const stair=(source.stairs||[]).filter(({at:[k,y,x]})=>k===f.id&&here.has([x,y].join())).map(({at:[,y,x]})=>[x,y]);
        const near=objects.filter(o=>{
          if(outdoor)return true;
          const {x,y,w,h}=o;
          for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)
            if(here.has([i,j].join())||o.solid&&dirs.some(([a,b])=>here.has([i+a,j+b].join())))return true;
          return false;
        });
        make(area,room.grid,edges(source.walls),edges(source.doors),near,outdoor,stair);
        if(outdoor){
          const links=new Set(pack.links.filter(l=>l.from===area).map(l=>String(l.at)));
          const sites=new Set([...pack.npcs,...pack.events].filter(l=>l.area===area).map(l=>String(l.at)));
          const row=areas[area];
          row.objects=near.map(o=>({...o}));
          for(const o of row.objects)if(o.kind==='building')frontage(o,links,sites,here);
          row.land=land;
        }
      }
    }
  }
  if(assigned!==fittings.length)throw Error('Unbound environment fittings');
  for(const room of pack.areas)if(!Object.hasOwn(areas,room.id)){
    if(!room.interior){make(room.id,room.grid);continue}
    const {objects,interior,normal=[0,1]}=require('../interiors-art74/index.cjs').furnish(room,id=>assets[id]??=asset(id));
    make(room.id,room.grid,[],interior.door?[[...interior.door,...normal]]:[],objects,false,interior.stair?[interior.stair]:[]);
    areas[room.id].interior=interior;
  }
  return {version:1,campaign:pack.id,revision:pack.revision,digest:world.digest,areas,assets};
}
module.exports={project,groups};
