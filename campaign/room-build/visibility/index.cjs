'use strict';
// One authenticated desktop reader, one current actor, one reviewed room.
// This module knows no campaign IDs. It cannot authorize, plan or commit.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {inward,unitsPerSquare}=require('../placement/coordinates.cjs');

const ok=test=>{if(!test)throw new Error('No current visual authority')};
const one=xs=>xs.length===1 ? xs[0] : null;
const text=(s,n=128)=>typeof s==='string' && s.length<=n && s.trim() && !/[\0-\x1f\x7f]/.test(s);
function point(p,n=3) {
  ok(Array.isArray(p) && p.length===n && Array.from(p).every(Number.isFinite));
  return [...p];
}
function snapshot({dm,state,stamp,scene,registered:r,canSee}) {
  const {play,head,actor,revision}=stamp,s=state.play;
  ok(text(play) && text(head) && ['hero','ally'].includes(actor) &&
    Number.isSafeInteger(revision) && revision>=0 && s.play===play && s.actor===actor &&
    s.revision===revision && dm.head(state)===head);
  const o=dm.observe(state);
  const bound=v=>v.actor===actor && v.head===head;
  ok(bound(o) && o.play===play &&
    ['paused','pending','combat','concluded'].every(k=>o[k]===false));
  const member=s.members[actor];
  ok(scene.version===1 && (text(scene.revision,256) ||
      Number.isSafeInteger(scene.revision) && scene.revision>=0) &&
    scene.room===o.place && r.id===o.place &&
    r.status==='measured' && !r.hold && o.floor===r.registration.floor &&
    member.status==='alive' && member.place===o.place && equal(member.position,o.position) &&
    canSee(s,actor)===true);
  // The House currently supplies whole-room sight for its room description
  // and visual interactions. Restrict it to the reviewed, open pilot. Neither
  // a past visit nor a light in the decorative scene can turn sight on.
  ok(o.visited.includes(r.id) && Object.hasOwn(o.trail.visits,r.id) &&
    text(o.trail.visits[r.id],256) && o.cells.some(p=>equal(p,o.position)));
  const view=dm.view(state), choices=dm.scene(state);
  ok(bound(view) && !view.paused && !view.pending && !view.outcome &&
    bound(choices) && choices.play===play && choices.place===r.id &&
    equal(choices.position,o.position) && Array.isArray(view.actions) && Array.isArray(choices.actions));
  function offer(op,target,verb='inspect') {
    const action=one(choices.actions.filter(c=>c.op===op && c.target===target));
    if (!action || !text(action.id) || !text(action.label,256) ||
        (op==='interact' && action.verb!==verb)) return null;
    const current=one(view.actions.filter(a=>a.id===action.id));
    return current && current.label===action.label && current.verb===action.verb ?
      {choice:action.id,label:action.label,available:true} : null;
  }
  return {o,offer};
}

function shell(scene,r) {
  const a=r.outline;
  ok(a?.basis==='reviewed-mask' && equal(scene.outline,a) && a.loops.length===1 &&
    a.internal.length===0 && a.width>0 && a.depth>0);
  const loop=a.loops[0].map(p=>point(p,2));
  let length=0;
  const walls=loop.map(([x,y],i)=>{
    const [u,v]=loop[(i+1)%loop.length];
    ok(x>=0 && x<=a.width && y>=0 && y<=a.depth &&
      (y===v && (y===0 && u>x || y===a.depth && u<x) ||
       x===u && (x===0 && v<y || x===a.width && v>y)));
    length+=Math.abs(u-x)+Math.abs(v-y);
    return [[x,y],[u,v]];
  });
  ok(length===2*(a.width+a.depth));
  return {version:1,loops:[loop],walls,partitions:[],openings:[],lights:[],pieces:[]};
}

