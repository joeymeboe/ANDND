'use strict';
// PHB 2014 p. 242. The host supplies lower corners on the five-foot
// lattice. All ten-foot cubes share one fire packet, including objects.
const {isDeepStrictEqual:equal}=require('node:util');
const {instant}=require('../../spell-rulings/instant.cjs');
const {check,stamp,valid,subject}=require('../../spell-rulings/host.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const {simultaneous}=require('../../spell-engine/attacks.cjs');
const Circle=require('../5/circle-of-power.cjs');
const id='fire-storm',level=7;
function adjacent(a,b){
  const steps=['q','r','z'].map(axis=>Math.abs(a[axis]-b[axis])).filter(Boolean);
  return steps.length===1&&steps[0]===2;
}
function shape(f,a,scene){
  check(a.gridApproved===true&&Array.isArray(a.cubes)&&a.cubes.length>=2&&a.cubes.length<=10);
  const corners=a.cubes.map(f.cell),linked=[corners[0]];
  for(const p of linked)for(const q of corners)
    if(!linked.includes(q)&&adjacent(p,q))linked.push(q);
  check(linked.length===corners.length);
  const origin=f.aim(a.origin),measured=new Set(scene.cells.map(key)),full=new Set(),cells=[];
  check(scene.knownPoint(a.actor,origin));
  for(const corner of corners){
    for(let q=0;q<2;q++)for(let r=0;r<2;r++)for(let z=0;z<2;z++){
      const at=f.cell({q:corner.q+q,r:corner.r+r,z:corner.z+z});
      check(measured.has(key(at))&&!full.has(key(at)));
      full.add(key(at));
      const ray=scene.ray(origin,at);
      check(typeof ray?.clear==='boolean');
      if(ray.clear)cells.push(at);
    }
  }
  check(S.has(cells,origin));
  return {origin,cells};
}
function inspect(s,q,scene,a){
  check(!q.targets.length&&a.complete===true&&typeof a.sparePlants==='boolean');
  const f=S.frame(s,q,scene,{...a,revision:s.revision},150);
  const {origin,cells}=shape(f,a,scene),objects=[],ids=[],cover=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.dead||u.destroyed||!S.has(cells,u.position))continue;
    check((u.width??1)===1&&(u.heightCells??1)===1);
    if(a.sparePlants&&(u.type==='plant'||u.plantLife===true))continue;
    const ray=scene.ray(origin,u.position,k);
    check(typeof ray?.clear==='boolean');
    if(!ray.clear)continue;
    if(u.kind==='object'){
      check(u.simpleDamage===true&&Number.isSafeInteger(u.hp)&&u.hp>0&&
        Number.isSafeInteger(u.maxHp)&&u.maxHp>=u.hp&&typeof u.flammable==='boolean'&&
        typeof u.burning==='boolean');
      const owners=[u.wornBy,u.carriedBy,u.heldBy];
      for(const owner of owners)if(owner!==null){
        check(valid(owner));
        const holder=subject(s,owner);
        check(holder.kind!=='object'&&holder.place===a.place&&S.same(holder.position,u.position));
      }
      objects.push({id:k,loose:owners.every(x=>x===null)});
    }else{
      check(scene.entities.some(r=>r.id===k&&r.kind==='creature'&&S.same(r.position,u.position)));
      ids.push(k);cover.push(ray.cover);
    }
  }
  // A terrain patch has no generic HP. Require an explicit object or
  // creature projection when the caster has not spared vegetation.
  if(!a.sparePlants)for(const [k,v] of Object.entries(f.site.vegetation??{})){
    if(S.has(cells,v.at))check(objects.some(o=>o.id===k)||ids.includes(k));
  }
  const effect={save:{ability:'dex',half:true},damage:{type:'fire'}},selection={ids,cover};
  Saves.validate(s,q,effect,selection);
  return {origin,cells,selection,objects,auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
}
function apply(s,c,{selection:{ids,cover},objects},dc,die,scene){
  if(!ids.length&&!objects.length)return {events:[]};
  const part={type:'fire',...Roll.dice(die,10,7)};
  const events=ids.map((k,i)=>({id:k,...Circle.save(s,scene,k,
    {key:'dex',dc,cover:cover[i],magical:true,half:true,causes:[]},die)}));
  simultaneous(s,events,part,scene,die);
  for(const {id:k,loose} of objects){
    const u=s.units[k],delta=Roll.damage(u,[part]),ignited=loose&&ignite(u);
    u.hp=delta.afterHP;u.temp=delta.afterTemp;
    if(!u.hp)u.destroyed=true;
    events.push({id:k,part,delta,ignited,hp:u.hp});
  }
  return {events};
}
function handler(lookup){
  const h=instant({id,level,components:'VS',range:150,save:true,inspect,apply},lookup);
  return Object.freeze({...h,spec(row){
    check(equal(row.saves,['dexterity'])&&equal(row.damageTypes,['fire']));
    return h.spec(row);
  }});
}
const direct=handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler});
