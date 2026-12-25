'use strict';
// A current witnessed impact can authorize exactly two already observed
// squares. No travel reader, previous frame, encounter roster or picks.
const {isDeepStrictEqual:eq}=require('node:util');
const {hash,canonical}=require('../game/area.js');
const magic=require('./magic-session.cjs');
const map=require('./magic-map.cjs');
const battle=require('./magic-map-battle.cjs');
const lookup=require('./mapmaking/v2/release/catalog.cjs').lookup();
const sight=require('./mapmaking/v2/space/sight.cjs');
const {unitsPerSquare:U}=require('./room-build/placement/coordinates.cjs');
const shell=require('./room-build/render/shell/index.cjs');
const furnished=require('./room-orbit-furnished.cjs');
const {zeroTier}=require('./reply-limits.cjs');
const check=ok=>{if(!ok)throw Error('No current combat view')};
const one=list=>{check(list.length===1);return list[0]};
const empty=v=>v.encounter===true&&v.frame===null&&v.chart===null&&!v.stepReceipt&&
  !v.magicMap&&!v.outcome&&v.pending===false&&v.paused===false;

function receipt(view,state,before,dm){
  const s=state.play,k=view.actor,f=before.fight,g=s.fight;
  const {key:cmd,label,op}=before.pending,{action,key:i}=cmd;
  const missile=action==='missile',slot=cmd.slot??1;
  check(empty(view)&&op==='battle'&&(missile||action==='fire-bolt')&&
    Object.keys(cmd).every(key=>key==='action'||key==='key'||missile&&key==='slot')&&
    Number.isSafeInteger(slot)&&slot>=1&&slot<=7&&Number.isSafeInteger(i)&&i>=0&&
    ['hero','ally'].includes(k)&&!s.pending&&!state.battle?.active&&state.revision===dm.revision&&
    s.play===before.play&&s.revision===before.revision+1&&view.revision===s.revision);
  // Native, stationary combat only. A pursued or restored enemy no longer
  // has an authoritative position at its initial mark.
  for(const p of [before,s]){
    const h=p.fight;
    check(p.actor===k&&!p.ending&&!p.withdrawn&&!p.pursuit&&!p.sheets[k].cards&&p.sheets[k].hp>0&&
      !h.board&&!h.reaction&&h.order[h.index]===k&&h.party.includes(k)&&h.lead===k&&
      !p.cleared[h.slot]&&!p.npc['active.'+h.slot]&&h.hp.length===h.origins.length&&
      h.hp.every(n=>Number.isSafeInteger(n)&&n>=0));
  }
  check(!f.used&&g.used===true&&f.hp[i]>0&&g.hp.some(n=>n>0)&&
    ['id','slot','place','order','index','round','party','origins'].every(key=>eq(f[key],g[key])));
  if(missile){
    const a=before.sheets[k],b=s.sheets[k];
    check(a.prepared.includes('magic-missile')&&a.slots[slot-1]>0&&
      eq(b.slots,a.slots.map((n,j)=>j===slot-1?n-1:n)));
  }else check(before.sheets[k].cantrips.includes('fire-bolt')&&eq(before.sheets[k].slots,s.sheets[k].slots));
  const head=dm.head(state);
  check(view.stamp===hash(canonical([s.play,s.revision,head])));
  const rows=dm.resolve(state,{play:s.play,edition:dm.revision,rules:dm.rules,revision:s.revision,head});
  const seen=rows.filter(r=>r.line&&r.audience?.includes(k));
  const turn=one(seen.filter(r=>r.cause==='turn'));
  const hit=one(seen.filter(r=>/^attack(?:\.\d+)?$/.test(r.cause)));
  check(turn.target===k&&turn.line===label+'.'&&seen.indexOf(hit)>seen.indexOf(turn)&&
    hit.target===k&&hit.cause==='attack'&&hit.data.target===i&&hit.data.type===(missile?'force':'fire')&&
    Number.isSafeInteger(hit.data.amount)&&hit.data.amount>0);
  // Damage is only a consistency check after the public attack receipt.
  check(eq(g.hp,f.hp.map((hp,j)=>j===i?Math.max(0,hp-hit.data.amount):hp))&&
    eq(view.magic,magic.project(view,s,before,rows))&&!view.magic.active.length);
  const cue=one(view.magic.events),art=magic.binding(action);
  check(cue.from==='actor'&&cue.to==='target'&&cue.phase==='hit'&&!cue.targets&&
    cue.kind===art.kind&&cue.material===art.material&&cue.count===(missile?slot+2:1));
  return {i,head,cue};
}

