// PHB 2014 p. 238. Border travel uses a separate measured place on the
// same coordinates. Expiry removes effects, never the return obligation.
'use strict';
const {check,subject,valid,sync}=require('../../spell-rulings/host.cjs');
const {die}=require('../../spell-rulings/influence.cjs');
const {traits,inTime}=require('../../spell-engine/conditions.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {reconcile}=require('../../spell-engine/links.cjs');
const {use}=require('../../../game/spell-timing.js');
const {key,distance,graph}=require('../../spell-world/geometry.cjs');
const {clear}=require('../../spell-world/transition.cjs');
const W=require('../../spell-world/wards.cjs');
const S=require('../../spell-world/surfaces.cjs');
const R=require('../../spell-world/relocation.cjs');
const gate=require('../4/gate-seal.cjs');
const {occupies}=require('../4/guardian-of-faith.cjs');
const ward=require('../6/forbiddance.cjs');
const id='etherealness',level=7,seconds=8*3600;
const point=(place,position)=>({place,position});
function blocked(s,from,to){
  return gate.blocks(s,{kind:'planar',from,to})||!ward.permits(s,to.place,to.position,'ethereal');
}
function baggage(s,k){
  const held=[],u=subject(s,k);
  for(const [name,v] of Object.entries(s.units)){
    const owners=[v.heldBy,v.carriedBy,v.wornBy].filter(t=>t!=null);
    if(!owners.includes(k))continue;
    check(v.kind==='object'&&v.occupies===false&&new Set(owners).size===1&&
      v.place===u.place&&S.same(v.position,u.position));
    held.push(name);
  }
  return held;
}
function carry(n,k,held){
  const u=n.units[k];
  for(const name of held)Object.assign(n.units[name],{place:u.place,position:{...u.position}});
}
function inspect(s,a,f){
  const k=a.actor,u=subject(s,k),{plane,ethereal}=f.site;
  check(a.rank===level&&a.self===k&&a.surveyed===true&&valid(plane)&&Number.isSafeInteger(s.clock+seconds));
  if(plane==='ethereal'||f.site.bordersEthereal===false){
    check(plane==='ethereal'||ethereal==null);
    return {failed:true};
  }
  check(!s.etherealTransit?.[k]&&!s.blinkTransit?.[k]&&!s.banishmentTransit?.[k]&&
    a.ethereal===ethereal&&valid(ethereal)&&R.location(s,ethereal).plane==='ethereal');
  const from=point(f.place,f.cell(u.position)),to=point(ethereal,from.position);
  R.measured(s,ethereal,to.position);
  // A hidden seal vetoes the paid transition without a free probe.
  if(blocked(s,from,to))return {failed:true};
  check(R.empty(s,ethereal,to.position)&&!occupies(s,ethereal,to.position)&&
    !S.has(R.location(s,ethereal).solidCells??[],to.position));
  return {plane,ethereal,position:from.position,held:baggage(s,k)};
}
function apply(s,row,data){
  if(data.failed){s.last.local.failed=true;return}
  const k=row.caster,{plane,ethereal,position,held}=data;
  s.units=R.placeAll(s,ethereal,[{id:k,position}]).units;
  carry(s,k,held);
  s.effects.push({...row,target:k,concentration:false});
  (s.etherealTransit??={})[k]={instance:row.instance,place:row.place,plane,ethereal,until:row.until};
}
const rule=W.rule({id,level,range:null,seconds,inspect,apply});
function handler(lookup){
  const h=rule.handler(lookup);
  return Object.freeze({...h,spec(row,grant){
    check(row.range.join('/')==='point/self/'&&row.duration.length===1&&
      row.duration[0].join('/')==='timed/hour/8'&&row.damageTypes.join('/')==='force'&&
      row.tags.includes('higher-slot')&&(!grant||grant.rank===level));
    return h.spec(row,grant);
  }});
}
function matches(x,k,t){
  return x.spell===id&&x.caster===k&&x.target===k&&x.instance===t.instance;
}
function transit(s,k,expired=false){
  const t=s.etherealTransit?.[k],u=subject(s,k);
  check(t&&u.place===t.ethereal&&R.location(s,t.ethereal).plane==='ethereal'&&
    R.location(s,t.place).plane===t.plane&&R.location(s,t.place).ethereal===t.ethereal);
  R.measured(s,t.ethereal,u.position);
  if(expired)check(s.clock>=t.until);
  else check(s.clock<t.until&&s.effects.some(x=>matches(x,k,t)&&!x.suppressed&&inTime(s,x)));
  return t;
}
function current(s,e){
  sync(s,e);clear(s,0);
  const t=transit(s,e.actor,e.kind==='expire');
  check(e.reviewed===true&&e.instance===t.instance&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo);
  return t;
}
function senses(s,k){
  if(!s.etherealTransit?.[k])return null;
  const t=transit(s,k);
  return {observe:t.place,visionFeet:60,gray:true,hearing:true,interact:t.ethereal};
}
// This is a ceiling on already reviewed scene observations. Neither a
// gray image nor a sound authorizes a target on the original plane.
function observe(s,e){
  sync(s,e);
  const k=e.actor,other=e.subject,u=subject(s,k),v=subject(s,other);
  const traveler=s.etherealTransit?.[k]?k:other,t=transit(s,traveler);
  check(e.reviewed===true&&e.instance===t.instance&&typeof e.sight==='boolean'&&typeof e.sound==='boolean');
  R.measured(s,u.place,u.position);R.measured(s,v.place,v.position);
  const here=u.place===t.ethereal&&v.place===t.ethereal;
  const original=k===traveler&&v.place===t.place;
  return {visible:e.sight&&(here||original&&distance(u.position,v.position)<=60),
    audible:e.sound&&(here||original),gray:original,interact:here};
}
function step(s,e){
  const t=current(s,e),k=e.actor,place=t.ethereal,u=subject(s,k),site=R.location(s,place);
  check(e.kind==='walk'&&s.turn.active===k&&e.contactFree===true&&!S.active(s,place).length&&
    !s.effects.some(x=>x.spell==='storm-sphere'&&x.place===place&&inTime(s,x)&&!x.suppressed));
  const from=u.position,to=graph(site).position(S.point(e.to));
  check(!occupies(s,place,to)&&!S.has(site.solidCells??[],to));
  const links=site.links.map(link=>{
    if(!S.same(link.from,from)||!S.same(link.to,to))return link;
    check(link.walk&&link.feet===5);
    return (from.z??0)===(to.z??0)?link:{...link,feet:10};
  });
  const held=baggage(s,k),areas=Object.fromEntries(Object.entries(s.areas??{}).filter(([,a])=>a.place===place));
  check(!Object.values(areas).some(a=>a.onEntry&&S.has(a.cells,to)));
  const projected={...s,areas,places:{...s.places,[place]:{...site,links}}};
  const {world:n,events}=S.step(projected,e,()=>{throw Error('Unresolved Ethereal contact.')});
  check(!events.length&&!n.pendingContacts&&S.same(n.units[k].position,to));
  if(s.areas)n.areas=structuredClone(s.areas);else delete n.areas;
  n.places[place]=structuredClone(site);
  carry(n,k,held);
  return n;
}
// Every supported landing is supplied in host tie order. Nonwalkable
// air is not evidence of a solid obstruction. Hold an unknown landing.
function returnPoint(s,place,p){
  const site=R.location(s,place),map=graph(site);
  map.position(p);
  check(site.landingComplete===true&&Array.isArray(site.landingOrder)&&
    new Set(site.landingOrder.map(key)).size===site.landingOrder.length&&
    Array.isArray(site.solidCells)&&site.solidCells.every(x=>map.position(x)));
  const solid=q=>S.has(site.solidCells,q)||!R.empty(s,place,q)||
    Object.values(s.units).some(x=>x.place===place&&x.kind==='object'&&x.solid===true&&
      !x.destroyed&&!x.heldBy&&!x.carriedBy&&!x.wornBy&&S.same(x.position,q));
  const candidates=site.landingOrder.map(q=>map.position(q)).filter(q=>!solid(q)&&!occupies(s,place,q));
  check(candidates.length);
  if(!solid(p)){check(S.has(candidates,p));return p}
  candidates.sort((a,b)=>distance(a,p)-distance(b,p));
  return candidates[0];
}
function arrive(s,e,draw){
  const t=current(s,e),k=e.actor,u=subject(s,k);
  check(e.kind==='expire'||e.kind==='dismiss'&&s.turn.active===k&&traits(s,k).canAct||
    e.kind==='dispel'&&e.succeeded===true);
  check(e.landingReviewed===true&&e.contactFree===true);
  const from=point(t.ethereal,u.position),to=point(t.place,u.position);
  check(!blocked(s,from,to));
  const position=returnPoint(s,t.place,u.position),feet=distance(u.position,position);
  check(!blocked(s,from,point(t.place,position))&&
    !Object.values(s.areas??{}).some(a=>S.here(a,t.place)&&(a.barrier||a.onEntry)&&S.has(a.cells,position)));
  const n=R.placeAll(s,t.place,[{id:k,position}]);
  if(e.kind==='dismiss')n.turn=use(s.turn,k,'action',0);
  carry(n,k,baggage(s,k));
  n.effects=n.effects.filter(x=>!matches(x,k,t));
  delete n.etherealTransit[k];
  const event={id:k,instance:t.instance,kind:e.kind,feet,rolls:[]};
  if(feet)damage(n,event,{type:'force',sum:2*feet},{magical:true},die(draw,event.rolls));
  n.lastEthereal=event;n.revision++;
  return reconcile(s,n);
}
module.exports=Object.freeze({id,level,handler,spec:row=>handler(()=>({})).spec(row),senses,observe,step,arrive});
