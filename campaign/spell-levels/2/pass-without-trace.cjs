'use strict';
// PHB p. 264. A moving veil around the caster. Selection is fixed at cast
// time, coverage is live. This spell never sets hidden or reveals a trail.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature}=require('../../dm-spell-instant.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const id='pass-without-trace';
function inspect(s,q,o,scene,frame){
  check(equal(o.subjects,q.targets)&&scene.id===o.place&&scene.revision===s.revision&&
    key(s.units[q.actor].position)===key(frame.positions[0]));
  for(const [i,k] of q.targets.entries()){
    const u=creature(s,k);
    check(u.place===o.place&&key(u.position)===key(frame.positions[i+1]));
  }
  return frame.positions;
}
function apply(s,c){
  for(const target of c.targets)s.effects.push({spell:id,caster:c.actor,target,rank:c.rank,
    instance:c.instance,concentration:true,start:s.clock,until:s.clock+3600});
}
function covered(s,k,scene){
  const u=s.units[k];
  check(u&&scene?.revision===s.revision&&scene.id===u.place&&s.places?.[u.place]?.authorized===true);
  const measured=x=>scene.entities.some(a=>a.id===x&&a.kind==='creature'&&
    key(a.position)===key(s.units[x].position));
  return s.effects.some(r=>{
    if(r.spell!==id||r.target!==k||r.suppressed||!Conditions.inTime(s,r))return false;
    const caster=s.units[r.caster];
    if(caster?.place!==u.place||distance(caster.position,u.position)>30)return false;
    check(measured(k)&&measured(r.caster));
    if(r.caster===k)return true;
    const ray=scene.ray(caster.position,u.position,k);
    check(typeof ray?.clear==='boolean');
    return ray.clear;
  });
}
// Only block mundane tracking. Magical tracking must still pass its own
// checks. Receipt of the bonus never guarantees a successful Hide action.
function benefits(s,k,scene){
  const active=covered(s,k,scene);
  return {stealth:active?10:0,preventsMundaneTracking:active,leavesNoTraces:active};
}
// The host owns action economy, the staged check, and any witness response.
function stealth(s,e,scene,draw){
  sync(s,e);
  check(e.reviewed===true&&e.kind==='stealth'&&Number.isSafeInteger(e.mod));
  const {stealth:bonus}=benefits(s,e.actor,scene);
  return require('../../spell-support.cjs').abilityCheck(s,e.actor,{ability:'dex',dc:e.dc,mod:e.mod+bonus,
    advantage:e.advantage,disadvantage:e.disadvantage,guidance:e.guidance,fearInSight:e.fearInSight},draw);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],material:'mistletoe-ash-and-spruce',
  range:['point','self',null],target:{kind:'creature',range:30,sight:false,max:1e6},focus:true,
  duration:['timed','hour',1],seconds:3600,inspect,apply}),covered,benefits,stealth});
