'use strict';
// A2.1/A2.2. project({...,walk:true}) adds anchors and
// result.walk={v:1,key,party:[{slot,point,facing}],routes:[{choice,path}]}.
// See evidence/production/player-on-map/chat3/contract.md for integration.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const {unitsPerSquare:U}=require('./room-build/placement/coordinates.cjs');
const key=p=>p.join(',');
const has=(rows,at)=>rows.some(p=>eq(at,p));
const check=ok=>{if(!ok)throw Error('Unavailable walk projection')};
const one=xs=>xs.length===1?xs[0]:null;
function facing(d){
  if(!d)return null;
  const [x,y]=d;
  return Number.isInteger(x)&&Number.isInteger(y)&&Math.abs(x)+Math.abs(y)===1?
    [-y||0,x]:null;
}
// Live visibility determines which actors may be drawn. A route can also
// use remembered floor in this room, without exposing any occupants.
function contains(loops,[x,y]){
  let odd=false;
  for(const loop of loops)for(const [i,[a,b]] of loop.entries()){
    const [u,v]=loop[(i+1)%loop.length];
    check(a===u||b===v);
    if((b>y)!==(v>y)&&a>x)odd=!odd;
  }
  return odd;
}
function attach({state,dm,registered,stamp,review},result,live){
  const r=require('./dm-house-crossings43.cjs').registeredFloor(registered);
  const {o,scene,exits}=live,{actors,anchors,visible,portals}=result;
  const {play,actor,head}=stamp,s=state.play,m=s.members[actor],other=actor==='hero'?'ally':'hero';
  const history=o.walked??o;
  check(dm.head(state)===head&&eq(m.cells,history.cells)&&eq(m.known,history.known)&&
    eq(m.visited,o.visited)&&eq(m.facing,o.facing)&&scene.at[actor]===o.place&&
    eq(scene.positions[actor],o.position)&&actors.length===1&&r.id===o.place);
  const graph=dm.walkGraph(state),cells=new Map(graph.cells.map(c=>[key(c.at),c]));
  const rows=r.samples.filter(p=>!p.solid&&contains(visible.loops,p.point));
  const here=one(rows.filter(p=>eq(p.at,o.position)));
  check(here&&eq(anchors[actors[0]].slice(0,2),here.point));
  const index=new Map(rows.map(p=>[key(p.at),p]));
  check(index.size===rows.length&&cells.has(key(here.at)));
  const inside=new Set(rows),outside=[],byPoint=new Map(anchors.map((a,i)=>[String(a),i]));
  function anchor(p){
    const z=review?.elevation?.find(a=>eq(a.point,p.point))?.z??0;
    const xyz=[...p.point,z],i=byPoint.get(String(xyz));
    if(i!==undefined)return i;
    byPoint.set(String(xyz),anchors.length);
    // These extra orbit points are never a 2D actor, landing or control.
    // The fallback cameras can only project inside the live floor.
    if(!inside.has(p))outside.push(anchors.length);
    return anchors.push(xyz)-1;
  }
  const party=[{slot:actor,point:actors[0],facing:facing(o.facing)}];
  const buddy=s.members[other],neighbor=graph.occupied&&index.get(key(graph.occupied));
  if(neighbor&&buddy?.status==='alive'&&buddy.place===r.id&&scene.at[other]===r.id&&
     eq(scene.positions[other],buddy.position)&&eq(neighbor.at,buddy.position)&&
     !buddy.emerged&&require('./creature-sight.cjs').partyVisible(s,actor,other)){
    const point=anchor(neighbor);
    actors.push(point);
    party.push({slot:other,point,facing:facing(buddy.facing)});
  }
  const first=new Map(),routes=[],tree=[],joins=[],prices=[],links=[],edges=[];
  for(const a of scene.actions){
    if(a.op!=='step'||a.verb!=='step'||!Array.isArray(a.target))continue;
    const step=live.offer('step',a.target,'step');
    if(step&&step.id===a.id&&step.label===a.label)first.set(key(a.target),a.id);
  }
  // Match the dim floor's per-observer mask. Where the slice ends before
  // an offered neighbor, expose only the authorized single step. It is
  // never a gateway for previewing a path through unexplored floor.
  const known=new Set(history.cells.map(key)),edgeOnly=new Set();
  if(!graph.manual&&first.size&&review?.sight==='partial-room'&&rows.length<r.samples.length){
    const whole=require('./connected-floors.cjs').remembers({registered:r,review},known);
    for(const sample of r.samples){
      const id=key(sample.at);
      if(sample.solid||index.has(id)||!cells.has(id))continue;
      if(!whole&&!known.has(id)){
        if(!first.has(id))continue;
        edgeOnly.add(id);
      }
      index.set(id,sample);
    }
  }
  const start=key(here.at);
  let size=0;
  {
    // Keep both validators: the survey authorizes a step and the drawn
    // registration must agree before we advertise an anchor for it.
    const valid=new Map();
    // Intermediate worker receipts only re-admit the next individual step.
    for(const [id,p] of index){
      if(live.stride&&id!==start&&!first.has(id))continue;
      const source=cells.get(id);
      if(!source||has(here.neighbors,p.at)&&!first.has(id))continue;
      const neighbors=source.neighbors.filter(to=>{
        const target=index.get(key(to)),next=cells.get(key(to));
        return target&&next&&has(next.neighbors,p.at)&&has(p.neighbors,to)&&has(target.neighbors,p.at)&&
          Math.abs(p.point[0]-target.point[0])+Math.abs(p.point[1]-target.point[1])===U&&
          (id!==start||first.has(key(to)))&&(!edgeOnly.has(key(to))||id===start);
      });
      valid.set(id,{...source,neighbors,walkable:true});
    }
    const space={cell:at=>valid.get(key(at)),edges:()=>[]};
    const q=require('./unified-route.cjs').query(space,{from:here.at,
      terrain:at=>space.cell(at).costFeet??5,known:at=>live.stride||edgeOnly.has(key(at))?'threshold':true});
    // Reserve a path for each visible affordance before filling the
    // remaining wire budget with other reachable floor destinations.
    const ids=new Set([...first.keys(),...live.priority??[],...q.reachable.keys()]);
    const sent=new Set();
    for(const id of ids){
      if(id===start||!q.reachable.has(id))continue;
      const depth=q.depth(id);
      if(graph.manual&&depth!==1||size+depth>4096||routes.length>=512)continue;
      const path=q.route(index.get(id).at),choice=first.get(key(path[0].at));
      if(!choice)continue;
      sent.add(id);
      const line=path.map(step=>anchor(index.get(key(step.at))));
      size+=line.length;
      if(edgeOnly.has(id))edges.push(line[0]);
      routes.push({choice,path:line});
    }
    // Keep every additional reachable destination using one parent edge.
    // A parent's validated first step is inherited, never synthesized.
    if(!graph.manual&&!live.stride)for(const id of q.reachable.keys()){
      if(id===start||sent.has(id))continue;
      const parent=key(q.predecessor(id));
      check(sent.has(parent));
      tree.push([anchor(index.get(id)),anchor(index.get(parent))]);
      sent.add(id);
    }
    if(!graph.manual&&!live.stride)for(const id of [start,...sent]){
      const price=valid.get(id).costFeet??5;
      if(price!==5)prices.push([id===start?actors[0]:anchor(index.get(id)),price]);
    }
    // Include lateral connections between already offered destinations.
    // Only reciprocal registered edges qualify. Threshold-only landings
    // cannot be used as shortcuts to reveal another part of the room.
    if(!graph.manual&&!live.stride)for(const id of sent){
      if(edgeOnly.has(id))continue;
      const parent=String(q.predecessor(id));
      for(const to of valid.get(id).neighbors){
        const peer=key(to);
        if(peer<=id||!sent.has(peer)||edgeOnly.has(peer)||peer===parent||
           String(q.predecessor(peer))===id)continue;
        joins.push([anchor(index.get(id)),anchor(index.get(peer))]);
      }
    }
  }
  // Near, far and label refer to a single already admitted go choice.
  // A reverse token without witnessed positions grants no remote target.
  for(const {token,id} of exits){
    const portal=one(portals.filter(p=>p.available&&p.choice===id));
    if(!portal||portal.at==null)continue;
    const c=one(r.contacts.filter(c=>c.token===token&&c.permission==='reader-only'));
    if(c?.measure.kind!=='cardinal'||!['door','passage','doorway'].includes(c.mode)||
       !history.known.includes(c.reverse)||!o.visited.includes(c.destination)||!o.trail.visits[c.destination])continue;
    const peer=graph.pairs?.get(token);
    if(!peer||!has(history.cells,peer)||!has(history.cells,c.at)||!eq(anchors[portal.at].slice(0,2),c.point))continue;
    const dx=c.at[2]-peer[2],dy=peer[1]-c.at[1];
    if(c.at[0]!==peer[0]||Math.abs(dx)+Math.abs(dy)!==1||!eq(c.measure.normal,[-dx||0,-dy||0]))continue;
    links.push({choice:id,near:portal.at,far:[c.point[0]/U+dx,c.point[1]/U+dy]});
  }
  const opaque=createHash('sha256').update(JSON.stringify([play,actor,r.id])).digest('hex').slice(0,16);
  check(dm.head(state)===head);
  if(outside.length)result.outsideWalk=outside;
  result.walk={v:1,key:opaque,party,routes,...(tree.length?{tree}:{}),...(joins.length?{joins}:{}),
    ...(prices.length?{prices}:{}),...(graph.manual?{manual:true}:{}),...(s.following&&s.grouped?{following:true}:{}),
    ...(links.length?{links}:{}),...(edges.length?{edges}:{})};
}

// The floor overlay has a separate byte budget. A missing remembered
// square must also remove its hit target, even on an otherwise valid orbit.
function displayed(frame){
  const w=frame?.walk,f=frame?.floor;
  if(!w?.links)return frame;
  const cells=new Set(f?.cells?.map(key));
  const links=w.links.filter(({far:[x,y]})=>f?.v===1&&
    cells.has(key([Math.floor(x)+f.offset[0],Math.floor(y)+f.offset[1]])));
  if(links.length===w.links.length)return frame;
  const walk={...w};
  if(links.length)walk.links=links;
  else delete walk.links;
  return {...frame,walk};
}
module.exports=Object.freeze({attach,displayed});