function geometry(view,state,before,dm,{i,head}){
  const s=state.play,k=s.actor;
  const {o,pair}=battle.combatEdge(s,before,i,dm,state,head);
  const v=dm.view(state),current=dm.scene(state);
  check(o.combat===true&&o.pending===false&&o.paused===false&&o.concluded===false&&
    o.visited.includes(o.place)&&Object.hasOwn(o.trail.visits,o.place)&&
    current.head===head&&current.combat===true&&current.actor===k&&current.play===s.play&&
    current.place===o.place&&eq(current.position,o.position)&&v.head===head&&v.actor===k&&
    !v.pending&&!v.paused&&!v.outcome&&eq(v.actions.map(({id,label,verb})=>({id,label,verb})),view.actions));
  const entry=lookup(o.place),{registered:r,review,scene}=entry;
  check(r.registration.floor===o.floor&&review.sight==='partial-room'&&!review.kernel&&
    !review.preview&&!r.outline.preview&&!review.elevation&&!review.frontage&&!review.lowEdges);
  const [a,b]=pair(r.samples);
  // prepare() proves geometric sight, never authority. The combat observer
  // above binds both cells to the active viewer before and after the hit.
  const {positions}=sight.prepare(r);
  const eye=one(positions.filter(p=>eq(p.at,a.at)));
  check(eye.seen.some(n=>eq(positions[n].at,b.at))&&eq(eye.point,a.point)&&
    Math.abs(a.point[0]-b.point[0])+Math.abs(a.point[1]-b.point[1])===U);
  // Conservatively hold a leg intersecting any stock footprint. No
  // condition, visibility flag or discovery can turn a blocker into a grant.
  for(const p of scene.placements){
    const [x,y,w,d]=p.rect;
    check([x,y,w,d].every(Number.isFinite)&&w>0&&d>0&&
      [0,1].some(j=>Math.max(a.point[j],b.point[j])<p.rect[j]||
        Math.min(a.point[j],b.point[j])>p.rect[j]+p.rect[j+2]));
  }
  // Translate this exact pair to a local origin. Preserve direction but
  // disclose neither the room extent nor the absolute coordinates.
  const lo=a.point.map((n,j)=>Math.min(n,b.point[j])-U/2);
  const anchors=[a,b].map(p=>[...p.point.map((n,j)=>n-lo[j]),0]);
  const [w,d]=a.point.map((n,j)=>Math.abs(n-b.point[j])+U);
  const visible={version:1,loops:[[[0,0],[w,0],[w,d],[0,d]]],
    walls:[],partitions:[],openings:[],lights:[],pieces:[]};
  if(review.finish!==undefined)visible.finish=review.finish;
  check(dm.head(state)===head&&lookup(o.place)===entry);
  return {anchors,visible};
}

// Rendering is deferred until the writer succeeds. Only the approved crop
// and public bindings survive preview. Neither the DM nor the play is kept.
function observe(request,view,state,before,dm,width){
  if(!request?.open||!request.magicBattle||request.encounter||![320,390].includes(width))return;
  try{
    const proof=receipt(view,state,before,dm);
    const crop=geometry(view,state,before,dm,proof);
    request.encounter={view,width,crop,actor:view.actor,stamp:view.stamp,packet:structuredClone(view.magic)};
  }catch{/* Preserve the original compact reply. */}
}
function draw({width,crop:{anchors,visible},stamp,actor:viewer},session){
  // Supply a visual-only raster reader to the standard orbit encoder.
  // The normal travel delivery gate remains closed throughout combat.
  const reader=furnished.create({frame(){
    const pair=shell.render(visible,width);
    return {width,height:pair.height,actors:[0],views:pair.views(anchors),portals:[]};
  }});
  const frame=reader.frame({visible,anchors,portals:[],house:{frame:null},session},true,zeroTier);
  const key=hash(JSON.stringify([stamp,viewer,frame.orbit.points])).slice(0,16);
  return {...frame,battle:{v:1,key,stamp,viewer}};
}
function deliver(request,view,peer){
  const data=request?.encounter;
  if(!data)return view;
  delete request.encounter;
  try{
    check(request.open&&request.magicBattle&&peer.magicBattle===1&&map.negotiate(peer).magicBattle===1&&
      data.view===view&&empty(view)&&data.stamp===view.stamp&&data.actor===view.actor&&eq(data.packet,view.magic));
    const frame=draw(data,view),result={...view,frame},scope=map.identity(result);
    check(scope&&Buffer.byteLength(JSON.stringify(frame))<=zeroTier.frame);
    const cue=data.packet.events[0];
    const segments=Array.from({length:cue.count},()=>({from:0,to:1,clear:true,blocked:false,disclosed:true}));
    const out=map.attach(result,peer,zeroTier,[{...scope,id:cue.id,phase:'hit',mode:'path',disclosed:true,segments}]);
    const item=one(map.read(out).items);
    check(item.id===cue.id&&eq(item.legs,segments.map(()=>[0,1])));
    return out;
  }catch{return view}
}
module.exports=Object.freeze({observe,deliver});
