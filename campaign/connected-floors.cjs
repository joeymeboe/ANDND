'use strict';
// F1 / F2.1 host contract, optional. Call after authorized projection:
// const floor = require('./connected-floors.cjs').project({
//   dm,state,stamp,registered,visible:result.visible,lookup
// });
// null => use the unchanged single-room frame. Otherwise attach to the same
// stamped reply. All output coordinates are in SQUARES with +Z up.
// {v:1,key,offset:[dx,dy],cells:[[x,y],...],walls:[[[x,y],[x,y]],...]}
// key is opaque and stable per play/actor/floor. Add offset to orbit XYZ,
// preserve Z. cells are remembered unit-square upper-left corners in floor
// space OUTSIDE the current slice. walls are unique remembered perimeter
// segments. Each route lists its landings relative to the active floor. No room
// names, underlying survey addresses or future action IDs leave the reader.
// transform(registered).toFloor([x,y,z]) / .toLocal([x,y,z]) in squares.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const G=require('./room-geometry43.cjs');
const C=require('./mapmaking/v2/release/catalog.cjs');
const {reference,unitsPerSquare:U}=require('./room-build/placement/coordinates.cjs');
const {canSee}=require('./dm-house-events43.cjs');
const crossings=require('./dm-house-crossings43.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable floor geometry')};
const grid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
const vertex=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);
const key=p=>p.join(',');
const byXY=([x,y],[a,b])=>x-a||y-b;
const segment=(a,b)=>byXY(a,b)<0?[a,b]:[b,a];
const square=([x,y])=>[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
const contour=loops=>loops.flatMap(l=>l.map((a,i)=>[a,l[(i+1)%l.length]]));
let effective;
function survey(){return effective??=crossings.floorPlan(G.load(G.full))}
function turn([x,y],inverse=false){
  check(Number.isInteger(x)&&Number.isInteger(y)&&Math.abs(x)+Math.abs(y)===1);
  return inverse?[y,-x||0]:[-y||0,x];
}
// Page addresses are [layer,column,row], page north points left. XYZ in
// the room orbit already has north up. Only page headings need rotation.
function transform(r,base){
  const {floor,layer,bounds}=r.registration,g=survey(),f=g.floors[floor],p=g.places[r.id];
  check(p?.status==='measured'&&p.floor===floor&&f.layer===layer&&p.source===r.reference);
  const ref=reference(f,bounds),[c,j,,rows]=bounds;
  check(r.outline?.basis==='reviewed-mask'&&r.outline.width===ref.width&&r.outline.depth===ref.depth);
  if(base)check(grid(base)&&base[0]===layer);
  const offset=Object.freeze([(base?base[2]+1:f.fit.extent[1])-j-rows,c-(base?base[1]:0)]);
  function shift(v,s){
    check(Array.isArray(v)&&[2,3].includes(v.length)&&v.every(Number.isFinite));
    return [v[0]+s*offset[0],v[1]+s*offset[1],...v.slice(2)];
  }
  const toFloor=v=>shift(v,1),toLocal=v=>shift(v,-1);
  const center=at=>toFloor(ref.center(at).map(x=>x/U));
  const cell=xyz=>{
    const [x,y]=toLocal(xyz);
    return ref.cell([Math.floor(x*U),Math.floor(y*U),0]);
  };
  return Object.freeze({offset,toFloor,toLocal,center,cell,elevation:f.elevation,
    heading:v=>turn(v),pageHeading:v=>turn(v,true)});
}
function units(point){return point.map(n=>n/U)}
function edges(lines){
  const result=new Map();
  for(const [a,b] of lines){
    check(vertex(a)&&vertex(b)&&(a[0]===b[0])!==(a[1]===b[1]));
    const dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);
    const n=Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]);
    check(n<=512);
    for(let i=0;i<n;i++){
      const s=segment([a[0]+i*dx,a[1]+i*dy],[a[0]+(i+1)*dx,a[1]+(i+1)*dy]);
      result.set(key(s),s);
    }
  }
  return result;
}
function mask(loops){
  const cells=new Map(),rows=new Map();
  for(const [[x,y],[u]] of edges(contour(loops)).values()){
    if(x!==u)continue;
    if(!rows.has(y))rows.set(y,[]);
    rows.get(y).push(x);
  }
  for(const [y,xs] of rows){
    xs.sort((a,b)=>a-b);check(xs.length%2===0);
    for(let i=0;i<xs.length;i+=2){
      check(xs[i+1]-xs[i]<=512);
      for(let x=xs[i];x<xs[i+1];x++)cells.set(key([x,y]),[x,y]);
    }
  }
  check(cells.size&&cells.size<=1024);
  return cells;
}
function geometry(r,review){
  const loops=r.outline.loops.map(loop=>loop.map(units)),cells=mask(loops);
  const lines=edges([...contour(loops),...r.outline.internal.map(pair=>pair.map(units))]);
  for(const pair of [...(review?.lowEdges??[]),...(review?.frontage?[review.frontage]:[])]){
    for(const k of edges([pair.map(units)]).keys())lines.delete(k);
  }
  return {cells,lines};
}
// Conservative fallback for a clipped legacy walk frame. The connected
// map below always remembers the full outline of a witnessed room.
function remembers(row,seen){
  const {registered:r,review}=row,a=r.outline;
  if(review!==null&&review.sight!=='open-room'&&review.kernel!==true)return false;
  if(a.loops.length!==1||a.internal.length)return false;
  const boundary=contour(a.loops);
  return r.samples.some(s=>!s.solid&&seen.has(key(s.at))&&boundary.every(([[x,y],[u,v]])=>
    (u-x)*(s.point[1]-y)-(v-y)*(s.point[0]-x)>0));
}
const saved=new Map();
function remembered(id,pin,lookup){
  const prior=saved.get(id);
  if(prior&&prior.pin===pin)return prior;
  const row=lookup(id),r=row.registered;
  check(id===r.id&&pin&&C.describe(row).digest===pin);
  // Retain geometry only, never an observer-specific view or live pieces.
  const data={pin,registered:r,review:row.review,...geometry(r,row.review)};
  saved.set(id,data);return data;
}
// The same geometry and gate predicates as a normal passage, without
// committing any choices. Never cache a path across decisions or actors.
const passages=new WeakMap();
function waypoints(s,o,g,rooms,targets,floor,live,observeMap){
  if(!o.exits.length)return [];
  const space=require('./continuous-space.cjs').index(g);
  // A remembered deck is eligible only where both the observer's evidence
  // and the current walk graph agree. A first-look landing is not a visit.
  if(floor.levels?.length){
    const decks=new Map(),seen=new Set(o.cells.map(key));
    for(const at of o.cells){
      if(decks.has(at[0])||at[0]===o.position[0])continue;
      const id=space.cell(at)?.place,layer=g.places[id]?.floor;
      const name=floorKey(o,layer,at),deck=floor.levels.find(d=>!d.preview&&d.key===name);
      const cells=new Set(deck?.cells.map(key));
      for(const p of deck?.glimpse??[])cells.delete(key(p));
      decks.set(at[0],{base:at,name,cells});
    }
    for(const id of o.visited){
      const p=g.places[id],d=decks.get(g.floors[p?.floor]?.layer);
      if(!d?.cells.size||p.status!=='measured'||!Object.hasOwn(o.trail.visits,id)||
         !p.cells.some(c=>!c.solid&&seen.has(key(c.at))))continue;
      for(const {at,solid} of p.cells){
        if(solid||!space.cell(at)?.walkable)continue;
        const cell=space.point(at,d.base)?.slice(0,2).map(Math.floor);
        if(!cell||!d.cells.has(key(cell)))continue;
        rooms.add(id);
        const k=d.name+'/'+key(cell);
        targets.set(k,targets.has(k)?null:{id,cell,at,deck:d.name});
      }
    }
  }
  if(!passages.has(g)){
    const x=require('./dm-house-sources43.cjs').sources(),world=crossings.bind(x,g);
    const risk=require('./dm-house-incidents43.cjs').bind(x,world,undefined,true);
    passages.set(g,{world,risk});
  }
  const {world,risk}=passages.get(g),map=observeMap();
  check(map.head===o.head&&map.actor===o.actor&&map.place===o.place);
  const offers=new Map(o.exits.map(({token,id})=>[token,id]));
  const base=o.cells.find(p=>p[0]===o.position[0]);
  const project=at=>space.offset(base,at);
  const visible=at=>at[0]===base[0]&&live.has(key(project(at).slice(0,2)));
  const direct=new Map(),known=new Set(o.known),seats=new Map();
  const cells=new Set([...targets.values()].filter(Boolean).map(t=>key(t.at)));
  cells.add(key(o.position));
  const follower=e=>seats.has(e?.token)?{follower:seats.get(e.token)}:{};
  function authorized(plan,e){
    if(!plan||!eq(plan.seats[0],e.landing))return false;
    if(plan.seats[1]&&cells.has(key(plan.seats[1])))seats.set(e.token,project(plan.seats[1]));
    return true;
  }
  const joined=e=>{
    if(!e.vertical)return true;
    const a=space.point(e.at,base),b=space.point(e.landing,base);
    const [from,to]=a[2]<b[2]?[a,b]:[b,a];
    return floor.joins?.some(j=>j.kind===e.mode&&eq(j.from,from)&&eq(j.to,to));
  };
  // Authorize only the current decision. An undiscovered exit can
  // disclose its landing when visible, never any of the adjoining room.
  for(const {token,id} of map.exits){
    const e=space.edge(token);
    if(!e||offers.get(token)!==id||e.origin!==o.place||!risk.allows(s,e))continue;
    const plan=world.plan(s,token);
    if(!plan||!risk.canCross(s,plan))continue;
    if(e.status==='named'&&!e.landing){
      (floor.effects??=[]).push(id);
      continue;
    }
    if(!e.traversable||!joined(e)||!authorized(plan,e))continue;
    const approach=plan.paths[0];
    if(!eq(approach[0],o.position)||!eq(approach.at(-1),e.at)||!approach.every(visible))continue;
    const path=[...approach.slice(1),e.landing].map(project);
    direct.set(token,{id,path,...follower(e)});
    known.add(token);
  }
  if(direct.size)floor.passages=[...direct.values()];
  if(!direct.size||s.world.returning||s.pursuit)return [];
  const other=crossings.other(o.actor),party=crossings.movers(s),buddy=s.members[other];
  // An explicitly parked ally may be passed on a verified approach.
  // Never turn that transit permission into permission to stop there.
  const occupied=at=>!s.grouped&&buddy.status==='alive'&&eq(at,buddy.position);
  const transit=s.parked===other&&buddy.place===o.place&&buddy.position&&
    floor.passages.some(p=>p.path.some(at=>eq(at,project(buddy.position))));
  const states=new Map();
  function current(at){
    const place=space.cell(at).place;
    if(!states.has(place)){
      const members={...s.members};
      for(const k of party)members[k]={...members[k],place};
      states.set(place,{...s,members});
    }
    return states.get(place);
  }
  // Evaluate a future gate from its own threshold, without granting
  // discoveries or mutating the party. Execution rechecks the live state.
  function allow(e){
    if(!rooms.has(e.destination)||!known.has(e.token)||!joined(e))return false;
    if(e.origin===o.place)return direct.has(e.token);
    const state=current(e.at),members={...state.members};
    const near=space.cell(e.at).neighbors[0]??e.at;
    for(const k of party)members[k]={...members[k],position:k===o.actor?e.at:near};
    const preview={...state,members};
    if(!risk.allows(preview,e))return false;
    const plan=world.plan(preview,e.token);
    return authorized(plan,e)&&risk.canCross(preview,plan);
  }
  // Keep the exact directed graph of this observer's search. A parked
  // companion may be crossed by a complete passage but never supplies
  // a graph vertex or a landing for a replacement path.
  const arcs=[];
  const search=require('./unified-route.cjs').query(space,{from:o.position,allow,
    inspectSteps(steps){for(const step of steps)if(!occupied(step.from)&&!occupied(step.at))arcs.push(step)},
    known:at=>cells.has(key(at)),
    occupied:at=>risk.obstacle(current(at),at)||!transit&&occupied(at)});
  const opaque=id=>createHash('sha256').update(JSON.stringify([o.play,o.actor,id])).digest('hex').slice(0,16);
  const result=[];
  for(const t of targets.values()){
    if(!t||occupied(t.at))continue;
    const route=search.route(t.at),first=route?.find(p=>p.edge)?.edge;
    if(!first||!direct.has(first.token))continue;
    const path=route.map(p=>project(p.at));
    const via=direct.get(first.token);
    if(transit&&route.some(p=>occupied(p.at))&&!eq(path.slice(0,via.path.length),via.path))continue;
    result.push({cell:t.cell,room:opaque(t.id),via:via.id,path,
      ...follower(route.at(-1).edge),...(t.deck?{deck:t.deck}:{})});
  }
  if(result.length){
    const nav={cells:[],edges:[]},ids=new Map();
    function node(point){
      const k=key(point);
      if(!ids.has(k))ids.set(k,nav.cells.push(point)-1);
      return ids.get(k);
    }
    for(const {from,at,cost,edge} of arcs){
      const row=[node(project(from)),node(project(at)),cost];
      if(edge){
        const seat=seats.get(edge.token);
        row.push(seat?node(seat):-1);
      }
      nav.edges.push(row);
    }
    if(transit)nav.transit=[project(buddy.position)];
    floor.nav=nav;
  }
  return result;
}
// Survey-local registration in north-up squares. The four house plans
// share a footprint. The two independent sheets below are registered at
// the hatch and lower stairwell. A 50-foot descent spans four stories.
// These heights are display spacing only, never movement or spell range.
const floorKey=(o,id,base)=>createHash('sha256').update(JSON.stringify([o.play,o.actor,id,base])).digest('hex').slice(0,24);
// Pair two witnessed registrations. Only the opaque floor keys and the
// translation between these two viewers are useful to the memory display.
function companionFloor(o,member,id,base){
  const at=member?.cells.find(p=>p[0]===base[0]);
  if(!at)return [];
  const peer={play:o.play,actor:crossings.other(o.actor)};
  return [{floor:floorKey(o,id,base),other:floorKey(peer,id,at),shift:[base[2]-at[2],at[1]-base[1]]}];
}
function rememberedLevels(o,g,lookup){
  // Each observer's first witnessed square is the stable origin of that
  // floor's saved tiles. Never join different sheets by their local XY.
  const bases=new Map();
  for(const p of o.cells)if(!bases.has(p[0]))bases.set(p[0],p);
  if(bases.size<2)return {};
  const space=require('./continuous-space.cjs').index(g);
  const sheets=new Map(),seen=new Set(o.cells.map(key)),visited=new Set(),pins=C.current().rooms;
  for(const id of o.visited){
    const p=g.places[id],f=g.floors[p?.floor],base=bases.get(f?.layer);
    if(!space.origin(base)||p.status!=='measured'||!Object.hasOwn(o.trail.visits,id)||
      !p.cells.some(c=>!c.solid&&seen.has(key(c.at))))continue;
    visited.add(id);
    if(!sheets.has(p.floor)){
      sheets.set(p.floor,{base,cells:new Map(),walls:new Map()});
    }
    if(p.floor===o.floor)continue;
    const sheet=sheets.get(p.floor),row=remembered(id,pins[id],lookup);
    const {toFloor}=transform(row.registered,base);
    for(const point of row.cells.values()){
      const q=toFloor(point);
      sheet.cells.set(key(q),q);
    }
    for(const line of row.lines.values()){
      const edge=line.map(toFloor);
      sheet.walls.set(key(edge),edge);
    }
  }
  const active=sheets.get(o.floor);
  if(!active||sheets.size<2)return {};
  const levels=[],joins=[],known=new Set(o.known);
  for(const [id,s] of sheets){
    s.offset=space.offset(active.base,s.base);
    if(id!==o.floor)levels.push({v:1,key:floorKey(o,id,s.base),offset:s.offset,
      cells:[...s.cells.values()].sort(byXY),walls:[...s.walls.values()]});
  }
  const center=({base,offset:[x,y,z]},[,c,r])=>[x+base[2]-r+.5,y+c-base[1]+.5,z];
  // Geometry for known two-ended crossings, with no label or action ID.
  for(const token of known){
    const e=g.endpoints[token];
    if(e?.status!=='measured'||!['stairs','hatch'].includes(e.mode)||!known.has(e.reverse)||
       !visited.has(e.origin)||!visited.has(e.destination)||!e.at||!e.landing||
       !seen.has(key(e.at))||!seen.has(key(e.landing)))continue;
    const a=sheets.get(g.places[e.origin].floor),b=sheets.get(g.places[e.destination].floor);
    if(a.offset[2]<b.offset[2])joins.push({kind:e.mode,from:center(a,e.at),to:center(b,e.landing)});
  }
  levels.sort((a,b)=>Math.abs(a.offset[2])-Math.abs(b.offset[2]));
  return {levels,joins};
}
// A glimpse is decision-local. Authorize the exact reverse landing only,
// never an unseen room, a second hop or an additional movement offer.
function levels(o,g,lookup=C.lookup(),s,live,observeMap){
  const result=rememberedLevels(o,g,lookup);
  if(!s)return result;
  const space=require('./continuous-space.cjs').index(g);
  const base=o.cells.find(at=>at[0]===o.position[0]);
  // Translate all origins by a stable play-specific vector. The client
  // needs differences between observers, never native plan addresses.
  const salt=createHash('sha256').update('display/'+o.play).digest('hex');
  result.world=space.origin(base).map((n,i)=>n+parseInt(salt.slice(2*i,2*i+2),16));
  const offers=new Map(o.exits.map(({token,id})=>[token,id]));
  const x=require('./dm-house-sources43.cjs').sources();
  // Map markers can be in sight before the discovery ledger records a
  // footstep on the threshold. Only use that transient view for the join.
  const known=new Set([...o.known,...offers.keys()]);
  if(observeMap&&space.edges(o.place).some(e=>e.vertical&&!known.has(e.token))){
    const nearby=observeMap();
    if(nearby.head===o.head&&nearby.actor===o.actor&&nearby.place===o.place)
      for(const token of nearby.apertures??nearby.known)known.add(token);
  }
  for(const token of known){
    const e=space.edge(token);
    if(!e||!['stairs','hatch'].includes(e.mode)||e.origin!==o.place||
       !e.at||!e.landing||e.at[0]===e.landing[0]||!crossings.admits(s,x,e,o.actor))continue;
    const near=space.point(e.at,base),far=space.point(e.landing,base);
    if(!near||!far||!far[2]||!live.has(key(near.slice(0,2).map(Math.floor))))continue;
    const levels=result.levels??=[],joins=result.joins??=[];
    let level=levels.find(l=>l.offset[2]===far[2]);
    if(!level){
      const offset=space.offset(base,e.landing);
      level={v:1,key:floorKey(o,'preview',e.landing),offset,cells:[],walls:[],preview:true};
      levels.push(level);
    }
    const cell=[far[0]-.5-level.offset[0],far[1]-.5-level.offset[1]];
    if(!level.cells.some(c=>eq(c,cell))){
      level.cells.push(cell);
      (level.glimpse??=[]).push(cell);
    }
    const [from,to]=far[2]>0?[near,far]:[far,near];
    if(!joins.some(j=>eq(j.from,from)&&eq(j.to,to)))joins.push({kind:e.mode,from,to});
    const id=offers.get(token);
    if(id&&!s.fight)(result.crossings??=[]).push({id,near,far});
  }
  return result;
}
function project({dm,state,stamp,registered:r,visible,lookup=C.lookup()}){
  try{
    const {actor,play,revision,head}=stamp,s=state.play,m=s.members[actor];
    check(['hero','ally'].includes(actor)&&actor===s.actor&&play===s.play&&revision===s.revision&&
      Number.isSafeInteger(revision)&&revision>=0&&head===dm.head(state)&&canSee(s,actor));
    // Preserve the actor's own origin, history and visibility. The reader
    // appends only admitted party outlines, never another live scene.
    const o=dm.observe(state,'party'),personal=o.walked??o,g=survey();
    check(o.play===play&&o.head===head&&o.actor===actor&&o.edition===g.edition&&
      ['paused','pending','combat','concluded'].every(k=>o[k]===false)&&
      r.id===o.place&&m.place===r.id&&o.floor===r.registration.floor&&
      grid(o.position)&&eq(o.position,m.position)&&o.cells.some(at=>eq(at,o.position))&&
      o.visited.includes(r.id)&&Object.hasOwn(o.trail.visits,r.id)&&
      eq(personal.cells,m.cells)&&eq(personal.visited,m.visited)&&eq(personal.known,m.known));
    const {layer}=r.registration,base=o.cells.find(at=>at[0]===layer);
    const T=transform(r,base),index=C.current(),toFloor=p=>T.toFloor(units(p));
    const current=remembered(r.id,index.rooms[r.id],lookup);
    check(eq(current.registered,r));
    const live=mask(visible.loops.map(loop=>loop.map(toFloor)));
    check(live.has(key(T.center(o.position).slice(0,2).map(Math.floor))));
    // Current renderer owns every physical seam it draws, including cuts.
    const owned=edges([...visible.walls,...visible.partitions].map(pair=>pair.map(toFloor)));
    const cells=new Map(),walls=new Map(),seen=new Set(o.cells.map(key));
    const rooms=new Set([r.id]),targets=new Map();
    for(const id of o.visited){
      const p=g.places[id];
      if(p?.floor!==o.floor||p.status!=='measured'||!Object.hasOwn(o.trail.visits,id)||
         !p.cells.some(c=>!c.solid&&seen.has(key(c.at))))continue;
      const row=remembered(id,index.rooms[id],lookup),a=row.registered,t=transform(a,base);
      // Every lit visit reveals this outline. Keep the last static
      // appearance after departure. Only surveyed walkable cells can be
      // waypoint targets and crossings still require known legal routes.
      const walkable=new Set(require('./dm-house-crossings43.cjs').registeredFloor(a).samples.filter(c=>!c.solid).map(c=>key(c.at)));
      for(const local of row.cells.values()){
        const v=t.toFloor(local),k=key(v),at=t.cell(v);
        if(live.has(k)){
          // A lower-cost path can leave and re-enter the current region.
          if(id===r.id&&walkable.has(key(at)))targets.set(k,{id,cell:v,at});
          continue;
        }
        cells.set(k,v);
        if(id!==r.id&&walkable.has(key(at))){
          rooms.add(id);
          targets.set(k,targets.has(k)?null:{id,cell:v,at});
        }
        for(const side of contour([square(local)])){
          if(!row.lines.has(key(segment(...side))))continue;
          const edge=segment(...side.map(t.toFloor)),ek=key(edge);
          if(!owned.has(ek))walls.set(ek,edge);
        }
      }
    }
    check(dm.head(state)===head&&C.current().head===index.head);
    const opaque=floorKey(o,o.floor,base);
    const floor={v:1,key:opaque,offset:T.offset,cells:[...cells.values()].sort(byXY),
      walls:[...walls.values()].sort(([a,b],[c,d])=>byXY(a,c)||byXY(b,d))};
    // A missing supplementary plan must never disable current-floor play.
    const observeMap=()=>o;
    try{Object.assign(floor,levels(o,g,lookup,s,live,observeMap))}catch{}
    const routes=waypoints(s,o,g,rooms,targets,floor,live,observeMap);
    if(routes.length)floor.waypoints=routes;
    return floor;
  }catch{return null}
}
// Receives only independently authorized live figures and movement offers.
// A visible figure can be on a deck whose scenery has never been observed.
// Project that one position without creating a discovery or a walk tile.
function combatPoints(play,floor){
  const m=play.members[play.actor],g=survey(),origins=new Map();
  for(const base of m.cells){
    if(origins.has(base[0]))continue;
    const id=Object.keys(g.floors).find(id=>g.floors[id].layer===base[0]);
    const key=floorKey(play,id,base);
    const offset=key===floor.key?[0,0,0]:floor.levels?.find(l=>l.key===key)?.offset;
    if(offset)origins.set(base[0],{base,offset});
  }
  const current=[...origins.values()].find(o=>!o.offset[2]);
  const space=current&&floor.world&&require('./continuous-space.cjs').index(g);
  return at=>{
    if(space&&grid(at)){
      const p=space.point(at,current.base);
      if(!p)return;
      if(!p[2]||space.cell(at)?.walkable)return p;
      const sheet=floor.levels?.find(l=>l.offset[2]===p[2]);
      if(!sheet)return;
      if(!sheet.preview&&origins.has(at[0]))return p;
      if(sheet.glimpse?.some(([x,y])=>x+sheet.offset[0]+.5===p[0]&&y+sheet.offset[1]+.5===p[1]))return p;
      return;
    }
    const origin=at&&origins.get(at[0]);
    if(!origin)return;
    const {base,offset:[x,y,z]}=origin;
    return [x+base[2]-at[2]+.5,y+at[1]-base[1]+.5,z];
  };
}
// A companion can be visible across a seam without adding a walk anchor,
// hit polygon or remembered tile. Only use a live authenticated position.
function companionPoint(play,floor){
  const other=crossings.other(play.actor),member=play.members[other];
  if(!floor||play.fight||member?.status!=='alive'||member.emerged||!grid(member.position)||
     !require('./creature-sight.cjs').partyVisible(play,play.actor,other))return;
  return combatPoints(play,floor)(member.position);
}
module.exports=Object.freeze({companionPoint,companionFloor,transform,project,geometry,remembers,levels,combatPoints});
