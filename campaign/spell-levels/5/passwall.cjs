// PHB 2014 p. 264. The approved surface anchors a temporary tunnel.
// Never carve the source map or use new cells as permanent landing sites.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject}=require('../../spell-rulings/host.cjs');
const {graph}=require('../../spell-world/geometry.cjs');
const {location,nearest}=require('../../spell-world/relocation.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {clear}=require('../../spell-world/transition.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const S=require('../../spell-world/surfaces.cjs');
const W=require('../../spell-world/wards.cjs');
const id='passwall';
const shape=(n,cap)=>Number.isFinite(n)&&n>0&&n<=cap;
function measure(site,selection){
  const {surface,width,height,depth}=selection;
  const proof=choice(site.passwallSurfaces,surface);
  const {axis,sign,material,thickness}=proof;
  check(proof.measured===true&&['wood','plaster','stone'].includes(material)&&
    ['q','r','z'].includes(axis)&&[-1,1].includes(sign)&&
    Number.isFinite(proof.width)&&Number.isFinite(proof.height)&&
    Number.isSafeInteger(thickness)&&thickness>=5&&thickness%5===0&&
    shape(width,5)&&shape(height,8)&&shape(depth,20)&&depth%5===0&&
    depth<=thickness&&width<=proof.width&&height<=proof.height);
  const base=graph(site),face=S.point(base.position(S.point(proof.face)));
  const offset=i=>({...face,[axis]:face[axis]+sign*i});
  const interior=Array.from({length:depth/5},(_,i)=>offset(i+1));
  check(interior.every(p=>!S.has(site.cells,p)));
  const path=[face,...interior];
  if(depth===thickness){
    // A through opening needs a second existing, approved anchor. A
    // shorter bore is a recess with no fabricated connection behind it.
    check(proof.exitReviewed===true);
    path.push(S.point(base.position(offset(interior.length+1))));
  }
  return {surface,width,height,depth,interior,path,axis,hash:S.hash(proof)};
}
function inspect(s,a,f){
  const measured=measure(f.site,a);
  f.aim(measured.path[0],30,true);
  check(!Object.values(s.wards??{}).some(r=>r.place===f.place&&r.spell===id));
  return measured;
}
const spell=W.rule({id,level:5,range:30,seconds:3600,material:{id:'sesame-seeds'},inspect,apply:W.install});
function projection(s,e){
  clear(s,0);
  const row=W.get(s,e,id),{place,path,interior}=row,site=location(s,place);
  check(subject(s,e.actor).place===place);
  const current=measure(site,row);
  check(Object.keys(current).every(k=>equal(current[k],row[k])));
  const cells=[...site.cells,...interior],links=site.links.slice();
  for(let i=1;i<path.length;i++){
    for(const [from,to] of [[path[i-1],path[i]],[path[i],path[i-1]]])
      links.push({from,to,feet:5,walk:true,spread:true});
  }
  return {row,world:{...s,areas:s.areas??{},places:{...s.places,[place]:{...site,cells,links}}}};
}
// Trusted only. Resolve regular sight, disclosure and control checks on
// the host before using any projected cell in a player-facing observation.
function project(s,e){
  const {row,world}=projection(s,e);
  return structuredClone(restricted(world,row.place));
}
function owner(u){
  if(u.kind!=='object')return;
  const ids=[u.carriedBy,u.heldBy,u.wornBy].filter(k=>k!=null);
  check(!ids.length||new Set(ids).size===1&&u.occupies===false);
  return ids[0];
}
function carry(before,after,moved){
  for(const [k,u] of Object.entries(before.units)){
    if(u.kind!=='object'||![u.carriedBy,u.heldBy,u.wornBy].some(h=>moved.includes(h)))continue;
    const holder=owner(u);
    if(!holder||!moved.includes(holder))continue;
    const old=subject(before,holder),next=subject(after,holder);
    check(old.kind!=='object'&&u.place===old.place&&S.same(old.position,u.position));
    after.units[k].position={...next.position};after.units[k].place=next.place;
  }
}
// One paid leg. A vertical passage is usable only with separately
// authorized flight and a current flying allowance, never a ground stride.
function step(s,e){
  const {row,world}=projection(s,e),k=e.actor,u=subject(s,k),to=S.point(e.to);
  const fits=u.passageSize;
  check(e.kind==='walk'&&e.actor===s.turn.active&&(u.width??1)===1&&
    shape(fits?.width,row.width)&&shape(fits?.height,row.height));
  const a=row.path.findIndex(p=>S.same(p,u.position)),b=row.path.findIndex(p=>S.same(p,to));
  check(a>=0&&b>=0&&Math.abs(a-b)===1);
  if(row.axis==='z')check(e.flightBudget===true&&!s.stride&&(u.otherFlight===true||
    s.effects.some(t=>t.spell==='fly'&&t.target===k&&!t.suppressed&&inTime(s,t))));
  // Other source-bound traversal and new contacts need ordering outside
  // this adapter. Existing plain barriers and ground costs stay in force.
  check(!S.active(s,row.place).length&&!s.effects.some(t=>t.spell==='storm-sphere'&&
    t.place===row.place&&!t.suppressed&&inTime(s,t))&&!Object.values(s.wards).some(t=>t!==row&&
    t.place===row.place&&W.live(s,t))&&!Object.values(s.areas??{}).some(t=>
      S.here(t,row.place)&&t.onEntry&&S.has(t.cells,to)));
  const result=S.step(world,e,()=>{throw Error('Unresolved passage contact.')});
  const n=result.world;
  check(!result.events.length&&!n.pendingContacts&&S.same(n.units[k].position,to));
  n.places[row.place]=structuredClone(s.places[row.place]);
  if(s.areas===undefined)delete n.areas;
  carry(s,n,[k]);
  return result;
}
// Use the original casting surface for every nearest-space search. The
// host owns safe spaces, tie order and occupant precedence. Reject an
// incomplete set atomically rather than dropping an object or guessing.
function expire(s,e){
  clear(s,0);
  const early=e.kind==='dispel';
  check(early?e.succeeded===true:e.kind==='expiry');
  const row=W.get(s,e,id,!early),ids=e.order;
  check(e.safeLandings===true&&Array.isArray(ids)&&new Set(ids).size===ids.length);
  const inside=Object.keys(s.units).filter(k=>{
    const u=s.units[k];
    if(u.place!==row.place||!S.has(row.interior,u.position))return false;
    const held=owner(u);
    if(held)check(ids.includes(held));
    return !held;
  });
  check(inside.length===ids.length&&inside.every(k=>ids.includes(k)));
  const n=ids.length?nearest(s,row.place,row.path[0],ids):structuredClone(s);
  for(const k of ids){
    const p=n.units[k].position;
    check(!S.has(row.interior,p)&&!Object.values(n.areas??{}).some(t=>S.here(t,row.place)&&
      (t.barrier||t.onEntry)&&S.has(t.cells,p)));
  }
  carry(s,n,ids);
  delete n.wards[W.ref(row.instance)];n.revision++;return n;
}
module.exports={...spell,project,step,expire};
