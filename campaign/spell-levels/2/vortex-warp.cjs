'use strict';
// SCC 38. Both distances originate at the caster. The host attests to
// support and clearance at the destination separately from visibility.
const {instant,named,World,creature,Conditions,check,save}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {empty,measured,placeAll}=require('../../spell-world/relocation.cjs');
const Guardian=require('../4/guardian-of-faith.cjs');
const Sanctuary=require('../4/mordenkainens-private-sanctum.cjs');
const Forbiddance=require('../6/forbiddance.cjs');
const id='vortex-warp',level=2,target={kind:'creature',team:'other',range:90,sight:true};
function measure(s,q,scene){
  const a=named(s,q),{place,willingFail,support}=a,k=q.targets[0],range=90+30*(q.rank-2);
  check(k===a.target&&k!==q.actor&&place===s.units[q.actor].place&&scene.id===place&&scene.revision===s.revision&&
    !Conditions.traits(s,q.actor).blinded&&typeof willingFail==='boolean'&&a.arrivalReviewed===true&&
    ['surface','liquid'].includes(support)&&a.supports===true&&a.squeeze===false&&a.contactFree===true&&
    !s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.travelPending&&!s.pendingLevitation?.length);
  const u=creature(s,k,willingFail?null:'con');
  check(u.place===place&&(u.width??1)===1&&(!willingFail||u.willing===true&&a.consentReviewed===true));
  const {positions}=World.bind(scene,q.actor,{...target,range},q.targets);
  const {point:to}=World.bind(scene,q.actor,{kind:'point',range,sight:true},[],a.position);
  const from=measured(s,place,u.position);
  measured(s,place,to);
  check(key(positions[0])===key(s.units[q.actor].position)&&key(positions[1])===key(from)&&
    empty(s,place,to)&&!Guardian.occupies(s,place,to));
  // A separate contact, Forcecage escape or carried-unit transaction
  // cannot be folded into a simple relocation.
  check(!Object.values(s.units).some(v=>[v.heldBy,v.carriedBy,v.wornBy].includes(k))&&
    !Object.values(s.areas??{}).some(r=>(!r.place||r.place===place)&&(r.onEntry||r.barrier||r.movable))&&
    !Object.values(s.shelters??{}).some(r=>r.place===place)&&
    !s.effects.some(r=>(r.surface?.place===place||r.spell==='forcecage'&&r.place===place||
      r.spell==='otilukes-resilient-sphere'&&r.target===k)&&Conditions.inTime(s,r)));
  const arrivals=[{id:k,position:to}];
  placeAll(s,place,arrivals);
  const blocked=Sanctuary.blocks(s,place,'teleport',to,from)||!Forbiddance.permits(s,place,to,'teleport');
  return {place,k,willingFail,support,range,positions,arrivals,blocked};
}
function apply(s,c,m,dc,draw,scene){
  const test=m.willingFail?{passes:false,voluntary:true}:save(s,m.k,'con',dc,draw,scene).save;
  const moved=!test.passes&&!m.blocked;
  if(moved)s.units=placeAll(s,m.place,m.arrivals).units;
  return [{id:m.k,save:test,moved}];
}
module.exports=Object.freeze(instant({id,level,target,components:'VS',
  subjects:m=>m.willingFail?[]:[m.k],measure,apply}));