function scenery(scene,visible) {
  // No authored discovery flag is evidence. The current reader has no
  // per-prop reveal grant. Explicitly withhold that tier and its children.
  const publicRows=new Map();
  for (const m of scene.placements) {
    if (m.visibility!=='when-visible' || m.hidden || m.secret ||
        m.visible===false || m.discovered===false) continue;
    ok(text(m.id) && !publicRows.has(m.id));
    publicRows.set(m.id,m);
  }
  function supported(row) {
    const seen=new Set();
    while (row.parent!=null) {
      if (seen.has(row)) return false;
      seen.add(row);
      row=publicRows.get(row.parent);
      if (!row) return false;
    }
    return true;
  }
  const rows=new Map();
  for (const id of [...publicRows.keys()].sort()) {
    const row=publicRows.get(id);
    if (!supported(row)) continue;
    ok(Object.hasOwn(scene.pieces,id));
    const {faces}=scene.pieces[id];
    ok(Array.isArray(faces) && faces.length>0);
    visible.pieces.push({faces:faces.map(f=>{
      ok(text(f.material) && Array.isArray(f.points) && f.points.length===3);
      return {points:f.points.map(p=>point(p)),material:f.material};
    })});
    rows.set(id,row);
  }
  for (const light of scene.lights) {
    if (!rows.has(light.owner)) continue;
    ok(['amber','moon'].includes(light.tone) && Number.isFinite(light.radius) &&
      light.radius>0 && light.radius<=100);
    visible.lights.push({at:point(light.at),tone:light.tone,radius:light.radius});
  }
  // The compiled scene revision and private owner IDs must not affect a
  // visible-only cache entry, even on a hidden-only content change.
  visible.lights.sort((a,b)=>a.at[0]-b.at[0] || a.at[1]-b.at[1] || a.at[2]-b.at[2] ||
    a.radius-b.radius || (a.tone<b.tone ? -1 : a.tone>b.tone ? 1 : 0));
  return rows;
}

function route(o,contact,offer,samples) {
  const path=offer.path ?? (equal(o.position,contact.at) ? [o.position] : null);
  if (!Array.isArray(path) || !path.length || path.length>samples.length ||
      !equal(path[0],o.position) || !equal(path.at(-1),contact.at)) return null;
  const seen=new Set(),steps=[];
  for (const [i,at] of path.entries()) {
    const sample=one(samples.filter(s=>equal(s.at,at)));
    if (!sample || sample.solid || seen.has(sample) || !o.cells.some(c=>equal(c,at)) ||
        i && !sample.neighbors.some(p=>equal(p,path[i-1]))) return null;
    seen.add(sample);
    if (i) steps.push([...point(sample.point,2),0]);
  }
  return steps;
}

// Offline review pins the registered row and compiled geometry together.
// Never derive approval at request time or accept it from a phone or scene.
function fingerprint(registered,scene) {
  return createHash('sha256').update(JSON.stringify([registered,scene])).digest('hex');
}

// A reviewed one-square entrance has its own open lip. From that square
// only, the eye may sit at the interior edge of the occupied tile. Actor,
// paths, exits and offers still use the exact journal position. A tangent
// wall is allowed there, but a single turn beyond it vetoes the whole view.
function entranceEye(review,r,here) {
  if(review.kernel!==true || !equal(review.threshold,here.at))return null;
  const opening=one(r.contacts.filter(c=>equal(c.at,here.at)&&c.origin===r.id&&
    c.permission==='reader-only'&&c.measure.kind==='cardinal'&&c.measure.aperture));
  const neighbor=one(here.neighbors);
  if(!opening||!neighbor)return null;
  const next=one(r.samples.filter(s=>!s.solid&&equal(s.at,neighbor)));
  if(!next||!next.neighbors.some(p=>equal(p,here.at)))return null;
  const delta=next.point.map((n,i)=>n-here.point[i]);
  if(Math.abs(delta[0])+Math.abs(delta[1])!==unitsPerSquare||
    !delta.every((n,i)=>n===opening.measure.normal[i]*unitsPerSquare))return null;
  const eye=here.point.map((n,i)=>n+delta[i]/2);
  // Require the entire shared edge to join the two samples inside the
  // actual unpartitioned outline, with the next center strictly inside.
  if(!r.outline.loops[0].every(([x,y],i,loop)=>{
    const [u,v]=loop[(i+1)%loop.length];
    return (u-x)*(next.point[1]-y)-(v-y)*(next.point[0]-x)>0 &&
      !(x===u&&x===eye[0]&&Math.min(y,v)<=eye[1]&&Math.max(y,v)>=eye[1]) &&
      !(y===v&&y===eye[1]&&Math.min(x,u)<=eye[0]&&Math.max(x,u)>=eye[0]);
  }))return null;
  return eye;
}

