'use strict';
// Optional current-reader hook. No side effects on the ordinary renderer,
// no second camera and no new movement or picking indices. A fresh caller
// supplies a private scratch record for this synchronous handle() only.
const {isDeepStrictEqual:equal}=require('node:util');
const {inSquares}=require('./room-build/placement/coordinates.cjs');
const magic=require('./magic-session.cjs');
const map=require('./magic-map.cjs');
const battle=require('./magic-map-battle.cjs');
const {zeroTier}=require('./reply-limits.cjs');
const check=ok=>{if(!ok)throw Error('Map attachment unavailable')};
function begin(request,view,state,before,dm){
  try{
    if(!request?.open||before?.pending?.op!=='battle'||
      !['missile','fire-bolt'].includes(before.pending.key?.action)||view.encounter!==false||
      view.pending||view.paused||view.outcome||state.play.fight)return;
    const head=dm.head(state),s=state.play,stamp=view.stamp;
    const rows=dm.resolve(state,{play:s.play,edition:dm.revision,rules:dm.rules,revision:s.revision,head});
    const packet=magic.project(view,s,before,rows);
    if(!packet?.events.some(c=>c.phase==='hit'))return;
    // This provisional packet never enters the reply. MagicSession.attach
    // remains the authority after normal frame sizing and journal checks.
    const provisional={...view,magic:packet};
    let used=false;
    return function prepare(projection){
      try{
        check(request.open&&!used&&projection?.walk&&dm.head(state)===head);
        used=true;
        const placed=battle.placement(provisional,state,before,dm,projection);
        const extra=placed===projection?null:placed.anchors.at(-1);
        const pending=request.stage={stamp,head,packet};
        // Already present or refused. Only witness() can distinguish these.
        if(!extra)return;
        check(placed.anchors.length===projection.anchors.length+1&&placed.walk===projection.walk&&
          placed.portals===projection.portals&&placed.actors===projection.actors);
        return function capture(frame,pair){
          try{
            check(request.open&&request.stage===pending&&!pending.extra&&dm.head(state)===head&&
              frame.walk===projection.walk&&frame.orbit?.points.length<4096&&
              pair.width===frame.width&&pair.height===frame.height);
            const views=pair.views([extra]);
            check(views.length===2&&views.every((v,i)=>v.image===frame.views[i].image&&
              v.points.length===1&&v.points[0].length===2&&v.points[0].every(Number.isFinite)));
            pending.extra={orbit:frame.orbit,views:frame.views,point:inSquares(extra),
              screen:views.map(v=>v.points[0])};
          }catch{/* Preserve the complete ordinary frame. */}
        };
      }catch{return undefined}
    };
  }catch{return undefined}
}
function observe(request,view,state,before,dm){
  const pending=request?.stage;
  if(!pending)return;
  delete request.stage;
  try{
    check(request.open&&pending.stamp===view.stamp&&pending.head===dm.head(state)&&
      equal(view.magic,pending.packet));
    const base=view.frame,e=pending.extra;
    let frame=base;
    if(e){
      check(base.orbit===e.orbit&&base.views===e.views);
      frame={...base,orbit:{...base.orbit,points:[...base.orbit.points,e.point]},
        views:base.views.map((v,i)=>({...v,points:[...v.points,e.screen[i]]}))};
    }
    const rows=battle.witness({...view,frame},state,before,dm);
    if(rows.length!==1)return;
    request.battle={base,frame,rows};
  }catch{/* Refusal means compact. No private fallback information. */}
}
function deliver(request,view,peer){
  const ordinary=()=>map.attach(view,peer,zeroTier,request.rows);
  const hit=request.battle;
  if(!hit||view.frame!==hit.base)return ordinary();
  try{
    // The outer session may still have attached preferences, or removed
    // the frame. Decide only now, after the full writer succeeded.
    const result=map.attach({...view,frame:hit.frame},peer,zeroTier,request.rows.concat(hit.rows));
    if(map.read(result)?.items.some(x=>x.id===hit.rows[0].id&&x.legs))return result;
  }catch{/* A missing witness cannot leave even a raster endpoint. */}
  return ordinary();
}
module.exports=Object.freeze({begin,observe,deliver});
