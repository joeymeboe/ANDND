'use strict';
// Desktop display only. No choice, route, observer or camera is created here.
// A local finishing blow can leave a fresh ordinary furnished view. Never
// unmask an encounter by treating a fighting actor as an exploring actor.
const {isDeepStrictEqual:eq}=require('node:util');
const {hash,canonical}=require('../game/area.js');
const G=require('./room-geometry43.cjs');
const {canSee}=require('./dm-house-events43.cjs');
const catalog=require('./mapmaking/v2/release/catalog.cjs');
const {project}=require('./mapmaking/v2/runtime/projection.cjs');
const sight=require('./mapmaking/v2/space/sight.cjs');
const {unitsPerSquare:U}=require('./room-build/placement/coordinates.cjs');
const magic=require('./magic-session.cjs');
const map=require('./magic-map.cjs');
const check=ok=>{if(!ok)throw Error('No witnessed impact')};
const one=rows=>{check(rows.length===1);return rows[0]};
const has=(list,p)=>list.some(n=>eq(n,p));
const lookup=catalog.lookup();
let sources;
function receipt(view,state,before,dm){
  const s=state.play,k=view.actor,f=before.fight,{key:cmd,label}=before.pending;
  const {key:i,action}=cmd;
  check(s.actor===k&&before.actor===k&&s.play===before.play&&s.revision===before.revision+1&&
    view.revision===s.revision&&state.revision===dm.revision&&view.encounter===false&&
    !s.pending&&!s.fight&&!s.ending&&!s.withdrawn&&!state.battle?.active&&!before.ending&&
    !f.board&&!f.reaction&&!f.used&&f.order[f.index]===k&&f.lead===k&&f.party.includes(k)&&
    !before.sheets[k].cards&&!before.npc['active.'+f.slot]&&!before.cleared[f.slot]&&
    s.cleared[f.slot]===true&&!s.npc['active.'+f.slot]&&s.members[k].facts.includes('won:'+f.slot));
  check(Number.isSafeInteger(i)&&i>=0&&Number.isSafeInteger(f.hp[i])&&f.hp[i]>0&&
    f.hp.every((hp,j)=>j===i||hp===0)&&f.origins.length===f.hp.length&&
    Object.keys(cmd).every(x=>['action','key'].includes(x)||action==='missile'&&x==='slot'));
  const slot=cmd.slot??1;
  check(Number.isSafeInteger(slot)&&slot>=1&&slot<=7);
  if(action==='missile')check(before.sheets[k].prepared.includes('magic-missile')&&
    before.sheets[k].slots[slot-1]>0&&s.sheets[k].slots[slot-1]===before.sheets[k].slots[slot-1]-1);
  const head=dm.head(state);
  check(view.stamp===hash(canonical([s.play,s.revision,head])));
  const rows=dm.resolve(state,{play:s.play,edition:dm.revision,rules:dm.rules,revision:s.revision,head});
  const visible=rows.filter(r=>r.line&&r.audience?.includes(k));
  const turn=one(visible.filter(r=>r.cause==='turn'));
  const hit=one(visible.filter(r=>/^attack(?:\.\d+)?$/.test(r.cause)));
  const end=one(visible.filter(r=>r.cause==='resolved.'+f.slot));
  check(turn.target===k&&turn.line===label+'.'&&hit.cause==='attack'&&hit.target===k&&end.target==='local'&&
    visible.indexOf(turn)<visible.indexOf(hit)&&visible.indexOf(hit)<visible.indexOf(end)&&
    hit.data.target===i&&hit.data.type===(action==='missile'?'force':'fire')&&
    Number.isSafeInteger(hit.data.amount)&&hit.data.amount>=f.hp[i]);
  check(eq(magic.project(view,s,before,rows),view.magic));
  const art=magic.binding(action);
  const cue=one(view.magic.events.filter(c=>c.from==='actor'&&c.to==='target'&&c.phase==='hit'&&
    c.kind===art.kind&&c.material===art.material&&c.count===(action==='missile'?slot+2:1)&&!c.targets));
  return {head,cue,i};
}
// Only a single reciprocal, measured edge. No interpolation between marks,
// retreated foes, body overlap, remembered-only tiles or assumed line of sight.
function edge(s,before,i,dm,state,head,combat=false){
  const k=s.actor,f=before.fight,m=s.members[k],prior=before.members[k],a=m.position,b=f.origins[i];
  check(f.place===m.place&&prior.place===m.place&&eq(a,prior.position)&&a[0]===b[0]&&
    Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])===1&&prior.status==='alive'&&m.status==='alive'&&
    !m.emerged&&!prior.emerged&&!m.fallen&&!prior.fallen&&canSee(before,k)&&canSee(s,k));
  const visited=has(prior.cells,b);
  check(has(prior.cells,a)&&has(m.cells,a)&&has(m.cells,b)===visited);
  for(const p of [a,b]){
    for(const play of [before,s])for(const other of ['hero','ally'])if(other!==k){
      const ally=play.members[other];
      if(ally.place===m.place)check(ally.position&&!eq(p,ally.position));
    }
  }
  const o=dm.observe(state);
  check(o.head===head&&o.play===s.play&&o.actor===k&&o.place===m.place&&eq(o.position,a)&&
    o.combat===combat&&!!s.fight===combat&&!o.pending&&!o.paused&&!o.concluded&&has(o.cells,a)&&has(o.cells,b)===visited);
  sources??={geo:G.load(G.full),marks:G.proximity().records};
  const g=sources.geo.places[m.place],r=sources.marks[f.id];
  check(sources.geo.edition===o.edition&&g.status==='measured'&&g.floor===o.floor&&
    !r.hold&&r.places.includes(m.place));
  const marks=r.marks.filter(x=>x.role==='printed-X');
  check(marks[i].onSurface&&marks[i].place===m.place&&eq(marks.map(x=>x.at),f.origins)&&
    !has(f.origins,a)&&f.origins.filter(p=>eq(p,b)).length===1);
  const pair=cells=>[a,b].map((p,j)=>{
    const row=one(cells.filter(c=>eq(c.at,p)));
    check(!row.solid&&has(row.neighbors,j?a:b));
    return row;
  });
  pair(g.cells);
  // Only an ongoing witnessed Fire Bolt can use independent native
  // combat visibility. Never loosen a travel or finishing frame.
  if(!visited)check(combat&&require('./magic-map-encounter-sight.cjs').measured(before,s,i,g));
  return {o,pair};
}
function position(view,state,before,dm,proof){
  const s=state.play,{head,i}=proof,{o,pair}=edge(s,before,i,dm,state,head);
  const entry=lookup(o.place),{registered,review}=entry;
  check(review.sight==='partial-room'&&!review.kernel&&!review.elevation);
  const [a,b]=pair(registered.samples);
  const prepared=sight.prepare(registered,review.scenic);
  const cut=sight.slice(prepared,{...o,current:true,canSee:canSee(s,s.actor)});
  check(cut&&has(cut.points,a.point)&&has(cut.points,b.point)&&
    Math.abs(a.point[0]-b.point[0])+Math.abs(a.point[1]-b.point[1])===U);
  // Ask the ordinary non-travel projection. It verifies the head, live
  // choices, registered outline, review, viewer and current visibility.
  const stamp={actor:s.actor,play:s.play,revision:s.revision,head};
  const approved=project({...entry,dm,state,stamp,session:view,canSee});
  check(approved&&eq(approved.visible.loops,cut.visible.loops)&&
    eq(approved.anchors[approved.actors[0]],[...a.point,0]));
  // Reject even a possible furnishing crossing. Use only admitted faces.
  for(const piece of approved.visible.pieces)for(const face of piece.faces){
    check([0,1].some(d=>{
      const v=face.points.map(p=>p[d]),start=a.point[d],end=b.point[d];
      return Math.max(...v)<Math.min(start,end)||Math.min(...v)>Math.max(start,end);
    }));
  }
  check(dm.head(state)===head&&lookup(o.place)===entry);
  return {start:a.point,end:b.point,place:o.place,visible:approved.visible};
}
// Optional BEFORE-render hook for a frame lacking the approved endpoint.
// Only append a private render anchor to a matching authenticated slice.
// Never add a walk point, route, portal, command or discovery. The caller
// must use the original unmodified frame if anything else fails to fit.
function placement(view,state,before,dm,projection){
  try{
    if(!candidate(view,before))return projection;
    const proof=receipt(view,state,before,dm);
    const {start,end,visible}=position(view,state,before,dm,proof);
    check(eq(projection.visible,visible)&&eq(projection.anchors[projection.actors[0]],[...start,0]));
    const point=[...end,0];
    if(has(projection.anchors,point)||projection.anchors.length>=4096)return projection;
    // Preserve the non-enumerable piece and lighting metadata for the camera.
    const result=Object.create(Object.getPrototypeOf(projection),Object.getOwnPropertyDescriptors(projection));
    Object.defineProperty(result,'anchors',{value:[...projection.anchors,point]});
    return result;
  }catch{return projection}
}
function locate(view,state,before,dm,proof){
  const {start,end,place}=position(view,state,before,dm,proof);
  check(view.frame.walk.key===hash(JSON.stringify([state.play.play,view.actor,place])).slice(0,16));
  const points=view.frame.orbit.points;
  const xy=p=>[p[0]/U,p[1]/U,0];
  const from=view.frame.actors[0],to=one(points.flatMap((p,n)=>eq(p,xy(end))?[n]:[]));
  check(eq(points[from],xy(start))&&!view.frame.actors.includes(to)&&
    !view.frame.portals.some(p=>p.point===to));
  return {from,to};
}
function candidate(view,before){
  return before?.pending?.op==='battle'&&['missile','fire-bolt'].includes(before.pending.key?.action)&&
    !!view?.magic&&view.encounter===false&&!view.pending&&!view.outcome&&!view.paused;
}
function witness(view,state,before,dm){
  try{
    if(!candidate(view,before)||!view.frame?.orbit)return [];
    const proof=receipt(view,state,before,dm),{cue}=proof;
    const {from,to}=locate(view,state,before,dm,proof);
    const scope=map.identity(view);
    if(!scope)return [];
    return [{...scope,id:cue.id,phase:'hit',mode:'path',disclosed:true,
      segments:Array.from({length:cue.count},()=>({from,to,clear:true,blocked:false,disclosed:true}))}];
  }catch{return []}
}
// Geometry alone never authorizes a frame. Both readers supply their
// own current-turn witness and independent presentation gates.
function combatEdge(s,before,i,dm,state,head){
  return edge(s,before,i,dm,state,head,true);
}
module.exports=Object.freeze({witness,placement,combatEdge});
