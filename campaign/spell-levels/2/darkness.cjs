'use strict';
// PHB p. 230. A source follows its object. A completely opaque cover
// blocks the emanation without ending concentration or undoing a dispel.
const {isDeepStrictEqual:equal}=require('node:util');
const {privateRule}=require('./silence.cjs');
const {check,subject,valid,stamp,sync}=require('../../spell-rulings/host.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const Day=require('../3/daylight.cjs');
const id='darkness';
function holder(u){
  const ids=[u.carriedBy,u.heldBy,u.wornBy].filter(x=>x!==null);
  check(ids.every(valid)&&new Set(ids).size<=1&&typeof u.opaqueCover==='boolean');
  return ids[0];
}
function mask(s,source){
  let from=source.center;
  if(source.object){
    const u=subject(s,source.object);
    check(u.kind==='object'&&u.instance===source.serial&&typeof u.destroyed==='boolean');
    const owner=holder(u),body=owner?subject(s,owner):u;
    check(body.place===source.place);
    if(u.destroyed||u.opaqueCover)return {reviewed:true,place:null,cells:[]};
    from=body.position;
  }
  const cells=graph(S.geometry(s,source.place)).burst(from,15).map(S.point);
  return {reviewed:true,place:source.place,cells,dimOverlap:source.dimOverlap};
}
function inspect(s,a,f){
  check(a.lightReviewed===true&&typeof a.dimOverlap==='boolean');
  const source={place:f.place,dimOverlap:a.dimOverlap};
  if(a.object!==undefined){
    const u=subject(s,a.object),owner=holder(u);
    check(u.kind==='object'&&u.place===f.place&&stamp(u.instance)&&a.serial===u.instance&&
      !u.destroyed&&a.accessible===true&&!a.center&&(!owner||u.heldBy===a.actor&&
      S.same(u.position,s.units[a.actor].position)));
    f.aim(u.position);
    Object.assign(source,{object:a.object,serial:u.instance});
  }else source.center=f.aim(a.center);
  return {source,shade:mask(s,source)};
}
// Audited single light effects only. The host supplies measured emission
// cells for low-rank lights with no local projection of their own.
function overlaps(s,scene,shade){
  const ending=[];
  if(shade.place===null)return ending;
  for(const r of s.effects){
    if(!inTime(s,r)||r.suppressed||r.rank>2)continue;
    let light;
    if(r.spell==='continual-flame'){
      const u=subject(s,r.target);
      check(r.object===u.instance);
      const k=holder(u),anchor=k?subject(s,k):u;
      if(u.destroyed||u.opaqueCover||anchor.place!==shade.place)continue;
      light=shade.cells.filter(p=>{
        const d=distance(p,anchor.position);
        if(d>20&&(!shade.dimOverlap||d>40))return false;
        const ray=scene.ray(anchor.position,p);check(typeof ray?.clear==='boolean');return ray.clear;
      });
    }else if(['light','dancing-lights','flame-blade','moonbeam','flaming-sphere','faerie-fire'].includes(r.spell)){
      if(r.glow?.place!==undefined&&r.glow.place!==shade.place)continue;
      check(r.glow?.reviewed===true&&r.glow.place===shade.place&&Array.isArray(r.glow.cells));
      light=r.glow.cells;
    }else continue;
    check(Number.isInteger(r.rank)&&r.rank>=0&&Number.isInteger(r.instance)&&
      !s.effects.some(x=>x!==r&&r.instance===x.instance&&x.caster===r.caster));
    if(light.some(p=>S.has(shade.cells,p)))ending.push(r);
  }
  return ending;
}
function syncLight(n,scene,r){
  const ending=overlaps(n,scene,r.shade);
  n.effects=n.effects.filter(x=>!ending.includes(x));
  const day=Day.reconcile(n,scene,{reviewed:true,stamp:n.sceneStamp,revision:n.revision,place:r.source.place});
  n.effects=day.effects;
}
const rule=privateRule({id,range:['point','feet',60],duration:['timed','minute',10],components:'VM',
  material:'bat-fur-and-pitch-or-coal',inspect(s,a,f,scene){
    const data=inspect(s,a,f);
    return {...data,lights:overlaps(s,scene,data.shade).map(x=>x.instance)};
  },
  apply(s,r,{source,shade},scene){
    Object.assign(r,{anchor:true,source,shade});
    syncLight(s,scene,r);
  }});
// Use after a host movement, change of cover, or new lamp. Reprojection
// also refreshes the same shade record used by Daylight's overlap test.
function reconcile(s,scene,e){
  sync(s,e);
  check(e.kind==='light'&&e.reviewed===true&&e.lightReviewed===true&&!s.focusSave&&
    !s.pending&&!s.interrupt&&scene.revision===s.revision&&scene.id===e.place);
  const n=structuredClone(s);
  for(const r of n.effects)if(r.spell===id&&r.source?.place===e.place&&inTime(n,r)&&!r.suppressed)
    r.shade=mask(n,r.source);
  for(const r of [...n.effects])if(r.spell===id&&r.source?.place===e.place&&inTime(n,r)&&!r.suppressed&&
      n.effects.includes(r))syncLight(n,scene,r);
  if(equal(n.effects,s.effects))return s;
  n.revision++;return Links.reconcile(s,n);
}
function dark(s,place,p){
  return s.effects.some(r=>r.spell===id&&inTime(s,r)&&!r.suppressed&&r.shade?.place===place&&S.has(r.shade.cells,p));
}
function sight(s,place,path,base,pierces=false){
  check(typeof pierces==='boolean');
  const ray=Z.sight(s,place,path,base);
  return !pierces&&path.some(p=>dark(s,place,p))?{...ray,visible:false}:ray;
}
module.exports=Object.freeze({...rule,reconcile,dark,sight});
