'use strict';
// Pure index of an effective survey. Keep policy, occupancy and remembered
// positions outside this cache. Only the caller may authorize an edge.
const {traverse}=require('../game/room-travel.js');
const cache=new WeakMap(),key=String;
const triple=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
const same=(a,b)=>key(a)===key(b);
const pair=(a,b)=>key(a)+'/'+key(b);
// Survey registration in north-up squares. Heights are for display only.
// The house sheets share a footprint. The two basement sheets are tied
// to the hatch and lower stair respectively.
const anchors=new Map([
  ['35.one',[0,0,0]],['35.two',[0,0,1]],['35.three',[0,0,2]],['35.attic',[0,0,3]],
  ['35.dungeonA',[0,-10,-1]],['35.dungeonB',[-13,-3,-2]]
]);
function index(geo){
  if(cache.has(geo))return cache.get(geo);
  const layers=new Map(),heights=new Map(),cells=new Map(),links=new Map(),out=new Map();
  const issues=[];
  const fail=(reason,places,token)=>issues.push({reason,places,token});
  for(const [id,f] of Object.entries(geo.floors)){
    const anchor=geo.unified===1?f.anchor:anchors.get(f.frame);
    if(!triple(anchor)||layers.has(f.layer)||heights.has(anchor[2]*2.5)){
      fail('ambiguous-floor',Object.keys(geo.places).filter(p=>geo.places[p].floor===id));
      continue;
    }
    layers.set(f.layer,{id,anchor,extent:f.fit.extent});
    heights.set(anchor[2]*2.5,f.layer);
  }
  function origin(at){
    if(!triple(at))return null;
    const [l,i,j]=at,f=layers.get(l);
    if(!f||i<0||j<0||i>=f.extent[0]||j>=f.extent[1])return null;
    const [x,y,h]=f.anchor;
    return [x-j,y+i,h*2.5];
  }
  function offset(base,other){
    const a=origin(base),b=origin(other);
    return a&&b?b.map((n,i)=>n-a[i]):null;
  }
  function point(at,base){
    const p=offset(base,at);
    return p?[p[0]+.5,p[1]+.5,p[2]]:null;
  }
  function center(at){
    const p=origin(at);
    return p&&[p[0]+.5,p[1]+.5,p[2]];
  }
  function segment(from,to,edge){
    const kind=edge?.vertical?(edge.mode==='hatch'?'hatch':'stairs'):undefined;
    return traverse(center(from),center(to),kind);
  }
  function unproject(xyz,base){
    const a=origin(base);
    if(!a||!Array.isArray(xyz)||xyz.length!==3||!xyz.every(Number.isFinite))return null;
    const l=heights.get(a[2]+xyz[2]),anchor=layers.get(l)?.anchor;
    if(!anchor)return null;
    const at=[l,a[1]+xyz[1]-.5-anchor[1],anchor[0]-a[0]-xyz[0]+.5];
    return origin(at)?at:null;
  }
  const cell=at=>triple(at)?cells.get(key(at))??null:null;
  for(const [place,p] of Object.entries(geo.places)){
    const walls=new Set((p.barriers??[]).flatMap(([a,b])=>[pair(a,b),pair(b,a)]));
    for(const row of p.cells){
      const prior=cell(row.at);
      if(prior){fail('duplicate-cell',[prior.place,place]);continue}
      if(!origin(row.at)||layers.get(row.at[0]).id!==p.floor){fail('misregistered-cell',[place]);continue}
      const walkable=!row.solid&&p.status==='measured'&&!p.hold;
      const neighbors=row.neighbors.filter(n=>!walls.has(pair(row.at.slice(1),n.slice(1))));
      if(neighbors.length!==row.neighbors.length)fail('barrier-link',[place]);
      cells.set(key(row.at),{...row,neighbors,place,walkable,support:walkable?'floor':'solid',
        source:p.source,revision:geo.revision});
    }
  }
  for(const c of cells.values())for(const to of c.neighbors){
    const peer=cell(to);
    if(c.at[0]!==to[0]||Math.abs(c.at[1]-to[1])+Math.abs(c.at[2]-to[2])!==1||
       !c.walkable||!peer?.walkable||(geo.unified!==1&&peer.place!==c.place)||!peer.neighbors.some(at=>same(at,c.at)))
      fail('invalid-neighbor',[c.place]);
  }
  for(const [token,e] of Object.entries(geo.endpoints)){
    const ends=[e.origin,e.destination],bad=reason=>fail(reason,ends,token);
    const measured=e.status==='measured',vertical=!!(e.at&&e.landing&&e.at[0]!==e.landing[0]);
    const explicit=e.stairLengthFeet??(e.descentFeet==null?null:Math.abs(e.descentFeet));
    if(explicit!==null&&(!Number.isFinite(explicit)||explicit<=0))bad('invalid-length');
    const adjacent=e.at&&e.landing&&!vertical&&
      Math.abs(e.at[1]-e.landing[1])+Math.abs(e.at[2]-e.landing[2])===1;
    // A named door may have two surveyed centers even though its cut
    // is diagonal. The exterior gate has no outside center.
    const anchored=e.status==='named'&&e.mode==='door'&&e.at&&e.landing&&!vertical&&
      Math.max(Math.abs(e.at[1]-e.landing[1]),Math.abs(e.at[2]-e.landing[2]))===1;
    const traversable=measured||!!anchored;
    const measuredFeet=traversable?(explicit??(adjacent?5:null)):null;
    const edge={...e,token,gate:e.route,vertical,traversable,measuredFeet,costFeet:traversable?measuredFeet??5:null};
    const owns=(at,id)=>cell(at)?.place===id&&cell(at).walkable;
    if(ends.some(id=>!Object.hasOwn(geo.places,id)))bad('unknown-place');
    if(measured&&(!e.at||!e.landing))bad('missing-anchor');
    if(e.at&&!owns(e.at,e.origin)||e.landing&&!owns(e.landing,e.destination))bad('wrong-anchor');
    if(traversable&&e.at&&e.landing){
      if(vertical&&!['stairs','stair','hatch'].includes(e.mode)&&!explicit||
         !vertical&&['hatch','stair'].includes(e.mode))bad('invalid-flight');
      try{edge.geometry=segment(e.at,e.landing,edge)}catch{bad('invalid-span')}
    }
    if(e.alternatives?.some(a=>!owns(a,e.destination)||!cell(e.landing)?.neighbors.some(n=>same(a,n))))bad('wrong-companion-seat');
    if(e.reverse!=null){
      const reverse=geo.endpoints[e.reverse];
      if(!reverse||reverse.reverse!==token||reverse.origin!==e.destination||reverse.destination!==e.origin||
        reverse.route!==e.route||reverse.mode!==e.mode||reverse.status!==e.status)bad('broken-reverse');
      else if(!same(e.at,reverse.landing)||!same(e.landing,reverse.at))bad('displaced-landing');
    }
    links.set(token,edge);
    if(!out.has(e.origin))out.set(e.origin,[]);
    out.get(e.origin).push(edge);
  }
  // A malformed pair cannot supply a new action. Retain its diagnostics.
  const invalid=new Set(issues.flatMap(i=>i.token?[i.token,links.get(i.token)?.reverse]:[]));
  const edge=token=>invalid.has(token)?null:links.get(token)??null;
  const edges=place=>(out.get(place)??[]).filter(e=>!invalid.has(e.token));
  const result={origin,segment,offset,point,unproject,cell,edge,edges,at:place=>edges(place).map(e=>e.token),
    issues,cellCount:cells.size,linkCount:links.size};
  cache.set(geo,result);
  return result;
}

