'use strict';
// Group battles share the exploration survey. Everything here is local rule
// state, never a client projection. In particular inventory/inspect include
// undiscovered marks and must only be used for author diagnostics.
const {Square}=require('./game-runtime.cjs');
const space=require('./combat-space.cjs');
const T=require('./dm-house-crossings43.cjs');
const sources=require('./dm-house-sources43.cjs');
const fittings=require('./dm-house-fittings43.cjs');
const travel=()=>space.read().world;
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
const same=(a,b)=>String(a)===String(b);
const gap=(a,b)=>a[0]!==b[0]?Infinity:Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]);
const key=p=>p.q+','+p.r;

// Only an authored emergence mark is a preferred start. Other cues remain
// trigger-only unless a policy explicitly chooses a role. A threshold is
// a segment, represented by its measured near edge for targeting only.
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const named=v=>typeof v==='string'&&v.length>0&&v.trim()===v;
const keys=(v,allowed)=>record(v)&&Object.keys(v).every(k=>allowed.includes(k));
const document=require('./encounter-policies.json');
if(!keys(document,['version','policies'])||document.version!==1||!record(document.policies))
  throw Error('Invalid placement policy document');
const policies=structuredClone(document.policies);
function validPolicy(spec,rule,profile,ref){
  return keys(spec,['policy','mark','behavior','overflow','radius','mobile','fixed','share','pursuit','starts'])&&
    ['near','spread','region','threshold','marked','breach'].includes(spec.policy)&&
    (!Object.hasOwn(spec,'mark')||named(spec.mark))&&
    (spec.policy!=='marked'||!!spec.mark)&&
    (!Object.hasOwn(spec,'behavior')||['guard','pursue','hold'].includes(spec.behavior))&&
    (!Object.hasOwn(spec,'overflow')||['approach','door'].includes(spec.overflow))&&
    (!Object.hasOwn(spec,'radius')||Number.isSafeInteger(spec.radius)&&spec.radius>=0&&point(ref.trigger))&&
    ['mobile','fixed','share','pursuit'].every(k=>!Object.hasOwn(spec,k)||typeof spec[k]==='boolean')&&
    (spec.policy==='breach')===(rule.on==='breach')&&
    (spec.policy==='threshold')===!!spec.fixed&&(!spec.fixed||rule.on==='contact')&&
    (!spec.share||profile.special==='swarm')&&
    (!Object.hasOwn(spec,'starts')||!spec.fixed&&validStarts(spec.starts,profile.count));
}
function validStarts(starts,count){
  return Array.isArray(starts)&&starts.length===count&&starts.every(v=>{
    if(v===null)return true;
    const refs=['cell','entry','endpoint','object','mark'].filter(k=>Object.hasOwn(v,k));
    return keys(v,['prefer','region','cell','entry','endpoint','object','mark','index'])&&
      refs.length<=1&&(refs.length===1||v.region!==undefined)&&
      (!Object.hasOwn(v,'prefer')||['fixed','near','behind','far','spread'].includes(v.prefer))&&
      (!['fixed','behind'].includes(v.prefer)||refs.length===1)&&
      (!Object.hasOwn(v,'cell')||point(v.cell))&&
      (!Object.hasOwn(v,'entry')||v.entry===true)&&
      ['endpoint','object','mark'].every(k=>!Object.hasOwn(v,k)||named(v[k]))&&
      (!Object.hasOwn(v,'index')||v.mark&&Number.isSafeInteger(v.index)&&v.index>=0)&&
      (!Object.hasOwn(v,'region')||Array.isArray(v.region)&&v.region.length>0&&v.region.every(point));
  });
}
let band;
function stride(){
  // Leave a guard row between layers. V1 tactical boards retain their
  // historical coordinate order, even for new armor fights.
  return band??=1+Math.max(...Object.values(space.read().geo.floors).map(f=>f.fit.extent[1]));
}
const addresses=()=>space.codec(space.read().geo,true);
const pos=([layer,x,y])=>T.version()>=5?addresses().pos([layer,x,y]):({q:x,r:y+layer*stride()});
const world=p=>T.version()>=5?addresses().world(p):Number.isInteger(p?.q)&&Number.isInteger(p?.r)?
  [Math.floor(p.r/stride()),p.q,p.r%stride()]:null;
