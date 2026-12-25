'use strict';
// PHB 2014 p. 216. The entire successful weapon attack must actually
// lower HP to 50 or less. No saving throw and no melee-only requirement.
const {smite}=require('../shared/bonus.cjs');
const {location,measured,nearest}=require('../../spell-world/relocation.cjs');
const Focus=require('../../spell-focus.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const id='banishing-smite';
const check=ok=>{if(!ok)throw Error('Unresolved banishment.')};
function prepare(s,target,link){
  const u=s.units[target],site=location(s,u.place);
  check(s.units[link.caster].place===u.place&&!s.banishments?.[target]&&Number.isSafeInteger(u.hp)&&u.hp>0&&
    typeof site.plane==='string'&&site.plane&&typeof u.nativePlane==='string'&&u.nativePlane);
  measured(s,u.place,u.position);
  if(site.plane!==u.nativePlane){
    const home=u.nativeAnchor;
    check(home?.reviewed===true&&location(s,home.place).plane===u.nativePlane);
    measured(s,home.place,home.position);
  }
}
function resolve(s,link,target,before){
  const u=s.units[target];
  if(u.hp>=before.hp||u.hp>50||u.dead)return {banished:false};
  const {place,position,nativePlane,nativeAnchor}=u;
  if(location(s,place).plane!==nativePlane){
    // Only a measured and already authorized home anchor can receive it.
    const moved=nearest(s,nativeAnchor.place,nativeAnchor.position,[target]);
    s.units[target]=moved.units[target];
    return {banished:true,returnedHome:true};
  }
  const inside='demiplane-'+link.instance;
  check(!s.places[inside]);
  (s.banishments??={})[target]={caster:link.caster,instance:link.instance,place,position,inside};
  u.place=inside;delete u.position;
  Object.assign(link,{target,condition:'incapacitated',conditionId:id+'-'+link.instance+'-'+target});
  if(s.casters[target])Focus.release(s,target);
  return {banished:true,returnedHome:false};
}
// Before persistence after every release, replacement or expiry. Restore
// the original standing cell when free, otherwise the nearest approved one.
function reconcile(s){
  let out=structuredClone(s);
  for(const [target,b] of Object.entries(s.banishments??{})){
    if(s.effects.some(e=>e.spell===id&&e.target===target&&e.caster===b.caster&&
      e.instance===b.instance&&inTime(s,e)))continue;
    check(out.units[target].place===b.inside);
    out=nearest(out,b.place,b.position,[target]);
    delete out.banishments[target];
  }
  return out;
}
module.exports=Object.freeze({...smite({id,level:5,type:'force',count:5,sides:10,
  melee:false,prepare,resolve}),reconcile});
