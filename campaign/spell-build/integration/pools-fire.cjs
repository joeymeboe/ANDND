'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,sync,stamp}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {same,point}=require('../../spell-world/surfaces.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Circle=require('../../spell-levels/5/circle-of-power.cjs');
const {colors,outlined}=require('./pools-events.cjs');
function glow(s,scene,id){
  const u=subject(s,id);
  check(u.place===scene.id&&scene.entities.some(t=>t.id===id&&same(t.position,u.position)));
  const cells=scene.cells.filter(p=>{
    if(distance(p,u.position)>10)return false;
    const ray=scene.ray(u.position,p);
    check(typeof ray?.clear==='boolean');
    return ray.clear;
  }).map(point);
  check(cells.some(p=>same(p,u.position)));
  return {reviewed:true,place:u.place,cells};
}
function inspect(s,q,scene,a,rows){
  check(colors.includes(a.color)&&a.lightReviewed===true);
  const selection={ids:[],cover:[]},recipients=[];
  for(const {id,cover} of rows){
    const u=s.units[id];
    const t={id,glow:glow(s,scene,id)};
    if(u.kind==='object'){
      check(stamp(u.instance)&&u.destroyed===false);
      t.object=u.instance;
    }else{
      selection.ids.push(id);selection.cover.push(cover);
      t.cover=cover;
    }
    recipients.push(t);
  }
  const formula={save:{ability:'dex',half:false}};
  Saves.validate(s,q,formula,selection);
  const auras=Saves.hasAuras(s)?Saves.measure(s,formula,selection,scene):null;
  return {recipients,auras,color:a.color};
}
// Darkness dispels the whole low-rank source if any emitted light overlaps.
function overlap(s,link){
  if(link.rank>2)return false;
  const {place,cells}=link.glow;
  return s.effects.some(r=>{
    if(r.spell!=='darkness'||r.suppressed||!C.inTime(s,r))return false;
    check(r.shade?.reviewed===true&&Array.isArray(r.shade.cells));
    return r.shade.place===place&&r.shade.cells.some(p=>cells.some(q=>same(p,q)));
  });
}
function apply(s,link,plan,dc,roll,scene){
  const links=[],events=[];
  for(const {id,object,glow,cover} of plan.recipients){
    const event={id};
    events.push(event);
    if(object)event.object=object;
    else event.save=Circle.save(s,scene,id,{key:'dex',dc,cover,magical:true,half:false,causes:[]},roll).save;
    if(event.save?.passes)continue;
    links.push({...link,dc,target:id,color:plan.color,glow,...(object?{object}:{})});
    event.outlined=true;
  }
  if(links.some(r=>overlap(s,r)))s.last.local.dispelled=true;
  else s.effects.push(...links);
  return events;
}
function light(s,id){
  if(!outlined(s,id))return null;
  const u=s.units[id];
  return {place:u.place,center:point(u.position),dim:10};
}
// Refresh on a staged movement/illumination boundary before another
// observer or Darkness reader can consume the old emission cells.
function refresh(s,scene,e){
  sync(s,e);
  check(e.reviewed===true&&e.lightReviewed===true&&scene.id===e.place&&scene.revision===s.revision&&
    !s.focusSave&&!s.pending&&!s.interrupt&&!s.turn.prompt);
  const out=structuredClone(s),ended=new Set();
  for(const r of out.effects){
    if(r.spell!=='faerie-fire'||!C.inTime(s,r)||r.suppressed)continue;
    const u=subject(s,r.target);
    if(u.place!==e.place)continue;
    check(!r.object||r.object===u.instance&&!u.destroyed);
    r.glow=glow(s,scene,r.target);
    if(overlap(s,r))ended.add(r.instance);
  }
  out.effects=out.effects.filter(r=>r.spell!=='faerie-fire'||!ended.has(r.instance));
  if(equal(out.effects,s.effects))return s;
  out.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
module.exports=Object.freeze({inspect,apply,light,refresh});