// The short sides of a witnessed, one-square doorway can hide part of
// that threshold. Their infinite extensions do not divide the main room.
// Exempt only those two returns. Actual corners and partitions still clip.
function witnessedJamb(review,r,cells) {
  if(!review.threshold||!cells.some(p=>equal(p,review.threshold)))return null;
  const entry=one(r.samples.filter(s=>!s.solid&&equal(s.at,review.threshold)));
  const mouth=entry&&entranceEye(review,r,entry);
  if(!mouth)return null;
  const [x,y]=entry.point,dx=mouth[0]-x,dy=mouth[1]-y;
  return (a,b,u,v)=>Math.abs(u-a)===2*Math.abs(dx)&&Math.abs(v-b)===2*Math.abs(dy)&&
    Math.abs(a+u-2*x)===2*Math.abs(dy)&&Math.abs(b+v-2*y)===2*Math.abs(dx);
}

function reviewedShell(review,scene,r,here,cells) {
  const a=r.outline;
  ok(review.version===1 && review.room===r.id && review.revision===scene.revision &&
    review.digest===fingerprint(r,scene) && review.sight==='open-room' &&
    Array.isArray(review.bindings) && review.bindings.every(b=>text(b.id)&&text(b.action)) &&
    (!Object.hasOwn(review,'finish') || ['stone','earth'].includes(review.finish)) &&
    (!Object.hasOwn(review,'bearing') || ['north','east','west','northwest','northeast','southwest','southeast'].includes(review.bearing)));
  ok(a?.basis==='reviewed-mask' && equal(scene.outline,a) &&
    a.loops.length===1 && a.internal.length===0 &&
    [a.width,a.depth].every(n=>Number.isSafeInteger(n)&&n>0&&n<=5120));
  const loop=a.loops[0].map(p=>point(p,2)),seen=new Set();
  const lip=entranceEye(review,r,here);
  const jamb=!lip&&witnessedJamb(review,r,cells);
  const [px,py]=point(lip??here.point,2);
  let area=0;
  // An open outline may have a bend. Full-room projection is safe only
  // from its visibility kernel. Any occluded branch needs a separate slice.
  ok(loop.length>=4);
  const walls=loop.map(([x,y],i)=>{
    const [u,v]=loop[(i+1)%loop.length],dx=u-x,dy=v-y;
    ok(Number.isSafeInteger(x) && Number.isSafeInteger(y) &&
      x>=0 && y>=0 && x<=a.width && y<=a.depth && ((dx===0)!==(dy===0)) &&
      (lip?dx*(py-y)-dy*(px-x)>=0:dx*(py-y)-dy*(px-x)>0||jamb&&jamb(x,y,u,v)));
    for(let k=0;k<Math.abs(dx+dy);k++){
      const key=[x+k*Math.sign(dx),y+k*Math.sign(dy)].join(',');
      ok(!seen.has(key));seen.add(key);
    }
    area+=x*v-y*u;
    return [[x,y],[u,v]];
  });
  ok(area>0);
  return {version:1,loops:[loop],walls,partitions:[],openings:[],lights:[],pieces:[],
    ...(Object.hasOwn(review,'finish')?{finish:review.finish}:{}),
    ...(Object.hasOwn(review,'bearing')?{bearing:review.bearing}:{})};
}

// These are interface markers for witnessed landings, never openings or
// new movement destinations. A shared landing has no ambiguous floor tap.
function landings(links,portals,anchor) {
  const byPoint=new Map();
  for(const row of links){
    const k=row.landing.join(',');
    if(!byPoint.has(k))byPoint.set(k,[]);
    byPoint.get(k).push(row);
  }
  for(const rows of byPoint.values()){
    const [x,y]=rows[0].landing;
    const crowded=rows.length>1 || portals.some(p=>p.at===rows[0].at);
    rows.forEach(({choice,steps,at},i)=>{
      const a=2*Math.PI*i/rows.length;
      const label=rows.length===1?[x,y,5]:[x+3*Math.cos(a),y+3*Math.sin(a),5];
      portals.push({...choice,point:anchor(label),at:crowded?null:at,steps});
    });
  }
}

