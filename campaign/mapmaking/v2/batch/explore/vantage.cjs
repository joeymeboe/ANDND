'use strict';
// Rank a short route using registered footprints, then actually walk it.
// A predicted sight line never grants a view, movement or control.
const {isDeepStrictEqual:equal}=require('node:util');
const {prepare}=require('../../space/sight.cjs');
const {unitsPerSquare:units}=require('../../../../room-build/placement/coordinates.cjs');
const {walk}=require('./route.cjs');
function candidates(game,record,contact){
  const {registered:r,scene,review}=record;
  const actor=game.scene(),other=actor.positions[actor.actor==='hero'?'ally':'hero'];
  const samples=r.samples.filter(s=>!s.solid&&!equal(s.at,other));
  const from=samples.find(s=>equal(s.at,actor.position));
  if(!from)return [];
  const index=new Map(samples.map(s=>[String(s.at),s]));
  const prepared=prepare(r,review.scenic);
  if(!prepared)return [];
  const observed=game.dm.observe(game.state).cells;
  const known=new Set(observed.map(String));
  const rows=scene.placements.filter(p=>p.visibility==='when-visible'&&!p.hidden&&!p.secret);
  const interactions=new Set(actor.actions.filter(a=>a.op==='interact').map(a=>a.target));
  const targets=new Set(review.bindings.filter(b=>interactions.has(b.action)).map(b=>b.id));
  const queue=[[from]],seen=new Set([String(from.at)]),options=[];
  for(const route of queue){
    const sample=route.at(-1),eye=sample.point;
    const surface=prepared.positions.find(s=>equal(s.at,sample.at));
    if(!surface)continue;
    const stepped=new Set([...known,...route.map(s=>String(s.at))]);
    const accessible=surface.seen.map(i=>prepared.positions[i]).filter(s=>stepped.has(String(s.at)));
    // A visible fixed bay can complete a footprint beside an accessible
    // sample. It cannot extend a route, satisfy an exit or reveal another bay.
    const dressing=(surface.dressing??[]).filter(([x,y])=>accessible.some(({point:[u,v]})=>
      Math.abs(x-u)+Math.abs(y-v)===units));
    const display=new Set([...accessible.map(s=>String(s.point)),...dressing.map(String)]);
    const kernel=review.kernel&&r.outline.loops[0].every(([x,y],i,loop)=>{
      const [u,v]=loop[(i+1)%loop.length];
      return (u-x)*(eye[1]-y)>(v-y)*(eye[0]-x);
    });
    const covers=({rect:[x,y,w,h]})=>{
      for(let i=Math.floor(x/units);i*units<x+w;i++)for(let j=Math.floor(y/units);j*units<y+h;j++)
        if(!display.has(String([(i+.5)*units,(j+.5)*units])))return false;
      return true;
    };
    const visible=kernel?rows:rows.filter(covers);
    // An offered object can lie beyond a bend. The verifier walks back
    // to the original threshold when it lies outside the final slice.
    const offered=visible.filter(p=>targets.has(p.id));
    const bayTargets=offered.filter(p=>dressing.some(([u,v])=>{
      const [x,y,w,h]=p.rect;
      return x<u+units/2&&x+w>u-units/2&&y<v+units/2&&y+h>v-units/2;
    })).length;
    if(visible.length&&(kernel||offered.length||accessible.some(s=>equal(s.at,contact?.at))))options.push({
      at:sample.at,bayTargets,offers:offered.length,score:visible.length*100-route.length
    });
    if(route.length>=10)continue;
    for(const key of sample.neighbors){
      const next=index.get(String(key));
      if(!next||seen.has(String(key)))continue;
      if(route.length===1&&!actor.actions.some(a=>a.op==='step'&&equal(a.target,key)))continue;
      seen.add(String(key));queue.push([...route,next]);
    }
  }
  return options.sort((a,b)=>b.bayTargets-a.bayTargets||b.offers-a.offers||b.score-a.score);
}
function approach(game,geo,record,contact){
  const [best]=candidates(game,record,contact);
  return best?walk(game,geo,at=>equal(at,best.at)):null;
}
module.exports={approach};
