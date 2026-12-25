'use strict';
// PHB p. 277. A host-only mask: witnessing formation and spotting the
// disguised ground are specific to one observer and one casting.
const {field,separate,source}=require('./moonbeam.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='spike-growth';
const rule=field({id,range:150,material:'seven-thorns-or-twigs',seconds:600,damageTypes:['piercing'],
  inspect(s,a,f,scene){
    const center=f.aim(a.center),w=a.witnesses;
    check(a.groundReviewed===true&&Array.isArray(w)&&new Set(w).size===w.length&&w.every(k=>{
      const u=subject(s,k);return u.place===f.place&&!u.dead&&u.kind!=='object';
    }));
    const cells=f.site.cells.filter(p=>{
      if((p.z??0)!==center.z||distance(p,center)>20)return false;
      const r=scene.ray(center,p);check(typeof r?.clear==='boolean');return r.clear;
    }).map(S.point);
    check(S.has(cells,center));separate(s,id,f.place,a.actor,cells);
    return {center,cells,witnesses:w.slice()};
  },
  create(s,r,data){Object.assign(r.surface,data,{entered:{},checks:{},difficult:true})}});
function known(r,k){
  return r.surface.witnesses.includes(k)||r.surface.checks[k]===true;
}
// A host may offer this check on the approach, before voluntary entry.
// No check is required for walking blindly into a trap or forced motion.
function notice(s,e,draw){
  const r=source(s,e,id,'notice'),t=r.surface,k=e.actor,u=subject(s,k);
  check(!u.dead&&u.kind!=='object'&&!known(r,k)&&!Object.hasOwn(t.checks,k)&&
    Number.isSafeInteger(u.skills?.perception)&&!S.has(t.cells,u.position)&&S.has(t.cells,e.to)&&
    s.places[u.place].links.some(l=>l.walk&&S.same(l.from,u.position)&&S.same(l.to,e.to)));
  const n=structuredClone(s),{rolls,die}=ledger(draw);
  const {advantage,disadvantage}=u.checkModifiers?.perception??{};
  const result=abilityCheck(n,k,{dc:r.dc,mod:u.skills.perception,ability:'wis',advantage,disadvantage,
    fearInSight:e.fearInSight,guidance:e.guidance},die);
  S.source(n,e,id).surface.checks[k]=result.passes;
  n.revision++;
  return {world:Links.reconcile(s,n),result,rolls};
}
function onEnter(s,link,k,die,scene){
  const u=subject(s,k);
  check(link.spell===id&&S.active(s,u.place).includes(link)&&S.has(link.surface.cells,u.position)&&
    u.kind!=='object'&&!u.dead&&(u.width??1)===1);
  const event={id:k,instance:link.instance};
  damage(s,event,{type:'piercing',...dice(die,4,2)},{magical:true,auraScene:scene},die);
  return event;
}
const step=(...args)=>require('../../spell-engine/fields.cjs').step(...args);
module.exports=Object.freeze({...rule,step,onEnter,known,notice});
