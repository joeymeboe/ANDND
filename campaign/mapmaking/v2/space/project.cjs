'use strict';
// Desktop only. Accept a pinned review and the trusted runtime's freshly
// filtered grants. Never cache an actor, a played state or projected output.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {fingerprint}=require('../../../room-build/visibility/index.cjs');
const {read}=require('../../../room-build/render/shell/surfaces.cjs');
const {inward,unitsPerSquare:step}=require('../../../room-build/placement/coordinates.cjs');
const {colors}=require('../../../room-art31.cjs');
const {geometry,slice}=require('./sight.cjs');
const check=ok=>{if(!ok)throw Error('No current sight')};
const one=rows=>rows.length===1?rows[0]:null;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

function snapshot({dm,state,stamp,scene,registered:r,review,canSee,observation:o}){
  const {actor,play,head,revision}=stamp,s=state.play,m=s.members[actor];
  check(['hero','ally'].includes(actor)&&actor===s.actor&&s.play===play&&s.revision===revision&&
    Number.isSafeInteger(revision)&&revision>=0&&dm.head(state)===head&&canSee(s,actor)===true);
  const live=dm.observe(state),view=dm.view(state),offers=dm.scene(state);
  const bound=v=>v.head===head&&v.actor===actor;
  check(bound(live)&&bound(view)&&bound(offers)&&live.play===play&&offers.play===play&&
    !view.paused&&!view.pending&&!view.outcome&&
    ['pending','combat','paused','concluded'].every(k=>live[k]===false));
  check(m.status==='alive'&&m.place===r.id&&live.place===r.id&&offers.place===r.id&&
    equal(m.position,o.position)&&equal(live.position,o.position)&&equal(offers.position,o.position)&&
    (o.cells===live.cells||o.cells.every(cell=>live.cells.some(p=>equal(cell,p))))&&live.floor===r.registration.floor&&
    live.visited.includes(r.id)&&Object.hasOwn(live.trail.visits,r.id));
  check(scene.version===1&&review.version===1&&review.sight==='partial-room'&&
    scene.room===r.id&&review.room===r.id&&review.revision===scene.revision&&
    review.digest===fingerprint(r,scene)&&equal(r.outline,scene.outline));
  function authorized({id,label},op,target,verb){
    const choice=one(offers.actions.filter(c=>c.op===op&&c.target===target));
    const current=one(view.actions.filter(c=>c.id===id));
    return choice&&current&&choice.id===id&&choice.label===label&&current.label===label&&
      choice.verb===current.verb&&(!verb||current.verb===verb);
  }
  return {live,authorized};
}

// Require the complete footprint and mesh bounds, including everything
// between triangle vertices. Never draw part of an undisclosed object.
function contains(points,[x,y,w,d]){
  if(![x,y,w,d].every(Number.isFinite)||w<=0||d<=0||x<0||y<0||x+w>512*step||y+d>512*step)return false;
  for(let i=Math.floor(x/step);i*step<x+w;i++)for(let j=Math.floor(y/step);j*step<y+d;j++){
    if(!points.some(([a,b])=>a===(i+.5)*step&&b===(j+.5)*step))return false;
  }
  return true;
}
function scenery(scene,o,{points,visible}){
  const granted=new Set(o.visible),candidates=new Map(),rows=new Map();
  for(const p of scene.placements){
    if(!granted.has(p.id)||p.hidden||p.secret||p.removed||p.visible===false||p.discovered===false||
       !['when-visible','when-revealed'].includes(p.visibility)||!contains(points,p.rect))continue;
    check(!candidates.has(p.id));
    candidates.set(p.id,p);
  }
  for(const id of [...candidates.keys()].sort()){
    const p=candidates.get(id),seen=new Set();
    let parent=p;
    while(parent&&parent.parent!=null&&!seen.has(parent)){
      seen.add(parent);parent=candidates.get(parent.parent);
    }
    if(!parent||seen.has(parent))continue;
    check(Object.hasOwn(scene.pieces,id));
    const [x,y,w,d]=p.rect;
    // Keep the accessible centers open. Apply the same fit to the tap anchor.
    const fit=scene.room==='h6a735825d26f76a'&&({
      trunk:[21,1,7,3], 'draped-furniture':[30,26,10,4],
      'coat-rack':[12,0,4,4],chair:[17,26,3,3],stove:[23,27,4,3]
    })[id];
    const [a,b,width,depth]=fit||p.rect;
    if(fit&&!contains(points,fit))continue;
    const faces=scene.pieces[id].faces.map(f=>({material:f.material,
      points:f.points.map(([u,v,z])=>{
        check(u>=x&&u<=x+w&&v>=y&&v<=y+d);
        return fit?[a+(u-x)*width/w,b+(v-y)*depth/d,z]:[u,v,z];
      })}));
    visible.pieces.push({faces});rows.set(id,fit?{...p,rect:fit,at:[a+width/2,b+depth/2,p.at[2]]}:p);
  }
  const lit=new Set(o.lit??[]);
  for(const {owner,at,tone,radius} of scene.lights){
    if(!lit.has(owner)||!rows.has(owner))continue;
    const [x,y,w,d]=rows.get(owner).rect;
    if(at[0]>=x&&at[0]<=x+w&&at[1]>=y&&at[1]<=y+d)visible.lights.push({at:[...at],tone,radius});
  }
  return rows;
}