function footprint(p,n=1){
  const cells=[];
  for(let r=p.r;r<p.r+n;r++)for(let q=p.q;q<p.q+n;q++)cells.push({q,r});
  return cells;
}
const boards=new WeakMap();
function grid(f,s,actor){
  f=space.forActor(s,f,actor);
  const survey=space.read();
  if(!boards.has(survey))boards.set(survey,new WeakMap());
  const grids=boards.get(survey);
  if(grids.has(f.field))return grids.get(f.field);
  const graph=space.mesh(f,T.version()>=5?addresses():{pos,world,stride:stride()});
  const base={id:f.place,revision:f.field.version,links:f.field.links,get:()=>base};
  const map=Square.connected(base,graph);
  // A large base may not straddle a wall even if both sides are open
  // terrain, nor may it fit around a corner or across a narrow doorway.
  function fits(p,n=1,blocked=[]){
    if(!map.walkable(p)||!Number.isSafeInteger(n)||n<1||n>map.columns||n>map.rows)return false;
    const place=graph.place(p);
    for(const at of footprint(p,n)){
      if(!map.walkable(at)||!f.field.unified&&graph.place(at)!==place||blocked.some(q=>q&&key(at)===key(q)))return false;
      if(n===1)continue;
      const ns=graph.neighbors(at);
      if(at.q>p.q&&!ns.some(q=>q.q===at.q-1&&q.r===at.r))return false;
      if(at.r>p.r&&!ns.some(q=>q.r===at.r-1&&q.q===at.q))return false;
    }
    return true;
  }
  if(graph.ctx)map.ctx=graph.ctx;
  Object.assign(map,{place:graph.place,token:graph.token,label:graph.label,length:graph.length,footprint,fits});
  grids.set(f.field,map);
  return map;
}

// Bind declarations to verified campaign references once. A breach is
// keyed by shared wall section, with a different entry side in each room.
const books=new WeakMap();
function catalog(){
  const survey=space.read();
  if(books.has(survey))return books.get(survey);
  const {x,geo,records}=space.read(),traits=sources.perception(x.profiles),fixtures=fittings.bind(x);
  const rows=[],zones=new Map();
  function zone(place,n){
    const id=place+'/'+n;
    if(zones.has(id))return zones.get(id);
    const map=grid({place,field:{version:1,places:[place],links:[]}});
    const cells=map.cells.map(world),candidates=map.cells.filter(p=>map.fits(p,n)).map(world);
    const doors=travel().at(place).map(t=>geo.endpoints[t].at).filter(Boolean);
    const out={cells,candidates,doors};
    zones.set(id,out);
    return out;
  }
  function describe(id,place,wall){
    const profile=x.profiles.profiles[id],rule=x.rules.fights[id],ref=records[id];
    const spec=policies[id],slot=wall?id+'.'+wall.id:id,n=traits[id].size==='large'?2:1;
    const marks=ref.marks.filter(m=>m.role===spec?.mark);
    const anchorEdge=spec?.fixed&&travel().at(place).map(t=>travel().side(t))
      .find(e=>e.status==='measured'&&x.rules.gates[e.route].mode===rule.on&&
        ref.threshold?.some(p=>same(e.at,p))&&ref.threshold.some(p=>same(e.landing,p)));
    const anchors=wall?[wall.at]:anchorEdge?[anchorEdge.at]:marks.map(m=>m.at);
    const share=spec?.share&&profile.special==='swarm';
    const local=zone(place,n),count=profile.count;
    const alternate=travel().at(place).map(t=>travel().side(t))
      .filter(e=>e.status==='measured'&&e.at&&e.landing&&e.at[0]===e.landing[0]&&
        (spec?.overflow==='approach'&&same(ref.approach,e.landing)||
         spec?.overflow==='door'&&e.mode==='door')).map(e=>e.landing);
    // The record's count may be the story minimum. The profile is the
    // combat roster. Active subsets always retain the profile's indices.
    const reason=!spec?'missing-policy':!validPolicy(spec,rule,profile,ref)?'invalid-policy':
      ref.source!==rule.source||!ref.places.includes(place)&&!spec.mobile?'source-mismatch':
      geo.places[place].status!=='measured'?'unmeasured-place':
      spec.fixed&&!anchorEdge?'unmeasured-threshold':
      spec.mark&&anchors.length!==count?'missing-mark':
      !local.candidates.length?'no-footprint':
      local.cells.length<count*n*n+1&&!alternate.length&&!share&&!spec.fixed?'insufficient-room':null;
    return {id,slot,place,count,policy:spec?.policy,behavior:spec?.behavior??'pursue',
      footprint:n,speed:profile.speed,reach:5,on:rule.on,trigger:ref.trigger,
      anchors,alternate,reason,...local,...(spec?.starts?{starts:spec.starts}:{}),...(share?{share:true}:{}),
      ...(anchorEdge?{fixed:true,contact:true,candidates:anchors}: {})};
  }
  for(const [id,rule] of Object.entries(x.rules.fights))for(const place of rule.at){
    if(rule.on==='breach'){
      for(const wall of fixtures.spans(place))rows.push(describe(id,place,wall));
    }else rows.push(describe(id,place));
  }
  for(const [id,record] of Object.entries(x.content?.encounters??{})){
    const profile=x.content.profiles[id],place=record.place;
    rows.push({id,slot:id,place,count:profile.count,policy:'near',behavior:'pursue',footprint:1,
      speed:profile.speed,reach:profile.reach,trigger:record.at,anchors:record.origins??[record.at],alternate:[],...zone(place,1)});
  }
  const book={rows,describe};books.set(survey,book);return book;
}
function inventory(){return structuredClone(catalog().rows)}

