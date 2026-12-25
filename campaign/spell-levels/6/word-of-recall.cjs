// PHB 2014 p. 289. A single reviewed mark per caster. An invalid
// designation or no mark on return consumes the spell without movement.
'use strict';
const {check,begin,subject}=require('../../spell-rulings/host.cjs');
const {location,measured,nearest}=require('../../spell-world/relocation.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='word-of-recall',level=6;
function apply(s,e,authority){
  const next=begin(s,e,id,level,5,0),a=subject(s,e.actor);
  check(authority.actor===e.actor&&authority.stamp===e.stamp&&authority.revision===s.revision&&
    !a.dead&&authority.origin===a.place&&authority.allowed===true);
  measured(s,a.place,a.position);
  const mark=s.sanctuaries?.[e.actor];
  if(e.option==='designate'){
    check(!e.targets.length&&typeof authority.dedicated==='boolean');
    if(!authority.dedicated)return next;
    check(!mark||mark.place===a.place&&key(mark.position)===key(a.position));
    (next.sanctuaries??={})[e.actor]={place:a.place,position:{...a.position}};
    return next;
  }
  check(e.option==='return');
  for(const k of e.targets){
    const u=subject(s,k);
    check(k!==e.actor&&u.willing===true&&!u.dead&&u.place===a.place&&
      distance(a.position,u.position)<=5&&authority.passengers.includes(k));
  }
  if(!mark)return next;
  check(authority.destination===mark.place);
  location(s,mark.place);
  return nearest(next,mark.place,mark.position,[e.actor,...e.targets]);
}
module.exports={id,level,apply};
