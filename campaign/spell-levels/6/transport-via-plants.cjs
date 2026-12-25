// PHB 2014 p. 283. A one-way opening between two measured, large plants.
// The ambiguous small exit case remains gated. No implicit crossing.
'use strict';
const {check,begin,subject,choice,sync}=require('../../spell-rulings/host.cjs');
const {location,measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='transport-via-plants',level=6;
function endpoint(s,k){
  const p=choice(s.plants,k);
  check(p.inanimate===true&&p.largeOrLarger===true&&p.alive===true);
  measured(s,p.place,p.position);return p;
}
function endpoints(s,pair){
  const from=endpoint(s,pair.from),to=endpoint(s,pair.to);
  const plane=location(s,from.place).plane;
  check(pair.from!==pair.to&&typeof plane==='string'&&plane===location(s,to.place).plane&&
    pair.permitted===true&&pair.stamp===s.sceneStamp&&pair.revision===s.revision);
  return {from,to};
}
function apply(s,e,pair){
  const next=begin(s,e,id,level,0,0),u=subject(s,e.actor);
  const {from,to}=endpoints(s,pair);
  check(u.place===from.place&&distance(u.position,from.position)<=10&&pair.clear===true&&
    u.knownPlants.includes(pair.to)&&pair.actor===e.actor);
  (next.linksBySpell??={})[e.instance]={from:pair.from,to:pair.to,until:s.clock+6,
    origin:key(from.position),exit:key(to.position),start:from.place,end:to.place};
  return next;
}
function cross(s,e,pair){
  sync(s,e);
  const link=choice(s.linksBySpell,e.instance),u=subject(s,e.actor);
  check(s.clock<link.until&&link.from===pair.from&&link.to===pair.to);
  const {from,to}=endpoints(s,pair);
  check(pair.actor===e.actor&&pair.canEnter===true&&link.origin===key(from.position)&&link.exit===key(to.position)&&
    link.start===from.place&&link.end===to.place&&u.place===from.place&&distance(u.position,from.position)<=5&&
    !u.dead&&Number.isSafeInteger(u.remaining)&&u.remaining>=5&&to.arrivals.some(p=>key(p)===key(pair.arrival))&&
    empty(s,to.place,pair.arrival));
  const next=placeAll(s,to.place,[{id:e.actor,position:pair.arrival}]);
  next.units[e.actor].remaining-=5;next.revision++;
  return next;
}
function expire(s){
  const next=structuredClone(s);
  for(const [k,v] of Object.entries(next.linksBySpell??{}))if(v.until<=s.clock)delete next.linksBySpell[k];
  return next;
}
module.exports={id,level,apply,cross,expire};
