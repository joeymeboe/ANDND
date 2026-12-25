'use strict';
// TCE 106. The six-hour dream is separate from the ten-minute cast.
// A witnessed wound settles at its own revision, before any later travel.
const {ceremony,check,valid,Conditions,subject}=require('../../dm-spell-ceremony.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {sync,choice}=require('../../spell-rulings/host.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const Focus=require('../../spell-focus.cjs');
const {party,destination,arrive}=require('../../spell-world/journey.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {location,measured}=require('../../spell-world/relocation.cjs');
const id='dream-of-the-blue-veil',level=7,seconds=21600;
function inspect(s,q,o){
  const k=q.actor,from=party(s,q),home=location(s,o.place),to=destination(s,o.to);
  const there=location(s,to.place),source=choice(s.veilOrigins,o.origin);
  check(o.kind==='dream'&&o.surveyed===true&&o.safe===true&&o.witness===k&&
    home.plane==='material'&&to.plane==='material'&&valid(home.world)&&valid(there.world)&&
    home.world!==there.world&&subject(s,k).knownWorlds?.includes(there.world)&&
    source.approved===true&&source.world===there.world&&source.place===to.place&&
    distance(measured(s,to.place,source.position),to.position)<=5280&&
    key(source.position)===key(o.anchor)&&source.kind===o.method&&source.subject===o.subject);
  if(source.kind==='born'){
    check(q.targets.includes(source.subject)&&subject(s,source.subject).willing===true);
  }else{
    check(source.kind==='item'&&source.magic===true&&s.casters[k].components.items.some(i=>
      i.owner===k&&i.id===source.subject&&i.quantity>0));
  }
  for(const {id:who} of from){
    check(!Conditions.immunities(s,who).has('unconscious')&&
      !s.effects.some(t=>t.spell===id&&t.target===who&&Conditions.inTime(s,t)));
  }
  return {from,to,world:there.world};
}
function apply(s,c,data){
  const tag='dream-'+c.instance;
  check(!Object.hasOwn(s.veilDreams??={},tag)&&Number.isSafeInteger(s.clock+seconds));
  s.veilDreams[tag]={...data,actor:c.actor,instance:c.instance,start:s.clock,until:s.clock+seconds};
  for(const member of data.from){
    if(s.casters[member.id])Focus.release(s,member.id);
    effect(s,c,member.id,seconds,{condition:'unconscious',conditionId:tag+'-'+member.id,magical:true});
  }
}
const linked=(t,r)=>t.spell===id&&t.instance===r.instance&&t.caster===r.actor;
function current(s,e){
  sync(s,e);
  const r=choice(s.veilDreams,'dream-'+e.instance);
  check(e.reviewed===true&&r.actor===e.actor&&r.instance===e.instance&&s.clock>=r.start&&s.clock<r.until);
  return r;
}
// Fold a trusted damage receipt into the already paid host transition,
// including damage absorbed entirely by temporary hit points.
function injury(s,n,e){
  const r=current(s,e),k=e.target,b=subject(s,k),u=subject(n,k);
  check(e.kind==='injury'&&e.damageConfirmed===true&&r.from.some(a=>a.id===k)&&
    n.revision===s.revision+1&&n.clock===s.clock&&n.sceneStamp===s.sceneStamp&&
    (u.hp<b.hp||(u.temp??0)<(b.temp??0)));
  const out=structuredClone(n),tag='dream-'+r.instance,group=choice(out.veilDreams,tag);
  check(equal(group,r)&&group.from.some(a=>a.id===k));
  out.effects=out.effects.filter(t=>!linked(t,r)||k!==r.actor&&t.target!==k);
  if(k===r.actor)delete out.veilDreams[tag];
  else group.from=group.from.filter(a=>a.id!==k);
  return out;
}
// The approved clock must stop exactly at this boundary. Rejoin the
// consecutive states rather than accepting an isolated expired timestamp.
function complete(s,n,e){
  const r=current(s,e),tag='dream-'+r.instance;
  check(e.kind==='wake'&&e.uninterrupted===true&&e.safe===true&&e.contactFree===true&&
    n.revision===s.revision+1&&n.clock===r.until&&n.sceneStamp===s.sceneStamp&&
    !s.interrupt&&!s.pending&&!s.review&&!s.pendingFall&&!s.pendingContacts&&!s.focusSave&&!s.travelPending&&
    n.veilDreams?.[tag]?.instance===r.instance&&location(n,r.to.place).world===r.world&&
    equal(n,require('../../spell-engine/links.cjs').advance(s,r.until-s.clock)));
  for(const {id:k} of r.from){
    const u=subject(s,k),v=subject(n,k);
    check(u.hp===v.hp&&u.temp===v.temp&&!v.dead&&v.hp>0&&Conditions.list(s,k).some(t=>
      t.id===tag+'-'+k&&t.kind==='unconscious'&&t.caster===r.actor&&t.instance===r.instance));
  }
  const out=structuredClone(n);
  out.effects=out.effects.filter(t=>!linked(t,r));
  delete out.veilDreams[tag];
  const arrived=arrive(out,r.from,r.to,e.positions);
  out.lastJourney={spell:id,instance:r.instance,arrived};
  return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[10,'minute'],range:['point','feet',20],
  target:{kind:'creature',range:20,sight:false,max:9},duration:['timed','hour',6],seconds,
  material:'veil-origin',inspect,apply}),injury,complete});

