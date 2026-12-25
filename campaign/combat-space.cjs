'use strict';
// The tactical rules address a square by {q,r}. Keep that pair unique over
// multiple layers without mistaking adjacent floors for adjacent squares.
// Only world() results belong in the room renderer.
const {Square}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const G=require('./room-geometry43.cjs'),T=require('./dm-house-crossings43.cjs');
const sources=require('./dm-house-sources43.cjs');
const E=require('./dm-house-events43.cjs');
const layers=[5,1,0,4,2,3],stride=32;
const pos=([layer,x,y])=>({q:x,r:y+stride*layers.indexOf(layer)});
// House saves, including withdrawn grease anchors, use the original
// six bands. New floors are ordered by metadata and may exceed that height.
const codecs=new WeakMap();
function codec(geo,group=false){
  if(!codecs.has(geo))codecs.set(geo,new Map());
  const cache=codecs.get(geo);
  if(cache.has(group))return cache.get(group);
  const frames=['35.three','35.two','35.one','35.attic','35.dungeonA','35.dungeonB'];
  const rank=f=>group||!frames.includes(f.frame)?frames.length:frames.indexOf(f.frame);
  const floors=Object.values(geo.floors).sort((a,b)=>rank(a)-rank(b)||a.layer-b.layer);
  const height=Math.max(group?1:stride,...floors.map(f=>1+(f.originalWidth??f.fit.extent[1])));
  // Extend wide maps after the original bands. Other campaigns' tactical
  // command coordinates and in-progress effects keep their exact addresses.
  const extra=floors.filter(f=>f.fit.extent[1]>=height);
  // Keep all historical bands byte-identical. Additional surveys start
  // after the last original band and may have a larger local extent.
  const original=floors.filter(f=>!f.additional);
  const prior=Math.max(group?1:stride,...original.map(f=>1+f.fit.extent[1]));
  const offset=original.length*prior;
  const bands=new Map(floors.map((f,i)=>[f.layer,i<original.length?prior*i:offset+height*(i-original.length)]));
  check(floors.length===bands.size);
  let next=offset+height*(floors.length-original.length);
  for(const f of extra){bands.set(f.layer,next);next+=1+f.fit.extent[1]}
  const api={stride:Math.max(height,...extra.map(f=>f.fit.extent[1]+1)),pos:([layer,x,y])=>({q:x,r:y+bands.get(layer)}),
    world:p=>{
      if(!Number.isInteger(p?.q)||!Number.isInteger(p?.r))return null;
      const row=p.r<offset?Math.floor(p.r/prior):original.length+Math.floor((p.r-offset)/height);
      const layer=extra.find(f=>p.r>=bands.get(f.layer)&&p.r<=bands.get(f.layer)+f.fit.extent[1])?.layer??floors[row]?.layer;
      return [layer,p.q,p.r-bands.get(layer)];
    }};
  cache.set(group,api);
  return api;
}
const key=({q,r})=>q+','+r;
const copy=({q,r})=>({q,r});
const legacyPoint=p=>pos(world({},p));
function world(f,p){
  if(!Number.isInteger(p?.q)||!Number.isInteger(p?.r))return null;
  if(f.spatial?.unified)return codec(read().geo).world(p);
  // Historical boards were a 2 by 3 subset of the surveyed landing.
  return f.spatial?[layers[Math.floor(p.r/stride)],p.q,p.r%stride]:[5,p.q+2,p.r+4];
}
const surveys=new Map();
function read(){
  let inputs=surveys.get(T.version());
  if(!inputs){
    const {geo,x}=require('./shared-world/index.cjs').extend(sources.sources(),T.floorPlan(G.load(G.full)));
    const world=T.bind(x,geo);
    const records=G.proximity().records;
    inputs={geo,x,world,records,origin:records.armor.trigger};
    surveys.set(T.version(),inputs);
  }
  return inputs;
}
// Initiative fixes the surveyed footprint, never the active traveler's
// permissions. A remembered room alone cannot unlock its secret entrance.
function current(){return T.version()>=4}
const index=()=>require('./continuous-space.cjs').index(read().geo);
function admitted(s,f,e,k){
  const m=s.members[k],{x}=read();
  if(!m?.known?.includes(e.token)||!m.seen?.includes(e.destination)||m.fallen||m.emerged)return false;
  const basement=p=>['upper-dungeon','lower-dungeon'].includes(x.rules.rooms[p].level);
  if(basement(e.origin)&&!basement(e.destination)&&(s.resolution==='refusal'||m.bound))return false;
  if(s.world?.returning&&!basement(e.origin)&&['door','panel'].includes(e.mode))return false;
  if(s.pursuit&&s.pursuit!==f.id)return false;
  return T.admits({...s,members:{[k]:{...m,place:e.origin}}},x,e,k);
}
function network(s,f,admit){
  const atlas=index(),{geo,x}=read(),places=new Set([f.place]),links=[],deferred=[];
  for(const k of f.party){
    const place=s.members[k].place;
    if(geo.places[place]?.status==='measured')places.add(place);
  }
  // An unoccupied, previously saved enemy keeps its position even when
  // this party cannot traverse the old connection.
  for(const p of s.npc?.['active.'+f.slot]?.places??[])
    if(geo.places[p]?.status==='measured')places.add(p);
  const active=Object.entries(s.npc??{}).filter(([id])=>id.startsWith('active.')&&id!=='active.'+f.slot);
  const reserved=new Set(active.flatMap(([,n])=>[n.place,...(n.places??[])]));
  const stopped=!admit&&require('./encounter-placement.cjs').reservations(s,f,active);
  for(const place of places)for(const e of atlas.edges(place)){
    if(e.status!=='measured'||!e.at||!e.landing||e.origin===e.destination||
       !atlas.cell(e.at)?.walkable||!atlas.cell(e.landing)?.walkable||
       reserved.has(e.destination)||x.rules.locations.trap===e.destination||
       x.inventory.entry===e.destination||geo.places[e.destination]?.status!=='measured'||
       stopped&&(stopped.has(String(e.at))||stopped.has(String(e.landing)))||
       (admit?!admit(e):!['door','passage','stairs','panel','doorway','slab','gate','hatch'].includes(e.mode)))continue;
    if(!f.party.some(k=>admitted(s,f,e,k))){deferred.push(e);continue}
    links.push(e.token);places.add(e.destination);
  }
  const blocked=stopped&&[...stopped.values()].filter(at=>places.has(atlas.cell(at)?.place));
  // A traveler can learn the reverse on crossing, but only inside this
  // encounter's surveyed footprint and only through a real directed edge.
  const candidates=deferred.filter(e=>places.has(e.destination)).map(e=>e.token);
  return {places:[...places],links,...(blocked?.length?{blocked}:{}),...(candidates.length?{candidates}:{})};
}
// Cache only by the actual current edge set. A closed door, interrupted
// reaction or switch of actor must re-evaluate this admission check.
const variants=new WeakMap();
function forActor(s,f,k=s?.actor){
  if(!current()||!s)return f;
  const name=f.field?'field':'spatial',area=f[name];
  if(area?.unified){
    const ctx=require('./unified-combat.cjs').context(s,f,k,read()),links=[],physical=[];
    // Waiting opponents are still physical occupants until they join.
    // Keep reservations out of the ray graph and release them on entry.
    for(const [id,n] of Object.entries(s.npc??{})){
      if(!id.startsWith('active.')||id==='active.'+f.slot||f.groups?.some(g=>id==='active.'+g.slot))continue;
      for(const at of [n.at,...(n.origins??[])])if(at)ctx.blocked.add(String(at));
    }
    for(const token of area.links){
      const edge=ctx.atlas.edge(token);
      if(ctx.allow(edge))links.push(token);
      if(ctx.physical(edge))physical.push(token);
    }
    // Reuse geometry within an unchanged actor decision. Unit positions
    // are read by the query for every path and never cached with the mesh.
    const key=JSON.stringify([k,links,physical,[...ctx.blocked]]);
    const previous=variants.get(area);
    if(previous?.s===s&&previous.key===key)return {...f,[name]:previous.area};
    const variant={...area,links,physical,ctx};
    variants.set(area,{s,key,area:variant});
    return {...f,[name]:variant};
  }
  if(!area?.links.length&&!area?.candidates?.length)return f;
  const atlas=index(),physical=[],links=[];
  for(const token of area.candidates?area.links.concat(area.candidates):area.links){
    const e=atlas.edge(token);
    if(!e||!f.party.some(id=>admitted(s,f,e,id)))continue;
    physical.push(token);
    if(!f.party.includes(k)||admitted(s,f,e,k))links.push(token);
  }
  if(links.length===area.links.length&&physical.length===links.length&&links.every((t,i)=>area.links[i]===t))return f;
  if(!variants.has(area))variants.set(area,new Map());
  const cache=variants.get(area),id=JSON.stringify([physical,links]);
  if(!cache.has(id))cache.set(id,{...area,links,physical});
  return {...f,[name]:cache.get(id)};
}
// Each resolver owns the extra restrictions imposed by its trigger rules.
// The original board keeps its exact list and traversal order for replay.
function traverse(s,f,admit){
  if(T.version()>=5){
    const {geo}=read(),atlas=index();
    // Named, non-metric transitions are never shortcuts during a turn.
    const cluster=geo.places[f.place]?.cluster;
    const included=k=>geo.places[k].cluster===cluster&&geo.places[k].status==='measured';
    return {unified:true,places:Object.keys(geo.places).filter(included),
      links:Object.keys(geo.endpoints).filter(t=>atlas.edge(t)?.status==='measured'&&included(geo.endpoints[t].origin))};
  }
  if(current())return network(s,f,admit);
  const {geo,x,world}=read();
  const places=new Set([f.place]),links=[];
  // Only registered two-way passages that the party has actually learned
  // and may still traverse are usable. A seen wall cannot grant a crossing.
  for(const place of places){
    for(const token of world.at(place)){
      const e=world.side(token),back=world.side(e.reverse);
      if(e.status!=='measured'||back?.status!=='measured'||back.reverse!==token||
         !e.at||!e.landing||e.origin===e.destination||
         (admit?!admit(e,back):!['door','passage','stairs','panel'].includes(e.mode))||
         geo.places[e.destination].status!=='measured'||x.rules.locations.trap===e.destination||
         !admit&&Object.values(s.npc).some(n=>n?.place===e.destination&&e.destination!==f.place))continue;
      if(!f.party.every(k=>{
        const m=s.members[k];
        if(!m.known?.includes(token)||!m.known.includes(e.reverse)||!m.seen?.includes(e.destination))return false;
        return [e,back].every(edge=>T.admits({...s,members:{[k]:{...m,place:edge.origin}}},x,edge,k));
      }))continue;
      links.push(token);
      places.add(e.destination);
    }
  }
  return {places:[...places],links};
}
// Apply only after the historical command has been accepted. No placement,
// initiative or arrival writer runs here. A pending walk still owns its
// original cost, route, labels and opportunity decision until it settles.
function promote(s){
  if(T.version()<5||!s.fight)return false;
  const f=s.fight,name=f.board?'spatial':'field',old=f[name];
  if(!old||old.unified||f.board?.continuation||f.turns?.intercept||
     s.pending?.key?.aim?.cell||s.pending?.key?.action==='move')return false;
  const atlas=index(),{geo}=read();
  const legal=at=>atlas.cell(at)?.walkable===true;
  for(const id of f.party){
    const m=s.members[id];
    if(m.status!=='alive')continue;
    if(!legal(m.position)||atlas.cell(m.position).place!==m.place)return false;
    if(f.board&&String(world(f,f.board.units[id]))!==String(m.position))return false;
  }
  // Drop the frozen encounter envelope, including trigger reservations.
  // Gate state, parked allies, remaining enemies and the pit are evaluated
  // afresh in forActor. Preserve spawn anchors and authored combat traits.
  const {blocked,candidates,physical,...traits}=old;
  const area={...traits,...traverse(s,f)};
  if(f.board){
    const code=codec(geo);
    for(const u of Object.values(f.board.units)){
      if(u.dead)continue;
      const at=world(f,u);
      if(!legal(at)||String(code.world(u))!==String(at))return false;
    }
  }else{
    const P=require('./encounter-placement.cjs'),candidate={...f,field:area};
    const map=P.grid(candidate,s,'guardian'),occupied=[];
    for(const [i,hp] of f.hp.entries()){
      if(!hp)continue;
      const at=f.origins?.[i];
      if(!legal(at)||!map.fits(P.pos(at),area.footprint,occupied))return false;
      occupied.push(...map.footprint(P.pos(at),area.footprint));
    }
  }
  f[name]=area;
  return true;
}
function begin(s,f){
  const {geo,world}=read();
  const origin=s.npc['active.'+f.slot]?.at??read().origin;
  const members=f.party.map(k=>s.members[k]);
  const parked=T.actors.find(k=>!f.party.includes(k)&&s.members[k].status==='alive');
  f.spatial=traverse(s,f);
  const {links}=f.spatial,encode=f.spatial.unified?codec(geo).pos:pos;
  if(parked&&s.members[parked].position)f.spatial.parked=encode(s.members[parked].position);
  f.start=Object.fromEntries(f.party.map((k,i)=>[k,encode(members[i].position)]));
  const free=p=>!(f.spatial.unified&&f.spatial.parked&&key(f.spatial.parked)===key(encode(p.at)))&&!p.solid&&!f.spatial.blocked?.some(at=>String(at)===String(p.at))&&!members.some(m=>String(m.position)===String(p.at));
  const landing=geo.places[f.place];
  // A party entering from the opposite side can already occupy the mark.
  // Choose the nearest free square on this landing only in that case.
  const gap=p=>Math.abs(p.at[1]-origin[1])+Math.abs(p.at[2]-origin[2]);
  // Retreat can leave the foe at a doorway. If the re-entering party
  // occupies every cell there, reuse an open witnessed neighbor.
  const spot=landing.cells.filter(free).sort((a,b)=>gap(a)-gap(b))[0]??
    links.filter(k=>world.side(k).origin===f.place).flatMap(k=>geo.places[world.side(k).destination].cells)
      .find(p=>free(p)&&(!f.spatial.parked||key(f.spatial.parked)!==key(encode(p.at))));
  check(spot);
  f.spatial.foe=encode(spot.at);
}
const empty={opaque:true,cover:Infinity};
function mesh(f,addresses){
  const {geo}=read(),{places,links,physical,parked,blocked}=addresses?f.field:f.spatial;
  const area=addresses?f.field:f.spatial,{unified,ctx}=area;
  const atlas=ctx?.atlas??(current()?index():null);
  const address=addresses??(unified?codec(geo):null);
  const encode=address?.pos??pos,decode=address?.world??(p=>world(f,p));
  const band=address?.stride??stride,excluded=new Set((blocked??[]).map(String));
  const data=new Map(),linksByPair=new Map();
  const get=p=>p&&data.get(key(p));
  const cell=(_,p)=>get(p)?.cell;
  const connected=(a,b)=>get(a)?.edges.has(key(b));
  function link(a,b,token){
    if(!get(a)||!get(b))return;
    get(a).edges.set(key(b),copy(b));
    if(token)linksByPair.set(key(a)+'/'+key(b),token);
  }
  for(const place of places)for(const sample of geo.places[place].cells){
    const row=atlas?atlas.cell(sample.at):sample;
    if(atlas&&(!row?.walkable||row.place!==place))continue;
    const p=encode(row.at);
    if(row.solid||!unified&&parked&&key(parked)===key(p)||excluded.has(String(row.at)))continue;
    check(!get(p)&&row.at[2]<band);
    data.set(key(p),{place,row,edges:new Map(),
      cell:{...p,terrain:unified&&row.terrain==='rough'?'rough':'open',block:false,opaque:false,cover:unified?row.cover??0:0}});
  }
  for(const {cell,row} of data.values())for(const n of row.neighbors)link(cell,encode(n));
  for(const token of links){
    const e=atlas?atlas.edge(token):geo.endpoints[token];
    if(e)link(encode(e.at),encode(e.landing),token);
  }
  // A diagonal needs both clear orthogonal routes inside the same room.
  // Neither a door corner nor an unexplored wall is a diagonal shortcut.
  for(const {cell:a,place} of data.values())for(const dx of [-1,1])for(const dy of [-1,1]){
    const dest={q:a.q+dx,r:a.r+dy},u={q:dest.q,r:a.r},v={q:a.q,r:dest.r};
    if([u,v,dest].every(p=>unified?!!get(p):get(p)?.place===place)&&connected(a,u)&&connected(a,v)&&
        connected(u,dest)&&connected(v,dest))link(a,dest);
  }
  const neighbors=p=>[...(get(p)?.edges.values()||[])];
  const layer=p=>unified?decode(p)[0]:Math.floor(p.r/band);
  // Honor surveyed stair spans. A single link without a supplied
  // length uses the same one-square cost as a neighboring threshold.
  function length(a,b){
    const token=linksByPair.get(key(a)+'/'+key(b));
    if(!token)return 5;
    const e=geo.endpoints[token];
    if(atlas)return atlas.edge(token).costFeet;
    return e.stairLengthFeet||Math.abs(e.descentFeet||0)||5;
  }
  // Movement knowledge does not stop a physical ray. Vertical travel
  // distance alone is never proof of a firing line.
  const openings=new Set(),shots=new Map();
  const pair=(a,b)=>key(a)+'/'+key(b);
  for(const token of physical??[]){
    const e=atlas.edge(token);
    if(unified){
      const evidence=require('./unified-combat.cjs').shot(e);
      if(evidence)shots.set(pair(encode(e.at),encode(e.landing)),evidence);
    }
    if(!e.vertical)openings.add(key(encode(e.at))+'/'+key(encode(e.landing)));
  }
  function clear(a,b){
    if(!unified)return connected(a,b)||openings.has(pair(a,b));
    const dx=a.q!==b.q,dy=a.r!==b.r;
    if(dx&&dy){
      const u={q:a.q,r:b.r},v={q:b.q,r:a.r};
      return clear(a,u)&&clear(a,v)&&clear(u,b)&&clear(v,b);
    }
    return openings.has(pair(a,b))||!!get(a)?.row.neighbors.some(n=>key(encode(n))===key(b));
  }
  const unproved=(a,b)=>atlas&&linksByPair.has(key(a)+'/'+key(b))&&
    (layer(a)!==layer(b)||Math.abs(a.q-b.q)+Math.abs(a.r-b.r)!==1);
  const distance=(a,b)=>unified?(shots.get(pair(a,b))?.feet??(layer(a)!==layer(b)?Infinity:
    5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r)))):unproved(a,b)?Infinity:connected(a,b)?length(a,b):layer(a)!==layer(b)?Infinity:
    5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r));
  // Exact integer supercover. A ray crossing a corner cannot cut a wall.
  function ray(a,b){
    if(unified&&shots.has(pair(a,b)))return [shots.get(pair(a,b))];
    if(!unified&&unproved(a,b))return [empty];
    if(!unified&&connected(a,b))return length(a,b)>5?[empty]:[];
    if(layer(a)!==layer(b))return [empty];
    const sight=unified&&get(a)?.place===get(b)?.place&&read().x.content?.nodes[get(a)?.place]?.sight;
    const clearTerrain=sight?sight(decode(a),decode(b)):null;
    if(clearTerrain===false)return [empty];
    const dx=b.q-a.q,dy=b.r-a.r,nx=Math.abs(dx),ny=Math.abs(dy);
    let p=a,i=0,j=0;
    const path=[];
    while(i<nx||j<ny){
      const diff=(2*i+1)*ny-(2*j+1)*nx;
      if(diff<=0)i++;
      if(diff>=0)j++;
      const next={q:a.q+Math.sign(dx)*i,r:a.r+Math.sign(dy)*j};
      if(!clearTerrain&&!clear(p,next))return [empty];
      if((i<nx||j<ny)&&get(next))path.push(cell(null,next));
      p=next;
    }
    return path;
  }
  const cells=[...data.values()].map(row=>row.cell);
  // Choose a room's known entry as a fixed reference for cross-room
  // labels. A same-room label is always relative to the active actor.
  const entries=new Map();
  for(const token of physical??links){
    const edge=geo.endpoints[token];
    if(!entries.has(edge.destination))entries.set(edge.destination,edge.landing);
  }
  function label(a,p){
    const place=get(p).place,here=place===get(a).place;
    const [,x1,y1]=decode(p),[,x0,y0]=here?decode(a):entries.get(place)??decode(p);
    const dx=x1-x0,dy=y1-y0;
    const offset=[dx&&Math.abs(dx)+(dx>0?' south':' north'),dy&&Math.abs(dy)+(dy>0?' west':' east')].filter(Boolean).join(', ');
    if(ctx&&!here&&ctx.known(decode(p),null)===false)return 'threshold';
    return here?offset||'your square':read().x.rules.rooms[place].name+' ('+(offset?offset+' of entry':'entry')+')';
  }
  return {cells,columns:1+Math.max(...cells.map(c=>c.q)),rows:1+Math.max(...cells.map(c=>c.r)),
    ...(ctx?{ctx,paths:(b,id,cost)=>require('./unified-combat.cjs').paths(ctx,encode,decode,b,id,cost)}:{}),
    cell,neighbors,ray,distance,length,label,place:p=>get(p)?.place,token:(a,b)=>linksByPair.get(key(a)+'/'+key(b))};
}
const meshes=new WeakMap();
function graphFor(f){
  const survey=read();
  if(!meshes.has(survey))meshes.set(survey,new WeakMap());
  const caches=meshes.get(survey);
  let graph=caches.get(f.spatial);
  if(!graph){
    graph=mesh(f);
    caches.set(f.spatial,graph);
  }
  return graph;
}
function grid(f,base,s,actor){
  f=forActor(s,f,actor);
  const graph=f.spatial&&graphFor(f);
  const map=graph?Object.assign(Square.connected(base,graph),{place:graph.place,label:graph.label,token:graph.token}):base;
  if(graph?.ctx){
    // Keep terrain available to rays, but enumerate only known squares and
    // first-entry landings as candidates for player actions.
    const known=graph.ctx.known;
    map.offerCells=map.cells.filter(p=>known(world(f,p),null));
  }
  const policy=require('./creature-sight.cjs');
  if(!policy.enabled())return map;
  // Perception does not trace a ray. Only the armor's special sense has
  // a range. A targetable creature also needs a physical line of effect.
  function perceives(b,a,t){
    if(!a||!t||a.dead||t.dead)return false;
    const blind=a.blind||a.blinded||a.solarBlind>b.round;
    return policy.visible(blind?{...a,blind:true}:a,t,{
      blindsight:a.cls==='armor'&&map.distance(a,t)<=60});
  }
  function sight(b,a,t){
    const line=map.sight(b,a,t);
    if(!a?.id||!t?.id||!b.units?.[a.id]||!b.units[t.id])return line;
    return {...line,visible:line.clear&&perceives(b,a,t)};
  }
  return {...map,perceives,sight,ai:(b,id)=>map.ai(b,id,perceives)};
}
// Record only the portion of a planned path the resolver actually committed.
// A reaction may stop movement before the first step, interrupt halfway through,
// or resume an earlier walk. A teleport has no intermediate squares.
function commit(s,f,map,before,cmd){
  const {world:travel}=read(),b=f.board;
  for(const id of f.party){
    const u=b.units[id],start=before.units[id],m=s.members[id];
    if(key(start)===key(u))continue;
    let path;
    if(before.active===id){
      if(before.continuation?.stage==='walk')path=before.continuation.path;
      else if(cmd.aim?.action==='move')path=map.route(before,id,cmd.aim.cell)?.path;
    }
    const end=path?.findIndex(p=>key(p)===key(u))??-1;
    const moved=end>=0?path.slice(0,end+1):[u];
    let previous=start;
    const foe=b.units.guardian;
    for(const p of moved){
      const at=world(f,p),place=map.place(p),token=map.token(previous,p);
      travel.land(s,id,at,E.canSee,{place,token,release:false});if(token)s.crossings++;
      // Pursue the last witnessed square or the far side of a doorway
      // crossed in sight. Never keep tracking a target after line of sight ends.
      if(map.perceives){
        if(foe.hp&&(map.perceives(b,foe,{...u,...copy(p)})||f.spatial.unified&&token&&map.perceives(b,foe,{...u,...copy(previous)})))foe.memory=copy(p);
      }else if(foe.hp&&map.sight(b,foe,{...u,...copy(p)}).visible)foe.memory=copy(p);
      else if(foe.hp&&token&&map.sight(b,foe,{...u,...copy(previous)}).visible)foe.memory=copy(p);
      previous=p;
    }
  }
  // A separated party must not be teleported together on the next field step.
  if(b.result&&s.grouped&&s.members.hero.place!==s.members.ally.place){
    s.grouped=false;
    delete s.following;
  }
}
function label(f,a,p){
  return graphFor(f).label(a,p);
}
module.exports={codec,promote,forActor,world,begin,grid,commit,label,legacyPoint,read,traverse,mesh};