// Resolve sheet translations from corresponding points, including redundant
// landmarks. [layer,south,west] addresses have +X east, +Y south.
function align(floors,marks,first){
  const byLayer=new Map(Object.values(floors).map(f=>[f.layer,f]));
  const zero=byLayer.get(first);
  zero.anchor=[0,0,zero.height];
  let changed=true;
  while(changed){
    changed=false;
    for(const [id,pairs] of marks){
      const known=pairs.find(p=>byLayer.get(p[0]).anchor);
      if(!known)continue;
      const [x,y]=byLayer.get(known[0]).anchor;
      for(const [l,i,j] of pairs){
        const f=byLayer.get(l),anchor=[x-known[2]+j,y+known[1]-i,f.height];
        if(f.anchor&&!same(f.anchor,anchor))throw Error('conflicting landmark '+id);
        if(!f.anchor){f.anchor=anchor;changed=true}
      }
    }
  }
  for(const [id,f] of Object.entries(floors))if(!f.anchor)throw Error('unregistered floor '+id);
}

// Both adapters feed the same runtime topology. Store adjacency by address,
// so moving a region boundary never changes cost or inserts a gate.
function assemble(raw){
  const geo={...raw,unified:1},world=index(geo);
  if(world.issues.length)throw Error('invalid topology '+world.issues[0].reason);
  const edges=[];
  for(const p of Object.values(geo.places))for(const c of p.cells){
    for(const landing of c.neighbors)edges.push({at:c.at,landing,costFeet:5});
  }
  for(const token of Object.keys(geo.endpoints)){
    const {at,landing,costFeet,gate,traversable,geometry}=world.edge(token);
    if(traversable)edges.push({at,landing,costFeet,gate,token,geometry});
  }
  const compare=(a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2];
  geo.edges=edges.sort((a,b)=>compare(a.at,b.at)||compare(a.landing,b.landing));
  return geo;
}

// Survey sheets use the same above-ground footprint. Only ground to
// basement and basement to basement ties are plumb registration marks.
// Other stair endpoints can be displaced and must not align the sheets.
function survey(raw){
  const floors={},places={},marks=new Map([['footprint',[]]]);
  const stories=['ground','second','third','35.attic'];
  let ground;
  const levels=new Map();
  for(const [id,f] of Object.entries(raw.floors)){
    const i=stories.indexOf(f.fit.level);
    const height=i>=0?i:f.frame==='35.dungeonA'?-1:f.frame==='35.dungeonB'?-2:null;
    if(height===null||f.fit.feet!==5)throw Error('unsupported survey floor');
    if(i===0)ground=f.layer;
    if(i>=0)marks.get('footprint').push([f.layer,0,0]);
    floors[id]={...f,height};
    levels.set(f.layer,height);
  }
  for(const [token,e] of Object.entries(raw.endpoints)){
    if(!e.at||!e.landing||e.status!=='measured')continue;
    const a=levels.get(e.at[0]),b=levels.get(e.landing[0]);
    if(a<=0&&Math.abs(a-b)===1&&b<=0)marks.set(token,[e.at,e.landing]);
  }
  align(floors,marks,ground);
  for(const [id,p] of Object.entries(raw.places)){
    // Survey neighbors include reviewed furniture and narrow-cut exclusions.
    // Never open an edge merely because the two centers touch.
    for(const c of p.cells)for(const b of c.neighbors)
      if(c.at[0]!==b[0]||Math.abs(c.at[1]-b[1])+Math.abs(c.at[2]-b[2])!==1)
        throw Error('nonlocal survey step');
    places[id]={...p,cells:p.cells.map(c=>({...c,id:key(c.at)}))};
  }
  return assemble({...raw,floors,places});
}
module.exports={index,align,assemble,survey};
