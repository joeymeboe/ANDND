// PHB 2014 p. 278 and the reviewed Sage Advice entry distinction.
// Spatial and save adapter only. The shared reader owns concentration.
'use strict';
const {key,distance}=require('../../spell-world/geometry.cjs');
const {area}=require('../../spell-world/movement.cjs');
const saves=require('../../spell-engine/saves.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const id='spirit-guardians',level=3;
function spec({rank,alignment}){
  check(Number.isInteger(rank)&&rank>=level&&rank<=7&&['good','neutral','evil'].includes(alignment));
  return {save:{ability:'wis',half:true},damage:{type:alignment==='evil'?'necrotic':'radiant',count:rank,sides:8}};
}
function active(s,source){
  return s.effects.some(x=>x.spell===id&&x.caster===source.caster&&x.instance===source.instance&&
    inTime(s,x)&&x.concentration&&!x.suppressed);
}
function mask(s,scene,actor){
  const origin=subject(s,actor).position;
  check(scene.revision===s.revision&&scene.cells.some(p=>key(p)===key(origin)));
  return scene.cells.filter(p=>{
    if(distance(p,origin)>15)return false;
    const ray=scene.ray(origin,p);check(typeof ray?.clear==='boolean');return ray.clear;
  });
}
function register(s,scene,name,source,exempt){
  const {caster,rank,dc}=source;
  check(active(s,source)&&!Object.hasOwn(s.areas,name)&&Number.isSafeInteger(dc)&&new Set(exempt).size===exempt.length);
  const from=subject(s,caster).position;
  for(const k of exempt){
    const u=subject(s,k),line=scene.ray(from,u.position,k);
    check(u.kind!=='object'&&!u.dead&&scene.known(caster,k)&&line?.visible===true&&line.clear===true);
  }
  const next=structuredClone(s);
  next.areas[name]={...area(mask(s,scene,caster),{exempt,movable:true,onStart:true,onEntry:true}),
    ...(s.units[caster].place?{place:s.units[caster].place}:{}),
    source:{caster,rank,instance:source.instance,spell:id},effect:{...spec(source),dc}};
  return next;
}
// Called on every caster displacement and effect boundary. Rebuilding the
// mask never generates an entry. Suppression preserves the per-turn ledger.
function refresh(s,scene,name){
  const next=structuredClone(s),a=next.areas[name];
  check(a?.source.spell===id);
  const effect=next.effects.find(e=>e.spell===id&&e.instance===a.source.instance&&e.caster===a.source.caster);
  if(!effect||effect.until<=s.clock||!effect.concentration)delete next.areas[name];
  else{
    a.suppressed=!inTime(s,effect)||!!effect.suppressed;
    const place=s.units[a.source.caster].place;
    if(place)a.place=place;
    if(!a.suppressed)a.cells=mask(s,scene,a.source.caster);
    a.onEntry=a.onStart=!a.suppressed;
  }
  return next;
}
// The duration and focus readers may already have removed the area. Iterate
// only the surviving links. Never recreate an expired mask from a queued hit.
function syncAreas(s,scene){
  let next=s;
  for(const [name,a] of Object.entries(s.areas??{})){
    if(a.source?.spell===id)next=refresh(next,scene,name);
  }
  return next;
}
function speed(s,k,base){
  check(Number.isInteger(base)&&base>=0);
  const p=subject(s,k).position;
  return Object.values(s.areas).some(a=>a.source?.spell===id&&active(s,a.source)&&
    (!a.place||a.place===s.units[k].place)&&!a.exempt.includes(k)&&a.cells.some(c=>key(c)===key(p)))?Math.floor(base/2):base;
}
function contact(s,event,draw,scene){
  const a=s.areas[event.area],k=event.subject;
  if(!a||!active(s,a.source))return [];
  check((!a.place||a.place===s.units[k].place)&&a.source.spell===id&&event.turn===s.turnNo&&!a.exempt.includes(k)&&
    (event.reason==='enter'?a.entered:a.started)[k]===event.turn&&
    a.cells.some(c=>key(c)===key(subject(s,k).position)));
  const q={actor:a.source.caster,id,rank:a.source.rank},result={ids:[k],cover:[0]};
  saves.validate(s,q,a.effect,result);
  if(saves.hasAuras(s))check(scene?.revision===s.revision&&scene.id===s.units[k].place);
  return saves.apply(s,q,a.effect,result,draw,scene);
}
module.exports={id,level,spec,register,refresh,syncAreas,speed,contact};