// Do not bypass an as-yet unresolved encounter, trap, door hazard, pursuit
// or story transition by choosing a movement command instead of exploring.
// Mask only the affected cells and links. Nothing here fires an event.
function reservations(s,f,active){
  const {geo,records}=space.read();
  const stopped=new Map();
  const stop=p=>{if(point(p))stopped.set(String(p),p)};
  for(const [k,m] of Object.entries(s.members))if(!f.party.includes(k)&&m.status==='alive')stop(m.position);
  for(const [,a] of active){
    stop(a.at);
    for(const p of a.origins??[])stop(p);
  }
  for(const [id,spec] of Object.entries(policies)){
    if(!point(records[id]?.trigger)||spec?.radius==null||f.id===id||s.cleared?.[id]||s.npc?.['active.'+id])continue;
    const {places,trigger:[z,x,y]}=records[id];
    for(const place of places)for(const {at} of geo.places[place].cells)
      if(at[0]===z&&Math.max(Math.abs(x-at[1]),Math.abs(y-at[2]))<=spec.radius)stop(at);
  }
  if(T.version()>=4){
    stop(records.pit.trigger);
    // A running actor can remain on a trigger's original square.
    for(const id of f.party)stopped.delete(String(s.members[id].position));
  }
  return stopped;
}
function fieldFor(s,f,row){
  const {x,geo}=space.read(),{rooms,locations}=x.rules;
  const active=Object.entries(s.npc??{}).filter(([id])=>id.startsWith('active.')&&id!=='active.'+f.slot);
  const occupied=new Set(active.flatMap(([,a])=>[a.place,...(a.places??[])]));
  const stopped=T.version()>=5?new Map():reservations(s,f,active);
  const current=T.version()>=4;
  const basement=p=>['upper-dungeon','lower-dungeon'].includes(rooms[p].level);
  const edgeSafe=e=>{
    if(!['door','passage','stairs','panel','doorway','slab','gate','hatch'].includes(e.mode)||
       !e.at||!e.landing||stopped.has(String(e.at))||stopped.has(String(e.landing))||
       occupied.has(e.destination)||locations.trap===e.destination||locations.entry===e.destination)return false;
    if(s.world?.returning&&!basement(e.origin)&&['door','panel'].includes(e.mode))return false;
    if(!current&&basement(e.origin)&&!basement(e.destination)&&
      (s.resolution==='refusal'||f.party.some(k=>s.members[k].bound)))return false;
    if(s.pursuit&&s.pursuit!==f.id)return false;
    return true;
  };
  const network=space.traverse(s,f,(e,reverse)=>edgeSafe(e)&&(current||edgeSafe(reverse)));
  const blocked=network.places.flatMap(p=>geo.places[p].cells.map(c=>c.at).filter(q=>stopped.has(String(q))));
  const {behavior,footprint,speed,reach}=row;
  return {version:1,...network,blocked,behavior,footprint,speed,reach,
    ...(row.share?{share:true}:{}),...(row.fixed?{fixed:true,contact:true}:{})};
}

