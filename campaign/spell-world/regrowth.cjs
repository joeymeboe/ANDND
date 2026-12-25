'use strict';
// PHB 271. Private identity join for a field touch already adjudicated by
// the host. The caller supplies a choice key, never anatomy or a part ID.
const {check,choice,valid,stamp,subject,sync}=require('../spell-rulings/host.cjs');
const {present}=require('../spell-rulings/knowledge.cjs');
const {inTime,traits}=require('../spell-engine/conditions.cjs');
const {physical}=require('../spell-levels/2/immovable-object.cjs');
const {bind}=require('./targets.cjs');
const {restricted}=require('./space.cjs');
const {graph,key}=require('./geometry.cjs');
const {isDeepStrictEqual:eq}=require('node:util');

function wounds(t){
  const ids=t.missingLimbs??[],registry=t.limbWounds;
  check(Array.isArray(ids)&&ids.every(valid)&&new Set(ids).size===ids.length&&
    registry&&eq(Object.keys(registry).sort(),ids.slice().sort()));
  const rows=ids.map(limb=>{
    const {injury,serial}=registry[limb];
    check(valid(injury)&&(serial===null||stamp(serial)));
    return {limb,injury,serial};
  });
  check(new Set(rows.map(x=>x.injury)).size===rows.length);
  const found=rows.filter(x=>x.serial!==null);
  check(new Set(found.map(x=>x.serial)).size===found.length);
  return rows;
}
function capture(s,target){
  const t=subject(s,target);
  return t.limbWounds===undefined?{}:{regrowth:wounds(t)};
}
function restore(t,limb){
  t.missingLimbs=t.missingLimbs.filter(x=>x!==limb);
  delete t.limbWounds[limb];
}
// Each paid copy owns its original injuries and its own two-minute
// threshold. Sharing the HP cadence does not backdate a later injury.
function timed(t,active,from,to){
  if(t.limbWounds===undefined)return;
  for(const e of active){
    if(!e.regrowth||from>=e.start+120||to<e.start+120)continue;
    for(const current of wounds(t))
      if(e.regrowth.some(x=>eq(current,x)))restore(t,current.limb);
  }
}
function reattach(s,cmd,lookup,scene){
  sync(s,cmd);
  const k=cmd.actor;
  check(Object.keys(cmd).sort().join(',')==='actor,key,revision,stamp'&&
    s.context==='field'&&s.turn.active===k&&s.casters[k]?.actor===k&&!s.encounter&&!s.fight&&
    !s.fieldHost&&!s.inventory&&!s.ledger&&!s.spellLedger&&!s.stride&&present(s,k)&&traits(s,k).canAct);
  require('./transition.cjs').clear(s,0);
  const a=choice(lookup(s,k),cmd.key),u=subject(s,k),t=subject(s,a.target);
  check(a.actor===k&&a.revision===s.revision&&a.stamp===s.sceneStamp&&a.spell==='regenerate'&&
    a.reviewed===true&&a.exclusive===true&&a.touch===true&&a.costSettled===true&&
    scene.id===a.place&&scene.revision===s.revision&&u.place===a.place&&t.place===a.place&&
    u.hp>0&&!u.dead&&!t.dead&&present(s,a.target)&&scene.known(k,a.target)&&scene.known(k,a.item));
  const rows=s.effects.filter(e=>e.spell===a.spell&&e.target===a.target&&e.caster===k&&
    e.instance===a.instance&&e.rank===7&&!e.suppressed&&inTime(s,e));
  check(rows.length===1&&rows[0].start<=s.clock&&s.clock<rows[0].start+120);
  const w=wounds(t).find(x=>x.limb===a.limb);
  check(w&&w.injury===a.injury&&w.serial===a.serial&&stamp(w.serial)&&rows[0].regrowth?.some(x=>eq(x,w)));
  const part=physical(s,a.item,w.serial,Number.MAX_SAFE_INTEGER,k);
  check((!part.owner||part.owner===a.target||part.owner===k)&&eq(part.severed,{target:a.target,limb:w.limb,injury:w.injury})&&
    !part.attached&&!part.secured&&!part.items?.length&&!part.conditions?.length&&
    !s.effects.some(e=>e.target===a.item||e.caster===a.item)&&
    !Object.values(s.units).some(v=>[v.heldBy,v.carriedBy,v.wornBy,v.attached].includes(a.item)));
  const b=bind(scene,k,{kind:'creature',range:5,sight:false},[a.target]);
  check(key(b.positions[0])===key(u.position)&&key(b.positions[1])===key(t.position)&&
    key(scene.entities.find(x=>x.id===a.item&&x.kind==='object')?.position??{})===key(part.position));
  const g=graph(restricted(s,a.place));
  if(key(u.position)!==key(t.position))check(g.edge(u.position,t.position)?.walk===true);
  const out=structuredClone(s);
  restore(out.units[a.target],w.limb);
  for(const list of [out.units[k].held,out.units[k].items])list.splice(list.indexOf(a.item),1);
  delete out.units[a.item];
  out.revision++;
  return out;
}
module.exports={capture,timed,reattach};
