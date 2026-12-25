'use strict';
// PHB 212. A reviewed route governs delivery. The world owner places the
// beast, matches the recipient, handles hearing and authorizes return travel.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp,sync,phrase}=require('../../spell-rulings/host.cjs');
const {localSenses,text}=require('../../spell-rulings/knowledge.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='animal-messenger',day=86400;
function inspect(s,q,o,scene,frame){
  const [k]=q.targets,u=subject(s,k);
  check(q.targets.length===1&&k===o.target&&o.place===u.place&&u.type==='beast'&&u.size==='tiny'&&
    !u.dead&&!localSenses(s,q.actor).blinded&&o.visited===true&&stamp(o.destination)&&
    typeof u.flying==='boolean'&&o.routeReviewed===true&&Number.isFinite(o.miles)&&o.miles>=0&&
    !s.effects.some(x=>x.spell===id&&x.target===k&&Conditions.inTime(s,x))&&
    !s.messengerReturns?.some(x=>x.target===k));
  const seconds=day*(1+2*(q.rank-2));
  check(Number.isSafeInteger(s.clock+seconds));
  return {target:k,seconds,message:phrase(o.message),description:text(o.description),destination:o.destination,
    departure:{place:o.place,position:u.position},miles:o.miles,dailyMiles:u.flying?50:25,positions:frame.positions};
}
function apply(s,c,d){
  const {positions,seconds,...job}=d;
  s.effects.push({spell:id,caster:c.actor,instance:c.instance,rank:c.rank,concentration:false,
    start:s.clock,until:s.clock+seconds,...job});
}
function deliver(s,e){
  sync(s,e);
  const r=s.effects.find(x=>x.spell===id&&x.instance===e.instance&&x.caster===e.actor&&
    !x.suppressed&&Conditions.inTime(s,x));
  check(r&&!r.delivered&&r.target===e.beast&&e.reviewed===true&&e.arrived===true&&
    e.destination===r.destination&&e.description===r.description&&e.matches===true&&
    e.voiceFree===true&&e.elapsedTravel>=0&&Number.isSafeInteger(e.elapsedTravel)&&
    e.elapsedTravel<=s.clock-r.start&&e.elapsedTravel*r.dailyMiles>=r.miles*day);
  const u=subject(s,r.target),v=subject(s,e.recipient);
  check(u.type==='beast'&&!u.dead&&e.recipient!==r.target&&!v.dead&&v.kind!=='object'&&
    u.place===e.place&&v.place===u.place&&s.places?.[e.place]?.authorized===true&&
    distance(u.position,v.position)<=5&&Conditions.traits(s,r.target).canSpeak);
  const world=structuredClone(s);
  world.effects[s.effects.indexOf(r)].delivered=true;
  world.revision++;
  return {world,speech:{speaker:r.target,voice:r.caster,recipient:e.recipient,words:r.message}};
}
function reconcile(before,after){
  for(const r of before.effects){
    if(r.spell!==id||r.delivered||r.until>after.clock||!after.units[r.target]||after.units[r.target].dead||
      after.messengerReturns?.some(x=>x.instance===r.instance&&x.target===r.target))continue;
    (after.messengerReturns??=[]).push({target:r.target,instance:r.instance,departure:structuredClone(r.departure)});
  }
  return after;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','feet',30],
  target:{kind:'creature',range:30,sight:true},duration:['timed','hour',24],seconds:day,
  material:'food-morsel',inspect,apply}),deliver,reconcile});