// A geometric distance alone can place a foe on the far side of a wall.
// Use this search for both reachable regions and valid emergence offsets.
// A mark outside normal terrain starts at the nearest surveyed approach.
function reach(map,seeds,place){
  const dist=new Map(),queue=[];
  for(const p of seeds)if(map.walkable(p)&&!dist.has(key(p))){
    dist.set(key(p),0);queue.push(p);
  }
  for(const p of queue)for(const q of map.neighbors(p)){
    if(dist.has(key(q))||place&&map.place(q)!==place)continue;
    dist.set(key(q),dist.get(key(p))+1);
    queue.push(q);
  }
  return dist;
}
let fixtures;
function objectCell(place,id){
  // A visual prop without an approved gameplay reference is not a cell.
  fixtures??=require('./room-fittings43.cjs').load();
  if(id==='lift')return fixtures.lift[place]?.at;
  const wall=fixtures.walls.find(v=>v.id===id&&(v.a===place||v.b===place));
  return wall&&(wall.a===place?wall.at:wall.landing);
}
function localEndpoint(place,token){
  if(!token||!travel().at(place).includes(token))return;
  const edge=travel().side(token);
  if(edge.status==='measured')return edge.at;
}
// Optional roster rules use named references, never computed player input.
// A region contains every occupied cell, including the rest of a large
// footprint. "behind" means the far side from the measured entry.
function preferences(row,starts,entry){
  if(!validStarts(starts,row.count)||row.fixed)return {reason:'invalid-starts'};
  const rules=[],local=at=>row.cells.some(c=>same(c,at));
  const origin=localEndpoint(row.place,entry);
  for(const [i,v] of starts.entries()){
    if(!v){rules.push(null);continue}
    if(v.region&&!v.region.every(local))return {reason:'invalid-region',index:i};
    const marks=v.mark&&space.read().records[row.id].marks.filter(m=>m.role===v.mark);
    const anchor=v.cell??(v.entry?origin:v.endpoint?localEndpoint(row.place,v.endpoint):
      v.object?objectCell(row.place,v.object):marks?marks[v.index??(marks.length===1?0:i)]?.at:null);
    if(anchor!==null&&(!point(anchor)||!v.mark&&!local(anchor)))return {reason:'missing-anchor',index:i};
    if(v.prefer==='fixed'&&!row.candidates.some(c=>same(c,anchor)))return {reason:'invalid-fixed-cell',index:i};
    if(v.prefer==='behind'&&(!origin||same(origin,anchor)))return {reason:'missing-bearing',index:i};
    rules.push({prefer:v.prefer??'near',anchor,origin,region:v.region});
  }
  return {rules};
}
function rankedPlacement(row,indices,map,party,saved,rules){
  const {place,footprint:n,anchors,doors,policy}=row;
  const starts=party.map(pos),reachable=reach(map,starts),origins=Array(row.count).fill(null);
  const taken=new Set(starts.map(key));
  const free=base=>base.every(p=>!taken.has(key(p)));
  const fits=p=>reachable.has(key(p))&&map.fits(p,n);
  const candidates=row.candidates.filter(c=>fits(pos(c))&&free(footprint(pos(c),n)));
  const fail=reason=>({ok:false,candidates,reason});
  if(row.fixed){
    // The door is the creature. The traversal gate remains closed and a
    // contact from its own near-side square never creates a second cell.
    const anchor=anchors[0];
    if(!fits(pos(anchor)))return fail('threshold-blocked');
    if(saved&&(!Array.isArray(saved)||saved.length!==1||!same(saved[0],anchor)))
      return fail('invalid-threshold');
    return {ok:true,candidates:[anchor],origins:[[...anchor]],restored:!!saved};
  }
  if(saved){
    if(!Array.isArray(saved)||saved.length!==row.count)return fail('invalid-survivors');
    const displaced=[],claimed=new Set();
    for(const i of indices){
      const at=saved[i];
      if(!point(at)||!same(world(pos(at)),at)||
         !(T.version()>=4?map.fits(pos(at),n):fits(pos(at))))return fail('survivor-unreachable');
      const cells=footprint(pos(at),n);
      if(cells.some(p=>claimed.has(key(p))))return fail('invalid-survivors');
      for(const p of cells)claimed.add(key(p));
      if(!free(cells)&&!row.share){
        // A party may already have arrived at the surviving enemy's
        // doorway when the encounter resumes. Only that occupied threshold
        // permits stepping aside. Keep every other exact saved footprint.
        if(!cells.some(p=>taken.has(key(p))&&doors.some(d=>same(world(p),d))))
          return fail('survivor-occupied');
        displaced.push(i);
        continue;
      }
      for(const p of cells)taken.add(key(p));
      origins[i]=[...at];
    }
    function reseat(index){
      if(index===displaced.length)return true;
      const i=displaced[index],start=pos(saved[i]);
      const options=map.neighbors(start).filter(p=>map.place(start)===map.place(p)&&fits(p)&&
        (n===1||Math.abs(start.q-p.q)+Math.abs(start.r-p.r)===1));
      for(const p of options){
        const cells=footprint(p,n);
        if(!free(cells))continue;
        for(const q of cells)taken.add(key(q));
        origins[i]=world(p);
        if(reseat(index+1))return true;
        for(const q of cells)taken.delete(key(q));
        origins[i]=null;
      }
      return false;
    }
    return reseat(0)?{ok:true,candidates,origins,restored:true,displaced}:fail('survivor-occupied');
  }
  // Only a verified swarm can share the actual contact square in a full
  // room. This does not relax walkability or occupancy for any move.
  if(row.share&&!rules?.[indices[0]]&&candidates.length===0&&indices.length===1){
    const at=anchors[0]??party[0];
    if(fits(pos(at))&&party.some(p=>same(p,at))){
      origins[indices[0]]=[...at];
      return {ok:true,candidates:[at],origins,restored:false,shared:true};
    }
  }
  // A flexible appearance can use an explicitly approved opposite
  // approach only when the ordinary room has no space for the one foe.
  // Both ends must already be admitted in the witnessed movement graph.
  if(candidates.length===0&&indices.length===1&&n===1&&!rules?.[indices[0]]){
    for(const other of row.alternate){
      const p=pos(other);
      if(!fits(p)||!free([p])||!doors.some(at=>map.token(pos(at),p)))continue;
      origins[indices[0]]=[...other];
      return {ok:true,candidates:[other],origins,restored:false,alternate:true};
    }
  }
  if(candidates.length<indices.length)return fail('insufficient-room');
  const seats=candidates.map(at=>{
    const p=pos(at),cells=footprint(p,n);
    return {at,cells,door:+cells.some(c=>doors.some(d=>same(world(c),d))),distance:reachable.get(key(p))};
  });
  const plans=indices.map(i=>{
    const rule=rules?.[i],anchor=rule?.anchor??anchors[i];
    const seated=anchor&&seats.some(s=>same(s.at,anchor));
    let scores;
    if(anchor){
      const cost=Math.min(...row.cells.map(at=>gap(at,anchor)));
      scores=reach(map,row.cells.filter(at=>gap(at,anchor)===cost).map(pos),place);
    }
    return {i,seated,marks:scores,rule,anchor,fixed:rule?.prefer==='fixed'};
  });
  // Reserve the undisputed printed slots before solving an occupied one.
  // Backtrack over complete footprints; never truncate or relocate party.
  plans.sort((a,b)=>Number(b.fixed)-Number(a.fixed)||Number(!!b.seated)-Number(!!a.seated)||a.i-b.i);
  function solve(index){
    if(index===plans.length)return true;
    const {i,marks,rule,anchor,fixed}=plans[index];
    const remaining=seats.filter(s=>free(s.cells));
    if(remaining.length<plans.length-index)return false;
    const spread=s=>Math.min(...origins.filter(Boolean).map(at=>gap(at,s.at)),s.distance);
    function rank(s){
      if(rule?.region&&!s.cells.every(c=>rule.region.some(at=>same(world(c),at))))return Infinity;
      if(fixed&&!same(s.at,anchor))return Infinity;
      const d=marks?marks.get(key(pos(s.at))):s.distance;
      if(d===undefined)return Infinity;
      if(rule?.prefer==='behind'){
        const forward=(anchor[1]-rule.origin[1])*(s.at[1]-anchor[1])+
          (anchor[2]-rule.origin[2])*(s.at[2]-anchor[2]);
        return forward>0?d:d+row.cells.length+1;
      }
      if(rule?.prefer==='far')return -d;
      if(rule?.prefer==='spread')return -Math.min(d,spread(s));
      return rule||marks?d:policy==='spread'?-spread(s):policy==='region'?-s.distance:s.distance;
    }
    const options=remaining.filter(s=>Number.isFinite(rank(s)));
    options.sort((a,b)=>marks?rank(a)-rank(b)||a.door-b.door:a.door-b.door||rank(a)-rank(b));
    for(const seat of options){
      for(const p of seat.cells)taken.add(key(p));
      origins[i]=[...seat.at];
      if(solve(index+1))return true;
      origins[i]=null;
      for(const p of seat.cells)taken.delete(key(p));
    }
    return false;
  }
  return solve(0)?{ok:true,candidates,origins,restored:false}:fail('no-legal-layout');
}
function inspect(s,f,p,starts){
  const {rows,describe}=catalog();
  const active=s.npc?.['active.'+f.slot],saved=active?.origins;
  const dynamic=((active?.place===f.place||active?.places?.includes(f.place))&&
    (saved||policies[f.id]?.pursuit))||policies[f.id]?.mobile;
  const spec=rows.find(r=>r.slot===f.slot&&r.place===f.place&&r.id===f.id)??
    (dynamic&&space.read().geo.places[f.place]?.status==='measured'&&policies[f.id]?describe(f.id,f.place):null);
  if(!spec)return {ok:false,reason:'unknown-occurrence'};
  const party=f.party.map(k=>s.members[k]?.position);
  const row={...spec,party};
  const fail=reason=>({...row,ok:false,reason});
  if(p&&p.count!==row.count||!Array.isArray(f.hp)||f.hp.length!==row.count)return fail('invalid-roster');
  const living=f.hp.flatMap((hp,i)=>hp>0?[i]:[]);
  if(!living.length)return fail('empty-roster');
  if(row.reason&&!(row.reason==='insufficient-room'&&(saved||living.length<row.count))&&
    !(row.reason==='source-mismatch'&&dynamic))return fail(row.reason);
  const abreast=row.cells.length===1&&s.grouped&&s.following;
  if(!party.length||!party.every(point)||!abreast&&new Set(party.map(String)).size!==party.length)return fail('invalid-party');
  const field=fieldFor(s,f,row),map=field.unified?grid({...f,field},s,'guardian'):grid({place:f.place,field});
  if(field.unified){
    const other=s.fight;
    if(other?.board&&other!==f){
      const guardian=other.board.units.guardian;
      if(guardian.hp)party.push(space.world(other,guardian));
    }
    if(other?.field&&other!==f)for(const [i,at] of other.origins.entries()){
      if(at&&other.hp[i])party.push(...footprint(pos(at),require('./unified-combat.cjs').field(other,i).footprint).map(world));
    }
    for(const [id,m] of Object.entries(s.members))
      if(!f.party.includes(id)&&m.status==='alive'&&m.position)party.push(m.position);
  }
  if(party.slice(0,f.party.length).some((at,i)=>!same(world(pos(at)),at)||map.place(pos(at))!==s.members[f.party[i]].place))
    return fail('party-off-map');
  const inputs=starts??row.starts;
  const pref=inputs&&!saved?preferences(row,inputs,s.members[f.lead??s.actor]?.last):null;
  if(pref?.reason)return {...fail(pref.reason),index:pref.index??null};
  const result=rankedPlacement(row,living,map,party,saved,pref?.rules);
  return {...row,reason:null,field,...(pref?{resolved:pref.rules}:{}),...result};
}
function begin(s,f,p){
  const result=inspect(s,f,p);
  if(!result.ok)return false;
  f.field=result.field;
  f.origins=result.origins;
  return true;
}
module.exports={survey:space.read,begin,inspect,reservations,inventory,grid,pos,world,travel};
