// PHB p. 260. A private perception and traversal overlay. Even an
// apparent building never creates an exit or a new reachable cell.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {clear}=require('../../spell-world/transition.cjs');
const W=require('../../spell-world/wards.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const freedom=require('../4/freedom-of-movement.cjs');
const id='mirage-arcane',level=7,seconds=10*W.day;
const senses=['sight','sound','smell','touch'];
const classes=['natural','structure'];
const tile=(r,p)=>r.tiles.find(t=>key(t.at)===key(p));
function inspect(s,a,f){
  const {feet,tiles,pieces}=a,origin=f.aim(a.origin,Number.MAX_SAFE_INTEGER,true);
  check(a.authorized===true&&a.surveyed===true&&a.complete===true&&a.shapePreserved===true&&
    a.costReviewed===true&&a.appearanceReviewed===true&&Number.isSafeInteger(feet)&&
    feet>=5&&feet<=5280&&feet%5===0&&Number.isSafeInteger(s.clock+seconds)&&
    !s.travelPending&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath);
  // The host selects a complete flat patch with surveyed terrain costs.
  // Partial vertical sections, gaps and unmeasured slopes are unresolved.
  const side=feet/5;
  const covered=f.site.cells.filter(p=>(p.z??0)===origin.z&&p.q>=origin.q&&p.q<origin.q+side&&
    p.r>=origin.r&&p.r<origin.r+side);
  const mask=new Set(covered.map(key));
  check(mask.size===side*side&&Array.isArray(tiles)&&tiles.length===mask.size&&
    new Set(tiles.map(x=>key(x.at))).size===tiles.length);
  for(const row of Object.values(s.wards??{})){
    if(row.place!==f.place||!W.live(s,row))continue;
    if(row.spell===id)check(!row.tiles.some(x=>mask.has(key(x.at))));
    if(row.spell==='temple-of-the-gods')check(!covered.some(p=>
      ['q','r','z'].every(axis=>p[axis]>=row.origin[axis]&&p[axis]<row.origin[axis]+row.feet/5)));
  }
  const costs=new Map();
  const overlay=tiles.map(({at,source,kind,visuals,terrain,base})=>{
    const p=f.cell(at);
    check(mask.has(key(p))&&classes.includes(source)&&classes.includes(kind)&&
      ['normal','difficult','blocked'].includes(terrain)&&['normal','difficult'].includes(base)&&
      senses.every(sense=>valid(visuals[sense])));
    costs.set(key(p),base==='difficult'?10:5);
    return {at:p,source,kind,base,terrain,visuals:Object.fromEntries(senses.map(k=>[k,visuals[k]]))};
  });
  for(const e of f.site.links){
    if(e.walk&&costs.has(key(e.to)))check(e.feet===costs.get(key(e.to)));
  }
  check(Array.isArray(pieces)&&new Set(pieces.map(v=>v.id)).size===pieces.length);
  const props=pieces.map(x=>{
    const at=f.cell(x.at);
    check(valid(x.id)&&mask.has(key(at))&&x.illusory===true&&x.removable===true);
    return {id:x.id,at,carrier:null};
  });
  return {origin,feet,tiles:overlay,pieces:props};
}
function apply(s,row,data){W.install(s,row,data)}
const rule=W.rule({id,level,range:null,minutes:10,seconds,inspect,apply});
function handler(lookup){
  const h=rule.handler(lookup);
  return Object.freeze({...h,spec(row){
    check(row.page===260&&equal(row.range,['point','sight',null])&&equal(row.duration,[['timed','day',10]]));
    return h.spec(row);
  }});
}
function read(s,e,expired=false){
  clear(s,0);
  const r=W.get(s,e,id,expired);
  check(r.caster===e.caster);
  return r;
}
function project(s,e){
  const r=read(s,e),u=subject(s,e.actor);
  check(e.perceived===true&&u.place===r.place&&senses.includes(e.sense)&&typeof e.truesight==='boolean'&&
    [...classes,'creature','object','equipment'].includes(e.kind));
  const t=tile(r,measured(s,r.place,e.at));
  if(!t||!classes.includes(e.kind))return null;
  check(t.source===e.kind);
  // Truesight leaves the nonvisual layers and physical interaction intact.
  // The scene, never this private layer, supplies the true appearance.
  if(e.truesight&&e.sense==='sight')return {aware:true,seeThrough:true};
  return {kind:t.kind,sense:e.sense,image:t.visuals[e.sense],aware:e.truesight};
}
function carrier(s,k){
  const u=subject(s,k);
  check(u.kind==='creature'&&Number.isSafeInteger(u.instance)&&u.instance>0);
  return {id:k,instance:u.instance};
}
function take(s,e){
  const r=read(s,e),k=e.actor,u=subject(s,k),item=r.pieces.find(p=>p.id===e.item);
  check(u.place===r.place&&e.accessible===true&&e.interactionApproved===true&&
    s.turn.active===k&&traits(s,k).canAct&&tile(r,u.position)&&item&&item.carrier===null&&
    distance(u.position,item.at)<=5);
  const next=structuredClone(s);
  next.wards[W.ref(r.instance)].pieces.find(p=>p.id===item.id).carrier=carrier(s,k);
  next.revision++;return next;
}
// Fold into the same host revision after any displacement. These props
// never enter ordinary inventory or survive a boundary crossing.
function reconcile(s){
  const next=structuredClone(s);
  for(const r of Object.values(next.wards??{})){
    if(r.spell!==id)continue;
    r.pieces=r.pieces.filter(p=>{
      if(r.until<=next.clock)return false;
      if(!p.carrier)return true;
      const u=next.units[p.carrier.id];
      return u&&u.instance===p.carrier.instance&&u.place===r.place&&tile(r,u.position);
    });
  }
  return next;
}
function step(s,e,draw){
  const r=read(s,e),k=e.actor,u=subject(s,k),to=measured(s,r.place,e.to);
  const source=tile(r,u.position),dest=tile(r,to);
  check(u.place===r.place&&(source||dest)&&e.kind==='walk'&&e.contactFree===true&&
    e.permitted===true&&dest?.terrain!=='blocked'&&!S.active(s,r.place).length&&
    !Object.values(s.areas??{}).some(x=>!x.place||x.place===r.place)&&
    !Object.values(s.units).some(x=>[x.carriedBy,x.heldBy,x.wornBy].includes(k))&&
    !Object.values(s.wards).some(x=>x!==r&&x.place===r.place&&W.live(s,x)&&
      (x.spell!==id||tile(x,to)||tile(x,u.position))));
  const site=s.places[r.place];
  const edge=site.links.find(x=>key(x.from)===key(u.position)&&key(x.to)===key(to));
  check(edge?.walk);
  let input=s;
  if(dest){
    check(edge.feet===(dest.base==='difficult'?10:5));
    // Only replace the reviewed terrain cost of the actual legal step.
    const feet=dest.terrain==='difficult'&&!freedom.active(s,k)?10:5;
    const links=site.links.map(x=>x===edge?{...x,feet}:x);
    input={...s,places:{...s.places,[r.place]:{...site,links}}};
  }
  const {world,events}=S.step(input,e,draw,r);
  check(!events.length&&key(world.units[k].position)===key(to));
  if(input!==s)world.places[r.place]=structuredClone(site);
  return reconcile(world);
}
function end(s,e){
  const expired=e.kind==='expire',r=read(s,e,expired);
  check(e.safe===true&&(expired||e.kind==='dispel'&&e.authorized===true&&e.succeeded===true));
  const n=structuredClone(s);delete n.wards[W.ref(r.instance)];n.revision++;return n;
}
module.exports=Object.freeze({id,level,handler,spec:row=>handler(()=>({})).spec(row),covers:(r,p)=>!!tile(r,p),project,take,step,reconcile,end});
