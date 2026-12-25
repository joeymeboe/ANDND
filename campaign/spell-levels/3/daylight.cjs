'use strict';
// PHB 2014 p. 230. Only the light contribution is returned. The host
// keeps existing ambient illumination, perception and knowledge separate.
const {ward}=require('./nondetection.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {check,subject,stamp,valid}=require('../../spell-rulings/host.cjs');
const id='daylight',seconds=3600;
function carrier(u){
  const holders=[u.heldBy,u.wornBy,u.carriedBy].filter(k=>k!==null);
  check(holders.every(valid)&&new Set(holders).size<=1&&
    typeof u.opaqueCover==='boolean');
  return holders[0]??null;
}
function origin(s,lamp,place){
  if(lamp.point)return lamp.place===place?lamp.point:null;
  const item=subject(s,lamp.target);
  if(item.destroyed||item.opaqueCover)return null;
  const k=carrier(item),source=k?subject(s,k):item;
  return source.place===place?source.position:null;
}
function light(scene,from,to){
  if(!from)return 'none';
  check(scene.cells.some(p=>key(p)===key(from))&&scene.cells.some(p=>key(p)===key(to)));
  const feet=distance(from,to);
  if(feet>120)return 'none';
  const ray=scene.ray(from,to);
  check(typeof ray?.clear==='boolean');
  return !ray.clear?'none':feet<=60?'bright':'dim';
}
// Audited single-source areas only. Do not strip immunity, high-rank
// darkness, unrelated spells, or any unreviewed area side effects.
function overlaps(s,scene,place,from){
  const ending=[];
  if(!from)return ending;
  for(const e of s.effects){
    if(!inTime(s,e)||e.suppressed||e.spell!=='darkness')continue;
    const a=e.shade;
    check(a?.reviewed===true&&Number.isSafeInteger(e.rank)&&e.rank>=2&&e.rank<=7);
    if(a.place!==place||e.rank>3)continue;
    check(a.cells?.length&&Number.isSafeInteger(e.instance)&&typeof e.caster==='string'&&
      !Object.values(s.areas??{}).some(x=>x.source?.instance===e.instance&&x.source?.caster===e.caster)&&
      !s.effects.some(x=>x!==e&&x.caster===e.caster&&x.instance===e.instance));
    const levels=a.cells.map(to=>light(scene,from,to));
    const bright=levels.includes('bright'),fringe=!bright&&levels.includes('dim');
    // Require a separate reviewed ruling when only spill light touches.
    if(fringe)check(typeof a.dimOverlap==='boolean');
    if(bright||fringe&&a.dimOverlap)ending.push(e);
  }
  return ending;
}
function inspect({s,o,u,target,scene}){
  check(o.darknessReviewed===true&&['point','object'].includes(o.kind));
  let lamp;
  if(o.kind==='object'){
    const owner=carrier(u);
    check(!owner||u.heldBy===o.actor&&key(subject(s,o.actor).position)===key(u.position));
    lamp={target};
  }else lamp={place:o.place,point:o.point};
  const from=origin(s,lamp,o.place);
  return {lamp,from,ending:overlaps(s,scene,o.place,from)};
}
function detach(s,ending){
  s.effects=s.effects.filter(e=>!ending.some(x=>x.spell===e.spell&&x.caster===e.caster&&x.instance===e.instance));
}
function apply(next,input,{lamp,ending},c){
  detach(next,ending);
  next.effects.push({spell:id,target:'@light/'+c.instance,...structuredClone(lamp),
    caster:c.actor,instance:c.instance,rank:c.rank,start:next.clock,until:next.clock+seconds,concentration:false});
}
function lamps(s,scene,e){
  check(s.revision===scene.revision&&s.revision===e.revision&&e.reviewed===true&&
    e.stamp===s.sceneStamp&&stamp(e.stamp)&&s.places?.[e.place]?.authorized===true);
  return s.effects.filter(x=>x.spell===id&&inTime(s,x)&&!x.suppressed)
    .map(lamp=>origin(s,lamp,e.place)).filter(Boolean);
}
function illuminate(s,scene,e,to){
  const values=lamps(s,scene,e).map(from=>light(scene,from,to));
  return values.includes('bright')?'bright':values.includes('dim')?'dim':'none';
}
// The world writer calls this after uncovering, moving a lit object or
// changing an audited darkness footprint. A no-op is not a new revision.
function reconcile(s,scene,e){
  const ending=lamps(s,scene,e).flatMap(from=>overlaps(s,scene,e.place,from));
  if(!ending.length)return s;
  const next=structuredClone(s);detach(next,ending);next.revision++;return next;
}
const handler=lookup=>ward({id,range:60,seconds,inspect,apply},lookup);
module.exports=Object.freeze({id,handler,illuminate,reconcile});
