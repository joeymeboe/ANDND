// Project the reader's party chart and the active observer's marker. No player input,
// travel authority, camera state or persistent map cache lives in this module.
'use strict';
const G=require('./room-geometry43.cjs');
const {file}=require('./reply-limits.cjs');
const ok=x=>{if(!x)throw Error('Observation unavailable')};
const text=(v,n=256)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\0-\x1f\x7f]/.test(v);
const point=q=>Array.isArray(q)&&q.length===3&&q.every(Number.isSafeInteger);
const encode=q=>{ok(point(q));return q.join(',')};
const label=(table,key)=>table&&Object.hasOwn(table,key)&&text(table[key])?table[key]:null;
const unique=a=>{ok(Array.isArray(a)&&a.length===new Set(a).size);return new Set(a)};
const get=(table,key)=>{ok(typeof key==='string'&&Object.hasOwn(table,key));return table[key]};
function heading(vector){
  if(vector==null)return null;
  ok(Array.isArray(vector)&&vector.length===2&&vector.every(n=>Number.isInteger(n)&&Math.abs(n)<=1));
  const [x,y]=vector;
  ok(x||y);
  // In the supplied page frame west is down and north points left.
  return (Math.atan2(-y,-x)*180/Math.PI+360)%360;
}
function bind(dm,pin){
  ok(dm&&typeof dm.observe==='function'&&typeof dm.head==='function'&&pin===G.full);
  const map=dm.geometry?.()??require('./dm-house-crossings43.cjs').floorPlan(G.load(pin)),kinds=G.directions(pin);
  const atlas=new Map();
  for(const [id,p] of Object.entries(map.places)){
    for(const c of p.cells)atlas.set(encode(c.at),{id,c,floor:p.floor});
  }
  function project(state,stamp,room){
    const {play,head,actor,revision}=stamp;
    ok(text(play,128)&&text(head,128)&&['hero','ally'].includes(actor)&&
      Number.isSafeInteger(revision)&&revision>=0&&dm.head(state)===head);
    const o=dm.observe(state,'party');
    ok(o.edition===map.edition&&o.play===play&&o.actor===actor&&o.head===head);
    if(state.play?.play!=null)ok(state.play.play===play);
    if(state.play?.actor!=null)ok(state.play.actor===actor);
    if(state.play?.revision!=null)ok(state.play.revision===revision);
    for(const k of ['combat','concluded','paused','pending'])ok(typeof o[k]==='boolean');
    if(o.concluded)return null;
    const view=typeof dm.view==='function'?dm.view(state):null;
    if(view)ok(view.actor===actor&&view.head===head&&Array.isArray(view.actions));
    const active=get(map.places,o.place);
    ok(active.floor===o.floor&&active.status!=='excluded');
    const visited=unique(o.visited),known=unique(o.known),seenCells=unique(o.cells.map(encode));
    ok(visited.has(o.place));
    const names=new Map(),frames=new Map();
    for(const id of visited){
      const p=get(map.places,id);
      ok(p.status!=='excluded');
      const name=label(o.trail?.visits,id);
      if(name)names.set(id,name);
    }
    const silenced=o.pending&&!o.combat||o.paused;
    const offers=new Map(),ids=new Set();
    ok(Array.isArray(o.exits));
    for(const {token,id,path} of silenced?[]:o.exits){
      const e=get(map.endpoints,token);
      ok(e.origin===o.place&&e.status!=='held'&&!offers.has(token)&&text(id,128)&&!ids.has(id));
      if(view)ok(view.actions.filter(a=>a.id===id).length===1);
      const name=label(o.trail?.exits,token);
      if(name&&view)ok(view.actions.find(a=>a.id===id).label===name);
      offers.set(token,{id,name,path});ids.add(id);
    }
    const current=names.get(o.place)??'Current location';
    // The reader supplies a deduplicated history. Never reconstruct someone
    // else's visits or use the source catalog for a missing label.
    const history=[...names].filter(([id])=>id!==o.place);
    const trail={visits:[...history.slice(-4).map(([,n])=>n),current],
      exits:[...offers.values()].flatMap(x=>x.name?[x.name]:[])};
    ok(trail.exits.length<=64);
    for(const token of known)ok(visited.has(get(map.endpoints,token).origin));
    for(const key of seenCells){
      const s=atlas.get(key);
      ok(s&&visited.has(s.id));
      if(!frames.has(s.floor)){
        const id=frames.size+1;
        frames.set(s.floor,{base:s.c.at,row:{id,name:'Level '+String.fromCharCode(64+id),cells:[],links:[]}});
      }
      const row=frames.get(s.floor).row;
      row.cells.push({...local(s.floor,s.c.at),...(s.c.solid?{wall:true}:{})});
    }
    function local(floor,q){
      const {base}=frames.get(floor);
      ok(q[0]===base[0]);
      // Normalize to the first witnessed square per floor. Never disclose
      // native coordinates, absolute layer IDs or the unseen map extent.
      return {q:base[2]-q[2]+1,r:q[1]-base[1]+1};
    }
    const position=o.position;
    if(position!=null){
      const spot=atlas.get(encode(position));
      ok(spot&&spot.id===o.place&&!spot.c.solid);
    }
    if(position==null||!seenCells.has(encode(position))||!names.has(o.place))
      return {revision,chart:null,trail};
    const here=frames.get(active.floor).row;
    if(frames.size>1){
      const same=[],other=[];
      for(const [id,name] of history){
        const floor=map.places[id].floor;
        if(frames.has(floor))(floor===active.floor?same:other).push(name);
      }
      if(other.length)trail.byFloor={here:[...same.slice(-63),current],other:other.slice(-64)};
    }
    let passive=0;
    const surface=room??{};
    if(!silenced){
      surface.actor=local(o.floor,position);
      surface.cells=[...seenCells].map(key=>atlas.get(key)).filter(s=>s.id===o.place)
        .map(s=>({...local(o.floor,s.c.at),...(s.c.solid?{wall:true}:{})}));
      surface.portals=[];
    }
    function preview(route,marker,at){
      // Only the DM can supply a movement path. An absent or partial path
      // never licenses drawing an unseen step or substituting our own BFS.
      if(!surface.portals)return;
      if(route==null&&encode(position)===encode(at))route=[position];
      if(!Array.isArray(route)||!route.length||route.length>surface.cells.length)return;
      if(route.some(q=>!point(q))||encode(route[0])!==encode(position)||encode(route.at(-1))!==encode(at))return;
      const used=new Set();
      for(const [n,q] of route.entries()){
        const key=encode(q),seat=atlas.get(key);
        if(!seenCells.has(key)||seat?.id!==o.place||seat.c.solid||used.has(key))return;
        if(n&&!seat.c.neighbors.some(b=>encode(b)===encode(route[n-1])))return;
        used.add(key);
      }
      const {q,r,id,label,kind}=marker;
      surface.portals.push({q,r,id,label,kind,steps:route.slice(1).map(q=>local(o.floor,q))});
      return true;
    }
    for(const token of known){
      const e=map.endpoints[token],p=map.places[e.origin];
      if(!e.at||!seenCells.has(encode(e.at))||!names.has(e.origin))continue;
      const floor=frames.get(p.floor).row,offer=offers.get(token);
      const activeLink=offer&&offer.name&&e.origin===o.place&&floor===here;
      // A companion can point out an opening, never grant a crossing.
      // Keep the inert marker entirely separate from offers and portals.
      if(!activeLink&&!o.witnessed?.includes(token)&&(here===floor||!known.has(e.reverse)||!kinds[token]))continue;
      const marker={...local(p.floor,e.at),kind:kinds[token]??'door',
        ...(activeLink?{id:offer.id,label:offer.name}:{id:++passive,passive:true})};
      if(e.landing&&known.has(e.reverse)&&names.has(e.destination)&&seenCells.has(encode(e.landing))){
        const dest=frames.get(map.places[e.destination].floor).row;
        if(dest!==floor)marker.to=dest.id;
      }
      if(!activeLink||preview(offer.path,marker,e.at))floor.links.push(marker);
    }
    const activeMarker={...local(active.floor,position),name:text(view?.name,128)?view.name:
      actor==='hero'?'Hero':'Companion',facing:heading(o.facing)};
    const chart={revision,floor:here.id,active:activeMarker,floors:[...frames.values()].map(f=>f.row)};
    const peer=o.witnessed&&state.play?.members?.[actor==='hero'?'ally':'hero'];
    const memory=peer?[...frames].flatMap(([id,{base}])=>
      require('./connected-floors.cjs').companionFloor(o,peer,id,base)):[];
    return {revision,chart,trail,...(memory.length?{memory}:{})};
  }
  // Reject with a constant error. No source or untrusted action text escapes.
  function present(state,stamp){
    try{return project(state,stamp)}catch{throw Error('Observation unavailable')}
  }
  function room(state,stamp,width,orbit=false,limits=file){
    try{
      ok(width===320||width===390);
      const input={width};
      const chart=project(state,stamp,input);
      let frame=null;
      if(input.portals?.length||(orbit===true&&input.portals&&input.cells?.length)){
        const surface=require('./room-surface43.cjs');
        frame=surface.frame(input,orbit,limits);
      }
      const output={head:stamp.head,actor:stamp.actor,frame,chart};
      if(frame?.orbit&&Buffer.byteLength(JSON.stringify(output))>limits.house)delete frame.orbit;
      if(Buffer.byteLength(JSON.stringify(output))>limits.house)output.frame=null;
      return output;
    }catch{throw Error('Observation unavailable')}
  }
  return Object.freeze({present,room});
}
// Compatibility adapter for session-desktop40. The host has already checked
// the store record. Repeat the reader/head/actor binding for the visual.
function open(dm){
  const api=bind(dm,G.full),source=dm.revision;
  ok(text(source,128));
  const revision=G.hash(JSON.stringify(['room.house.43',source,G.full]));
  let rooms;
  // An approved one-stride transition uses the existing worker's
  // speculative passage batch. This path is a rendering endpoint only:
  // never extend the walk graph or expose an unverified destination.
  function staged(frame,session){
    const f=frame?.floor,w=frame?.walk,p=frame?.orbit?.points;
    if(!f||!w||!p||!frame.actors.length||session.encounter)return frame;
    const origin=p[frame.actors[0]],passages=[...(f.passages??[])];
    for(const a of session.actions){
      if(!a.threshold||a.atSite===false||a.verb!=='go'||a.carry||a.rollers)continue;
      if(!frame.portals.some(o=>o.choice===a.id&&o.available&&String(p[o.at])===String(origin)))continue;
      const end=origin.map((n,i)=>n+a.threshold.delta[i]);
      const cell=end.map((n,i)=>i===2?n:n-.5+(f.offset[i]||0));
      if(!cell.every(Number.isInteger)||w.routes.some(r=>String(p[r.path.at(-1)])===String(end))||
         passages.some(r=>r.id===a.id||String(r.path[0])===String(cell)))continue;
      passages.push({id:a.id,path:[cell],threshold:true});
    }
    return passages.length===(f.passages?.length??0)?frame:{...frame,floor:{...f,passages}};
  }
  // Older boards bypass encounter-projection. Give the negotiated
  // client a read-only quote through the same current-view boundary.
  // Keep turn data out of the cached chart, mesh and all legacy frames.
  function quoteTurn(state,house,view){
    const s=state.play;
    // The negotiated connected view passes here on both desktop and the
    // offline vector path. Never put a companion's choices on the wire.
    if(dm.revision===source&&!view.paused&&!view.outcome&&view.revision===s.revision&&
        view.actor===s.actor&&house.actor===s.actor&&house.chart?.revision===s.revision&&
        house.head===dm.head(state)){
      if(!view.together)try{
        const report=dm.sight?.(state,true);
        if(report)view.sight=report;
      }catch{/* Keep the primary observer. */}
      if(view.encounter&&s.fight?.board)try{
        const contact=require('./encounter-projection.cjs').contact(s);
        if(contact)view.contact=contact;
      }catch{/* The ordinary tactical view remains authoritative. */}
    }
    if(!s.fight||s.fight.field||!dm.boardTurn||dm.revision!==source||
       !view.encounter||view.pending||view.paused||view.outcome||view.aiming||view.rollPrompt||
       view.revision!==s.revision||view.actor!==s.actor||house.actor!==s.actor||
       house.head!==dm.head(state)||house.chart?.revision!==s.revision)return;
    const turn=dm.boardTurn(state);
    if(turn&&turn.actor===s.actor&&view.actions.some(a=>a.verb==='tactic'&&a.id===turn.end))
      view.turn={revision:s.revision,...turn};
  }
  function furnished(state,house,session,width,orbit,prepare){
    if(dm.revision!==source||!house.chart||session.paused||session.outcome)return null;
    // A restored confirmation has no previous canvas. Project the current
    // measured room with its own confirm/cancel actions, never the old offers.
    if(session.pending&&!session.encounter&&
       (session.actions.length!==2||!['confirm','cancel'].every(verb=>session.actions.some(a=>a.verb===verb))))return null;
    if(orbit===2)quoteTurn(state,house,session);
    const join=dm.exterior?.(state);
    if(join)return staged(require('./shared-world/projection.cjs').frontage(dm,state,session,width,join),session);
    if(state.play.members[state.play.actor].ambient)
      return staged(require('./shared-world/projection.cjs').project(dm,state,session,width),session);
    rooms??=require('./mapmaking/v2/release/host.cjs').open(dm);
    // The authenticated desktop transport selects 2 for the negotiated
    // floor client. Old boolean callers retain the original projection.
    // The physical room reader compares only source action fields. Bind
    // the extra frontage fields to the same fresh decision before display.
    const exit=session.actions.find(a=>a.passageKey&&a.verb==='go');
    let observation=session;
    if(exit){
      const source=dm.view(state).actions.find(a=>a.id===exit.id);
      ok(source&&source.passageKey===exit.passageKey&&source.atSite===exit.atSite&&
        JSON.stringify(source.threshold)===JSON.stringify(exit.threshold));
      observation={...session,actions:session.actions.map(({threshold,atSite,passageKey,...a})=>a)};
    }
    let frame=rooms.frame(state,house,observation,width,orbit===true||orbit===2,orbit===2,prepare);
    if(frame?.floor){
      if(exit&&frame.orbit&&!frame.portals.some(p=>p.choice===exit.id)){
        const token=dm.scene(state).actions.find(a=>a.id===exit.id)?.target;
        const at=dm.geometry().endpoints[token]?.at;
        const m=state.play.members[state.play.actor].position;
        const origin=frame.orbit.points[frame.actors[0]];
        if(at&&m&&origin){
          const point=frame.orbit.points.findIndex(p=>p[0]===origin[0]+m[2]-at[2]&&p[1]===origin[1]+at[1]-m[1]&&p[2]===origin[2]);
          if(point>=0)frame={...frame,portals:[...frame.portals,{at:point,point,choice:exit.id,
            available:true,label:exit.label,steps:[]}]};
        }
      }
      frame.worldId=dm.revision;
      frame.floorId=frame.floor.key;
    }
    return orbit===2?staged(require('./room-walk.cjs').displayed(frame),session):frame;
  }
  function present(state,options={},limits=file){
    try{
      ok(dm.revision===source);
      const head=dm.head(state),s=state.play;
      const stamp={play:s.play,actor:s.actor,head,revision:s.revision};
      for(const k of ['play','actor','head','revision'])if(Object.hasOwn(options,k))ok(stamp[k]===options[k]);
      return api.room(state,stamp,options.width??320,options.orbit===true,limits);
    }catch{throw Error('Observation unavailable')}
  }
  function stride(state,view){
    if(dm.revision!==source)return null;
    const {play,actor,revision}=state.play,stamp={play,actor,revision,head:view.head};
    if(state.play.members[state.play.actor].ambient)
      return require('./shared-world/projection.cjs').project(dm,state,view,null,true);
    if(!api.present(state,stamp)?.chart)return null;
    rooms??=require('./mapmaking/v2/release/host.cjs').open(dm);
    return rooms.stride(state,stamp,view);
  }
  // Build only the scout's current, approved visible mesh. It has no tap
  // bindings, step authority, session token, discovery grant or survey IDs.
  // The existing floor projection supplies the receiving coordinate system.
  return Object.freeze({present,revision,furnished,stride,quoteTurn});
}
// Assemble a second approved mesh only after the full frame passes.
// Never add a portal, touch target or command from the secondary source.
function sight(dm,state,floor,lookup){
    const shared=dm.sight?.(state);
    if(!shared)return;
    const {o,actions}=shared,{head,play,actor,place,position}=o,s=state.play;
    ok(head===dm.head(state)&&play===s.play&&actor!==s.actor&&place===s.members[actor].place);
    const F=require('./connected-floors.cjs'),point=F.combatPoints(s,floor)(position);
    if(!point)return;
    const deck=point[2]===0?null:floor.levels?.find(l=>!l.preview&&l.offset[2]===point[2]);
    if(point[2]&&!deck)return;
    const local=point.slice(0,2).map((n,i)=>n-(deck?.offset[i]??0));
    if(!(deck??floor).cells.some(p=>p[0]+.5===local[0]&&p[1]+.5===local[1]))return;
    const row=lookup(place);
    const view={actor,head,actions},scene={...o,actions,at:{[actor]:place},positions:{[actor]:position}};
    const here=dm.geometry().places[place].cells.find(c=>encode(c.at)===encode(position));
    ok(here&&!here.solid);
    const observer={head:()=>head,observe:()=>o,view:()=>view,scene:()=>scene,
      walkGraph:()=>({cells:[here],manual:true,pairs:new Map(),occupied:null})};
    const request={dm:observer,state:{...state,play:{...s,actor}},stamp:{play,actor,head,revision:s.revision},
      ...row,canSee:require('./dm-house-events43.cjs').canSee,walk:true};
    const frame=require('./mapmaking/v2/runtime/projection.cjs').project(request);
    ok(frame&&frame.actors.length===1&&dm.head(state)===head);
    const orbit=require('./room-orbit-furnished.cjs').scene(frame.visible,[frame.anchors[frame.actors[0]]]);
    const offset=local.map((v,i)=>v-orbit.points[0][i]);
    ok(offset.every(Number.isSafeInteger));
    return {orbit,offset,...(deck?{floor:deck.key}:{})};
}
module.exports={bind,open,sight};
