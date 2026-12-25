'use strict';
// Desktop only. Topology, discovery, physical state and occupancy are
// independent. Only a confirmed local step can change a traveler's mask.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('./rules-expansion/record.cjs');
const geometry=require('./room-geometry43.cjs');
const actors=['hero','ally'];
const other=k=>k==='hero'?'ally':'hero';
const include=(a,v)=>{if(!a.some(x=>eq(x,v)))a.push(v)};
const here=(s,p)=>actors.filter(k=>s.members[k].status==='alive'&&s.members[k].place===p);
const movers=s=>s.grouped?[s.actor,other(s.actor)]:[s.actor];
// Original grouped histories moved through doors but left the other
// miniature still within a room. Only an explicit follow choice opts in.
const following=s=>s.grouped&&s.following===true;
const hidden=mode=>['spring','hidden','access','latch'].includes(mode);
const local=(s,k)=>s.members[k].place;
function discover(s,k,edge){include(s.members[k].discoveries,edge)}
function opening(s,route){
  return s.doors[route]??{open:false,supported:false,lever:null};
}
function admits(s,x,edge,k){
  const m=s.members[k],g=x.rules.gates[edge.route],d=opening(s,edge.route);
  if(!m||m.status!=='alive'||m.place!==edge.origin||!g)return false;
  if(g.requires&&!s.journey?.flags?.[g.requires])return false;
  if(hidden(g.mode)&&!m.discoveries.includes(edge.route))return false;
  switch(g.mode){
    case 'free':return true;
    case 'spring':return d.open&&d.supported&&s.support===edge.route;
    case 'access':return d.open&&!!s.enabled.length;
    case 'contact':return !!s.cleared.copy;
    case 'guard':return d.open&&!!s.cleared.spirit;
    // These are ordinary endpoints. The actual hazard is an intermediate
    // square reviewed by World, never a second trap at the far threshold.
    case 'trap':return !m.fallen;
    case 'hidden':case 'lock':case 'slab':case 'lift':case 'latch':return d.open;
    default:return false;
  }
}
// One writer for the durable position. Walking, validated tactical
// advances and explicit relocation effects share facing and placement.
function locate(member,place,at,heading){
  const a=member.position;
  if(heading===undefined){
    const dx=at&&a?at[1]-a[1]:0,dy=at&&a?at[2]-a[2]:0;
    heading=at&&a&&at[0]===a[0]&&Math.abs(dx)+Math.abs(dy)===1?[dx,dy]:null;
  }
  member.facing=heading;member.position=at;member.place=place;
}
function bind(x,geo){
  const {inventory:i,rules}=x;
  check(i.edition===geo.edition&&i.revision===geo.revision&&i.scene===geo.scene);
  const byPlace={},cells={},sides=geo.endpoints;
  for(const [key,p] of Object.entries(i.places)){
    const r=geo.places[key];
    check(r.source===p.place&&p.floor===r.floor&&p.frame===r.frame);
    byPlace[key]=[];
    cells[key]=new Map(r.cells.filter(c=>!c.solid).map(c=>[c.at.join(','),c]));
  }
  check(Object.keys(sides).length===Object.keys(i.endpoints).length);
  for(const [token,e] of Object.entries(i.endpoints)){
    const a=sides[token],rule=rules.gates[e.route];
    check(a&&rule&&['origin','destination','route','reverse'].every(k=>a[k]===e[k]));
    check(a.source===rule.source&&a.mode===i.routes[e.route].mode);
    check(!a.permissions.length&&i.places[e.origin].traversable&&i.places[e.destination].traversable);
    byPlace[e.origin].push(token);
  }
  const Route=require('./unified-route.cjs'),space=require('./continuous-space.cjs').index(geo);
  // Historical surveys use source order to settle equal-cost ties.
  const sourceOrder=surveyVersion<5;
  const routeTrees=new Map();
  function path(from,to,block){
    if(!from||!to)return !from&&!to?[]:null;
    if(x.content?.nodes[space.cell(from)?.place]){
      // The expanded Village has reciprocal level edges and named exits.
      // Reuse the same reverse tree on successive approaches. No endpoint
      // is entered here, and occupancy is part of every cache key.
      const reverse=!!x.content.nodes[space.cell(from).place].env.land?.tiles;
      const root=reverse?to:from;
      const key=String(root)+'/'+String(block);
      if(!routeTrees.has(key)){
        const tree=Route.query(space,{from:root,allow:()=>false,sourceOrder,occupied:at=>eq(at,block)});
        routeTrees.set(key,tree);
        if(routeTrees.size>8)routeTrees.delete(routeTrees.keys().next().value);
      }
      const steps=routeTrees.get(key).route(reverse?from:to);
      if(reverse)return steps?[to,...steps.map(step=>step.at)].reverse():null;
      return steps?[from,...steps.map(step=>step.at)]:null;
    }
    const route=Route.query(space,{from,to,allow:()=>false,sourceOrder,
      occupied:at=>eq(at,block),terrain:at=>space.cell(at).costFeet??5});
    return route.reason?null:[from,...route.path.map(p=>p.at)];
  }
  function plan(s,token,extra=[]){
    if(s.pending||s.ending||s.fight||s.withdrawn)return null;
    const edge=sides[token],who=movers(s);
    if(!edge||edge.status==='held'||!who.every(k=>admits(s,x,edge,k)))return null;
    const from=edge.origin,to=edge.destination;
    if(who.some(k=>s.members[k].fallen))return null;
    if(who.length>1&&edge.at&&eq(...who.map(k=>s.members[k].position))&&
       !(following(s)&&cells[from].size===1))return null;
    if(to===i.entry&&s.resolution&&who.some(k=>s.members[k].bound))return null;
    const stand=actors.find(k=>!who.includes(k)&&s.members[k].status==='alive');
    const position=stand&&s.members[stand].position;
    const occupied=extra.concat(position?[position]:[]);
    const named=to===i.entry&&edge.status==='named'&&!edge.landing;
    if(named&&who.length>1&&!following(s))return null;
    // A named exterior has no grid. In a one-cell space the party can
    // stand abreast on its sole landing without inventing another square.
    let seats=named?who.map(()=>null):geometry.arrival(edge,{grouped:s.grouped,occupied});
    if(!seats&&following(s)&&cells[to].size===1&&edge.landing&&
       !occupied.some(v=>eq(v,edge.landing)))seats=[edge.landing,edge.landing];
    if(!seats)return null;
    // Stay can leave a companion standing on the only exit. A traveler
    // may pass a parked ally on a door approach, never end on their tile.
    const paths=who.map(k=>path(s.members[k].position,edge.at,position)??
      (stand&&s.parked===stand&&s.members[stand].place===from?
        path(s.members[k].position,edge.at,null):null));
    if(paths.some(q=>q===null))return null;
    // No travel distance is assigned to a named step.
    return {token,from,to,who,paths,seats,charge:1};
  }
  function notice(s,k,canSee){
    const m=s.members[k],p=m.place;
    include(m.visited,p);
    if(!canSee)return;
    include(m.seen,p);
    if(m.position)include(m.cells,m.position);
    for(const token of byPlace[p]){
      const e=sides[token],g=rules.gates[e.route];
      if(hidden(g.mode)&&!m.discoveries.includes(e.route))continue;
      if(e.at&&(!m.position||!eq(m.position,e.at)))continue;
      include(m.known,token);
    }
  }
  function leaveImages(s,k){
    const left=v=>v.caster===k&&(v.id==='dancing-lights'||v.id==='silent-image')&&v.place!==s.members[k].place;
    if(s.senses?.some(left)){
      s.senses=s.senses.filter(v=>!left(v));
      if(!s.senses.length)delete s.senses;
    }
  }
  function seat(s,safe){
    const m=s.members[s.actor],buddy=s.members[other(s.actor)];
    if(!m.position)return m.place===i.entry?null:undefined;
    const room=cells[m.place],near=room.get(m.position.join(','))?.neighbors.filter(safe);
    if(!near?.length)return room.size===1?m.position:undefined;
    const previous=near.find(p=>eq(p,buddy.position));
    const witnessed=near.filter(p=>m.cells.some(v=>eq(v,p)));
    return previous??witnessed[0]??near[0];
  }
  function join(s,safe,canSee){
    const k=s.actor,w=other(k),m=s.members[k],buddy=s.members[w],point=seat(s,safe);
    check(point!==undefined&&buddy.status==='alive');
    if(buddy.place!==m.place)buddy.last=null;
    locate(buddy,m.place,point,m.facing);
    leaveImages(s,w);
    s.grouped=true;s.following=true;
    notice(s,w,canSee(s,w));notice(s,k,canSee(s,k));
    if(point&&canSee(s,k))include(m.cells,point);
    if(m.position&&canSee(s,w))include(buddy.cells,m.position);
  }
  const trails=(s,opts)=>following(s)||s.grouped&&opts?.crossing;
  function steps(s,opts){
    const from=s.members[s.actor].position,buddy=other(s.actor),partner=s.members[buddy];
    if(!from||s.pending||s.ending||s.fight||s.withdrawn)return [];
    return Route.steps(space,{from,allow:()=>false,sourceOrder,
      occupied:v=>!trails(s,opts)&&!(opts?.passParked&&s.parked===buddy)&&partner.status==='alive'&&eq(v,partner.position)})
      .map(step=>step.at);
  }
  // Materialize one landing for every participant. Tactical callers
  // validate budgets and reactions before submitting their landing.
  function land(s,k,at,canSee,{token,place,release=true,observe=true}={}){
    const m=s.members[k],edge=token&&sides[token],dest=place??space.cell(at)?.place;
    check(dest&&(!token||edge&&edge.destination===dest&&(eq(edge.landing,at)||edge.alternatives?.some(v=>eq(v,at)))));
    if(!edge&&dest!==m.place)m.last=null;
    if(x.content?.nodes[dest])m.ambient=true;
    else if(m.ambient)delete m.ambient;
    locate(m,dest,at);
    if(edge){
      if(release)leaveImages(s,k);
      include(m.known,token);
      if(edge.reverse)include(m.known,edge.reverse);
      m.last=edge.reverse??null;
      m.steps++;
    }
    if(observe)notice(s,k,canSee(s,k));
  }
  // Journal decisions name either a square or a physical connection.
  // Resolve them into ordered landing sets before updating positions.
  function advance(s,intent,canSee,hooks={}){
    const actor=s.actor,token=intent.token;
    const entry=token?plan(s,token,hooks.occupied):null;
    check(!token||entry);
    if(entry&&hooks.start?.(entry)===false)return null;
    function commitPath(points,opts,incident){
      const lead=s.actor,partner=other(lead);
      let reached=0;
      for(const at of points){
        const from=s.members[lead].position;
        if(!steps(s,opts).some(q=>eq(q,at))){check(entry);break}
        land(s,lead,at,canSee,{observe:false});
        if(trails(s,opts)){
          check(s.members[partner].status==='alive');
          land(s,partner,from,canSee);
        }
        notice(s,lead,canSee(s,lead));
        reached++;
        if(incident?.(at))return -1;
      }
      return reached;
    }
    if(entry&&sourceOrder){
      // Earlier records folded an interrupted approach into one decision.
      // Recover the first witness's exact prefix through the same writer.
      const witness=inside=>{
        const hit=entry.paths.map((line,i)=>({line,lead:entry.who[i],at:line.findIndex(inside)}))
          .filter(h=>h.at>=0).sort((a,b)=>a.at-b.at)[0];
        if(!hit?.at)return false;
        s.actor=hit.lead;
        try{return commitPath(hit.line.slice(1,hit.at+1))>0}
        finally{s.actor=actor}
      };
      if(hooks.witnessed?.(entry.paths.flat(),witness))return null;
    }else{
      if(entry&&entry.paths[0].length&&hooks.incident?.(entry.paths[0][0]))return null;
      const points=entry?entry.paths[0].slice(1):[intent.at];
      if(commitPath(points,entry?{crossing:true,passParked:true}:intent,hooks.incident)!==points.length)return null;
    }
    if(!entry)return {who:[actor],seats:[intent.at]};
    hooks.gate?.(entry);
    const fresh=plan(s,token,hooks.occupied);
    if(!fresh||!eq(fresh.seats,entry.seats))return null;
    const edge=sides[token];
    for(const [i,k] of fresh.who.entries()){
      const m=s.members[k];
      if(canSee(s,k))for(const spot of fresh.paths[i])include(m.cells,spot);
      if(edge.at&&(i||sourceOrder))locate(m,fresh.from,edge.at);
      land(s,k,fresh.seats[i],canSee,{token,place:fresh.to,observe:false});
    }
    for(const k of fresh.who)notice(s,k,canSee(s,k));
    s.crossings+=fresh.charge;
    return fresh;
  }
  // Complete the already admitted exterior crossing on its surveyed street.
  // Old histories retain the named seat until a new, explicit journey.
  function depart(s,token,canSee,rows,who){
    const j=x.content.joins[token];
    check(j&&!s.fight&&s.ending!=='Defeat');
    const travelers=who??[s.actor,other(s.actor)].filter(k=>s.members[k].status==='alive');
    check(travelers.every(k=>s.members[k].place===i.entry&&!s.members[k].bound));
    s.journey??=structuredClone(x.content.initial);
    check(s.journey.revision===x.content.identity);
    if(s.ending){
      s.journey.outcome=s.ending;s.ending=null;
      if(s.world.returning){s.journey.returnRound=s.world.round;s.journey.returnQueue=s.world.due;delete s.world.due;s.world.returning=false}
    }
    const occupied=here(s,j.place).map(k=>s.members[k].position);
    const seats=[j.at,...j.seats].filter(at=>!occupied.some(p=>eq(p,at)));
    check(seats.length>=travelers.length);
    for(const [n,k] of travelers.entries()){
      const m=s.members[k];
      delete m.emerged;
      land(s,k,seats[n],canSee,{place:j.place,observe:false});
      m.last=j.key;include(m.known,j.key);
      notice(s,k,canSee(s,k));
    }
    require('./dm-house-events43.cjs').effect(rows,'arrival',s.actor,travelers,'You reach '+rules.rooms[j.place].name+'.');
  }
  return {depart,plan,advance,steps,land,notice,seat,join,at:p=>byPlace[p].slice(),side:t=>sides[t]};
}
// Conditions for operating a physical gate. Preview and cancel run none
// of these changes. Actions are rebuilt from the current side on commit.
function operations(s,x,token,canSee,trained){
  const e=x.inventory.endpoints[token];
  if(!e||s.pending||s.ending||s.fight||s.withdrawn)return [];
  const k=s.actor,m=s.members[k],p=m.place;
  if(p!==e.origin||m.status!=='alive')return [];
  const r=e.route,g=x.rules.gates[r],d=opening(s,r),front=p===g.fromSide,seen=m.discoveries.includes(r);
  const all=here(s,p),choices=[];
  const push=(op,label,skill='',dc=0)=>{
    if(skill&&m.attempts.includes(op+'.'+r))return;
    choices.push({op,token,label,skill,dc});
  };
  if(g.mode==='free'||!canSee(s,k))return choices;
  if(hidden(g.mode)&&!seen){
    if(d.open){
      // Only an already open passage can be observed without the search.
      // Looking through it is a personal act. It grants no prior evidence.
      push('observe','Examine the open passage');
    }else if(g.mode==='access'){
      if(front&&s.enabled.length)push('search',g.search);
    }else if(g.mode!=='latch'||front){
      push('search',front?g.search:'Search this wall',g.skill,g.dc);
    }
    return choices;
  }
  if(hidden(g.mode)&&seen&&all.some(id=>!s.members[id].discoveries.includes(r)&&canSee(s,id)))
    push('show','Point out the opening');
  switch(g.mode){
    case 'spring':
      if(!front)break;
      if(!d.supported){
        if(d.lever!==k)push('pull',g.operate);
        if(d.lever===k&&!s.support)push('support','Brace with the chair and verify');
      }else if(s.support===r&&!here(s,g.toSide).length)push('release','Remove the support');
      break;
    case 'contact':if(!s.cleared.copy)push('contact',g.operate);break;
    case 'guard':if(!d.open)push('guard',g.operate);break;
    case 'hidden':case 'latch':case 'access':
      if(!d.open&&(front||g.mode==='hidden')&&(g.mode!=='access'||s.enabled.length))
        push('open',front?g.operate:'Open the panel');break;
    case 'lock':
      if(!d.open&&front){
        if(s.owners.key===k)push('key',g.operate);
        const slot=require('./session-powers43.cjs').knockSlot(s,k);
        if(slot)push('knock','Cast Knock · Lock · Slot '+slot+' · Loud');
        if(trained(s,k))push('pick','Pick the lock',g.skill,g.dc);
      }
      break;
    case 'slab':if(!d.open)push('force',g.operate,g.skill,g.dc);break;
    case 'lift':
      if(!front)push(d.open?'lower':'raise',d.open?'Lower the bars':'Raise the bars');
      if(!d.open)push('force',g.operate,g.skill,g.dc);
      break;
  }
  return choices;
}
function apply(s,x,action,canSee,trained,test){
  const {token,op}=action;
  const chosen=operations(s,x,token,canSee,trained).find(v=>v.op===op);
  check(chosen);
  const e=x.inventory.endpoints[token],r=e.route,g=x.rules.gates[r],k=s.actor;
  const viewers=here(s,e.origin).filter(w=>canSee(s,w));
  if(chosen.skill){
    s.members[k].attempts.push(op+'.'+r);
    if(!test(k,chosen.skill,chosen.dc,op))return {success:false,who:[k],op};
  }
  const d=s.doors[r]??=opening(s,r);
  let who=viewers;
  switch(op){
    case 'observe':case 'search':
      who=[k];discover(s,k,r);break;
    case 'show':
      for(const v of viewers)discover(s,v,r);
      break;
    case 'pull':d.lever=k;break;
    case 'support':
      check(g.mode==='spring'&&d.lever===k&&!s.support);
      d.lever=null;d.open=true;d.supported=true;s.support=r;break;
    case 'release':
      check(!here(s,g.toSide).length&&s.support===r);
      d.open=false;d.supported=false;d.lever=null;s.support=null;break;
    case 'signs':case 'contact':break;
    case 'lower':d.open=false;break;
    default:
      d.open=true;
      if(hidden(g.mode))for(const v of viewers)discover(s,v,r);
  }
  return {op,who,success:true,edge:r};
}
function releaseLever(s){
  for(const d of Object.values(s.doors))d.lever=null;
}
// The original survey sampled around loose storage clutter. Both flanks
// of the middle square are inside the open floor, unlike the south alcove.
// Append links to preserve the ordering of existing exits and neighbors.
// Replay is synchronous. Never let a historical survey leak into live turns.
let surveyVersion=6;
function withSurvey(version,run){
  check(version===1||version===2||version===3||version===4||version===5||version===6);
  const prior=surveyVersion;
  try{surveyVersion=version;return run()}finally{surveyVersion=prior}
}
function storage(raw){
  if(surveyVersion===1)return raw;
  const id='h6a735825d26f76a', room=raw.places[id];
  if(!room||room.cells.some(c=>String(c.at)==='4,0,6'))return raw;
  const cells=room.cells.map(c=>({...c,neighbors:c.neighbors.slice()}));
  for(const x of [0,2]){
    const at=[4,x,6], near=cells.filter(c=>!c.solid&&Math.abs(c.at[1]-x)+Math.abs(c.at[2]-6)===1);
    const ends=near.filter(c=>c.at[1]===x);
    check(ends.length===2&&near.length===3);
    const center=ends[0].center.map((v,i)=>(v+ends[1].center[i])/2);
    cells.push({at,center,solid:false,neighbors:near.map(c=>c.at)});
    for(const c of near)c.neighbors.push(at);
  }
  return {...raw,places:{...raw.places,[id]:{...room,cells}}};
}
// Survey 3. Approvals are SHA-256([place source, world cell]) on the
// pinned atlas. Never infer walkability from a rectangle or a changed pack.
// All reviewed additions fit the shell and have clear center and path
// reservations. The chair cuts one movement segment, not a sight partition.
const approvals=new Map([
  ['h0674a1965d9f9d6',new Set([
    'f866590800fae0fc74df10d3e1f8fa28700de29b8eb62f6cf9b3c78f0b566f64',
    'a75f9829672ba672cd1216281c68570c2e28b362d1b680f767ee6ac2a963e588'])],
  ['h448968b4794b5f8',new Set([
    '0acd15c3f1a0b04d18bc6c951143db06636f57abc702853126db14756ad07794'])],
  ['h53fcc98831c9ab4',new Set([
    'abcb07f870b6e4546f8c835996a46a4b9d31c8c0acb3f9f7b08a48a58355bda2',
    'c9a5d93a775202a7e71a40b340693db6105733d0f51b82b39b6d7eee746e4ac8',
    '3f96bdebbba08b852abcd171fdc4f64cbd8c914afd99fbbfdcac3f1416e14722',
    'c7ff1fd0b2b9fc8aa42de93e37e6baf4f412015d2811ebdf522efbebd05e206f',
    '3ed58225e5b66c41ac0c63d7d9cc7b6e72275d410d43bb74788cc4c48bcaad6e'])]
]);
const digest=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');
function furnitureEdge(source,a,b){
  return digest([source,[a,b].sort()])==='40f9c2275cc854df49a1933652e3ed535fa178ffa405839ced182246ac15cb65';
}
function extend(rows,source,pins,create){
  const cells=rows.map(c=>({...c,neighbors:c.neighbors.slice()}));
  const seen=new Set(cells.map(c=>String(c.at)));
  // Expand only from an existing walkable approach, including newly
  // reached positions. Old neighbor order and all seam links stay intact.
  for(const c of cells){
    if(c.solid)continue;
    const [layer,i,j]=c.at;
    for(const [u,v] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const at=[layer,i+u,j+v];
      if(seen.has(String(at)))continue;
      seen.add(String(at));
      if(!pins.has(digest([source,at])))continue;
      const near=cells.filter(p=>!p.solid&&p.at[0]===layer&&
        Math.abs(p.at[1]-at[1])+Math.abs(p.at[2]-at[2])===1&&!furnitureEdge(source,p.at,at));
      check(near.length);
      cells.push({...create(at),at,solid:false,neighbors:near.map(p=>p.at)});
      for(const p of near)p.neighbors.push(at);
    }
  }
  return cells.length===rows.length?rows:cells;
}
function floorPlan(raw){
  const base=storage(raw);
  if(surveyVersion<3)return base;
  const places={...base.places};
  for(const [id,pins] of approvals){
    const r=places[id];
    if(!r?.cells.length)continue;
    const {origin,pixelSize}=raw.floors[r.floor].fit;
    const cells=extend(r.cells,r.source,pins,at=>({
      center:origin.map((n,k)=>n+(at[k+1]+.5)*pixelSize[k])}));
    places[id]={...r,cells};
  }
  const geo={...base,places};
  // Registration is derived once for a complete survey. Partial room
  // corrections and historical readers must retain their original shapes.
  return surveyVersion>=5&&geo.floors&&geo.endpoints?
    require('./continuous-space.cjs').survey(geo):geo;
}
// Mirror the same floor correction in already installed room packs.
const bySurvey=new Map();
let atlas;
function registeredFloor(r){
  if(surveyVersion===1)return r;
  if(!bySurvey.has(surveyVersion))bySurvey.set(surveyVersion,new WeakMap());
  const updates=bySurvey.get(surveyVersion);
  if(updates.has(r))return updates.get(r);
  const pins=approvals.get(r.id);
  if(surveyVersion>=3&&pins){
    const {reference}=require('./room-build/placement/coordinates.cjs');
    atlas??=geometry.load(geometry.full);
    const floor=atlas.floors[r.registration.floor];
    const ref=reference({...floor,elevation:floor.elevation??null},r.registration.bounds);
    const samples=extend(r.samples,r.reference,pins,at=>{
      const xyz=ref.center(at);
      return {point:xyz.slice(0,2),pixel:ref.toPlan(xyz),window:0};
    });
    const added=samples.slice(r.samples.length);
    const solids=r.outline.solids.filter(p=>!added.some(s=>eq(p,s.point)));
    const result=added.length?{...r,samples,outline:{...r.outline,solids}}:r;
    updates.set(r,result);
    return result;
  }
  if(r.id!=='h6a735825d26f76a'||r.samples.length!==11)return r;
  const cells=r.samples.map(s=>({...s,center:s.pixel}));
  const room=floorPlan({places:{[r.id]:{cells}}}).places[r.id];
  const samples=room.cells.map(({at,neighbors,center,solid})=>({
    at,neighbors,solid,pixel:center,window:0,point:[85-10*at[2],5+10*at[1]]}));
  const result={...r,samples,outline:{...r.outline,solids:r.outline.solids.filter(
    ([x,y])=>x!==25||![5,25].includes(y))}};
  updates.set(r,result);
  return result;
}
module.exports={locate,furnitureEdge,withSurvey,version:()=>surveyVersion,registeredFloor,floorPlan,actors,other,here,include,discover,movers,following,bind,operations,apply,admits,releaseLever,hidden};