function route(path,position,contact,samples,points){
  if(!Array.isArray(path)||!path.length||path.length>samples.length||
      !equal(path[0],position)||!equal(path.at(-1),contact.at))return null;
  const used=new Set(),steps=[];
  for(const [i,p] of path.entries()){
    const sample=one(samples.filter(s=>!s.solid&&equal(s.at,p)));
    if(!sample||used.has(sample)||!points.some(q=>equal(q,sample.point))||
       i&&!sample.neighbors.some(prev=>equal(prev,path[i-1])))return null;
    used.add(sample);steps.push([...sample.point,0]);
  }
  return steps;
}
function build(request){
  const {live,authorized}=snapshot(request);
  const {scene,observation:o,review}=request;
  const r=require('../../../dm-house-crossings43.cjs').registeredFloor(request.registered);
  const prepared=geometry(r,review.scenic,request.walk===true);
  const current=slice(prepared,o);
  if(!current)return null;
  const {points,here,visible}=current;
  if(review.finish!=null)visible.finish=review.finish;
  if(review.bearing!=null&&review.bearing!=='south')visible.bearing=review.bearing;
  // The full room supplies geometry only. Recheck every furnishing's
  // visibility and every active offer against this decision.
  const rows=scenery(scene,o,{visible,points:current.display??points});
  const anchors=[[...here.point,0]],portals=[],used=new Set();
  function anchor(p){
    const i=anchors.findIndex(v=>equal(v,p));
    return i>=0?i:anchors.push(p)-1;
  }
  function add(c,point,at,steps){
    check(!used.has(c.id));used.add(c.id);
    portals.push({choice:c.id,label:c.label,available:true,point:anchor(point),at,steps});
  }
  for(const c of o.choices??[]){
    const p=rows.get(c.placement);
    if(!p||!p.access?.length||
       !one(review.bindings.filter(b=>b.id===p.id&&b.action===c.key)))continue;
    const a=one(r.actions.filter(a=>a.key===c.key&&a.visual===true&&
      ['inspect','check','place','take','signal'].includes(a.op)));
    if(!a||!authorized(c,'interact',c.key,a.op))continue;
    const side=p.wall??({north:'south',south:'north',east:'west',west:'east'})[p.face];
    const [nx,ny]=inward[side],[x,y,z]=p.at,[dx,dy,dz]=p.offset,[left,top,w,d]=p.rect;
    const q=[x+dx+nx*w/2,y+dy+ny*d/2,z+dz+p.height*.55];
    if(q[0]>=left&&q[0]<=left+w&&q[1]>=top&&q[1]<=top+d&&q[2]>=0&&q[2]<=18)add(c,q,null,[]);
  }
  // Only a live, known passage can cut its measured doorway in a visible
  // wall. Unmeasured transfers keep their landing markers.
  const landings=new Map();
  for(const c of o.exits??[]){
    const contact=one(r.contacts.filter(t=>t.token===c.token&&t.origin===r.id&&
      t.permission==='reader-only'&&['cardinal','transfer','offset'].includes(t.measure.kind)));
    const source=one(live.exits.filter(e=>e.token===c.token&&e.id===c.id));
    if(!contact||!source||!live.known.includes(c.token)||live.trail.exits[c.token]!==c.label||
       !authorized(c,'go',c.token)||!equal(c.path,source.path))continue;
    const path=source.path??(equal(o.position,contact.at)?[o.position]:null);
    const walk=route(path,o.position,contact,r.samples,points);
    if(!walk||!equal(walk.at(-1).slice(0,2),contact.point))continue;
    const {edge,aperture}=contact.measure;
    if(request.walk&&contact.measure.kind==='cardinal'&&aperture&&
       ['door','doorway','passage'].includes(contact.mode)&&
       visible.walls.some(w=>equal(w,edge))&&!visible.openings.some(v=>equal(v.edge,edge))){
      const steps=walk.slice(1).map(p=>({actor:0,point:anchor(p)}));
      visible.openings.push({edge,center:aperture.center,span:aperture.span});
      add(c,[...aperture.center,3],anchor(walk.at(-1)),steps);
      continue;
    }
    const k=contact.point.join(',');
    if(!landings.has(k))landings.set(k,[]);
    landings.get(k).push({c,walk});
  }
  for(const group of landings.values())for(const [i,{c,walk}] of group.entries()){
    const [x,y]=walk.at(-1),angle=i*2*Math.PI/group.length,radius=group.length===1?0:3;
    const steps=walk.slice(1).map(p=>({actor:0,point:anchor(p)}));
    add(c,[x+radius*Math.cos(angle),y+radius*Math.sin(angle),5],
      group.length===1?anchor(walk.at(-1)):null,steps);
  }
  read(visible,colors);
  check(request.dm.head(request.state)===request.stamp.head);
  const result={scene:digest(visible),visible,anchors,actors:[0],portals};
  // Runtime can attach approved wall cuts by placement. Never serialize IDs.
  Object.defineProperty(result,'pieceIds',{value:[...rows.keys()]});
  return result;
}
function project(request){
  try{return build(request)}catch{return null}
}
module.exports={project};