function build(request) {
  const {dm,state,stamp,scene,registered}=request;
  const r=require('../../dm-house-crossings43.cjs').registeredFloor(registered);
  const {o,offer}=snapshot(request), {review}=request;
  const here=one(r.samples.filter(s=>!s.solid && equal(s.at,o.position)));
  ok(here);
  const batch=review!==undefined;
  const visible=batch?reviewedShell(review,scene,registered,here,o.cells):shell(scene,registered);
  const links=[];
  const anchors=[],portals=[],used=new Set();
  function anchor(pos) {
    const p=point(pos);
    const index=anchors.findIndex(a=>equal(a,p));
    return index<0 ? anchors.push(p)-1 : index;
  }
  const actors=[anchor([...point(here.point,2),0])];
  const rows=scenery(scene,visible),choices=[];
  for (const m of rows.values()) {
    if (m.action==null) continue;
    if(batch && (!Array.isArray(m.access) || !m.access.length ||
        !one(review.bindings.filter(b=>b.id===m.id && b.action===m.action))))continue;
    // 'place' is the verb on an already authorized interaction. Only the
    // reader can establish possession, eligibility and one-time completion.
    const binding=one(r.actions.filter(a=>a.key===m.action && a.visual===true &&
      (a.op==='inspect' || batch && ['check','take','place'].includes(a.op))));
    const choice=binding && offer('interact',m.action,binding.op);
    if (!choice) continue;
    const side=batch && m.wall==null ? ({north:'south',south:'north',west:'east',east:'west'})[m.face] : m.wall;
    ok(!used.has(choice.choice) && Object.hasOwn(inward,side));
    used.add(choice.choice);
    const [x,y,z]=point(m.at), [dx,dy,dz]=point(m.offset);
    const [, ,width,depth]=point(m.rect,4), [nx,ny]=inward[side];
    ok(width>0 && depth>0 && m.height>0);
    // The reader's interaction is already local. No invented approach path.
    const label=[x+dx+nx*width/2,y+dy+ny*depth/2,z+dz+m.height*.55];
    portals.push({...choice,point:anchor(label),at:null,steps:[]});
    if(!batch)choices.push({id:choice.choice,label:choice.label,placement:m.id});
  }
  for (const exit of o.exits) {
    if (!o.known.includes(exit.token)) continue;
    const choice=offer('go',exit.token);
    if (!choice || choice.choice!==exit.id || o.trail.exits[exit.token]!==choice.label) continue;
    const c=one(r.contacts.filter(x=>x.token===exit.token && x.origin===r.id &&
      x.permission==='reader-only' && (batch || x.measure.kind==='cardinal')));
    if (!c) continue;
    if (c.measure.kind!=='cardinal' || !c.measure.aperture) {
      if(!batch || !['cardinal','offset','transfer'].includes(c.measure.kind)) continue;
      const landing=one(r.samples.filter(s=>!s.solid && equal(s.at,c.at)));
      if(!landing || !equal(landing.point,c.point)) continue;
      const way=route(o,c,exit,r.samples);
      if(!way) continue;
      ok(!used.has(choice.choice));used.add(choice.choice);
      const steps=way.map(p=>({actor:0,point:anchor(p)}));
      links.push({choice,landing:point(landing.point,2),at:steps.at(-1)?.point??actors[0],steps});
      continue;
    }
    const {edge,aperture}=c.measure;
    const boundary=visible.walls.find(w=>equal(w,edge));
    if (!boundary) continue;
    const center=point(aperture.center,2);
    ok(Number.isFinite(aperture.span) && aperture.span>=1);
    visible.openings.push({edge:boundary,center,span:aperture.span});
    const way=route(o,c,exit,r.samples);
    if (!way) continue;
    ok(!used.has(choice.choice));used.add(choice.choice);
    const steps=way.map(p=>({actor:0,point:anchor(p)}));
    portals.push({...choice,point:anchor([...center,3]),at:steps.at(-1)?.point??actors[0],steps});
  }
  if(batch) landings(links,portals,anchor);
  ok(dm.head(state)===stamp.head);
  const revision=createHash('sha256').update(JSON.stringify(visible)).digest('hex');
  const result={scene:revision,visible,anchors,actors,portals};
  // Only the original pilot uses these placements directly. Batch readers
  // replace them with their own filtered slice and approved bindings.
  if(choices.length)Object.defineProperty(result,'surfaces',{value:{ids:[...rows.keys()],choices}});
  return result;
}
function project(request) {
  try { return build(request); } catch { return null; }
}
module.exports=Object.freeze({project,fingerprint});
