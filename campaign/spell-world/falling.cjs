// PHB 2014 pp. 183, 243. World adapter at a resolved effect boundary.
// The host supplies a measured, permitted landing and closes reactions before
// impact. Never allow a player command to substitute either callback.
'use strict';
const {falls,airborne}=require('../spell-levels/3/fly.cjs');
const {key}=require('./geometry.cjs');
const {dice}=require('../spell-engine/rolls.cjs');
const {damage}=require('../spell-engine/attacks.cjs');
const {list,inTime}=require('../spell-engine/conditions.cjs');
const check=ok=>{if(!ok)throw Error('Unresolved fall.')};
// Compare all flight sources in one transient view. Source changes and
// simultaneous losses cannot create a spurious fall or a second impact.
function flight(s){
  const effects=s.effects.map(e=>['investiture-of-wind','draconic-transformation'].includes(e.spell)&&
    e.target===e.caster&&e.concentration?
    {...e,spell:'fly'}:e);
  return {...s,effects};
}
function stage(before,after,floor){
  const next=structuredClone(after),pending=next.pendingFall??[];
  const seen=new Set(pending.map(e=>e.actor));
  for(const e of falls(flight(before),flight(after),floor)){
    check(!seen.has(e.actor));
    pending.push(e);seen.add(e.actor);
  }
  if(pending.length)next.pendingFall=pending;
  return next;
}
function settle(s,revision,floor,closed,draw){
  const e=s.pendingFall?.[0];
  check(e&&s.revision===revision&&!s.interrupt&&!s.turn.prompt&&!s.review);
  const actor=e.actor,before=s.units[actor];
  check(before&&key(before.position)===key(e.from)&&!airborne(flight(s),actor));
  check(key(floor(actor,e.from))===key(e.landing)&&!Object.values(s.units).some(
    u=>u!==before&&u.occupies!==false&&u.place===before.place&&require('./space.cjs').covers(u,e.landing)));
  check(closed(s,e)===true);
  const next=structuredClone(s),u=next.units[actor],rolls=[];
  next.pendingFall.shift();
  if(!next.pendingFall.length)delete next.pendingFall;
  const event={id:actor,feet:e.feet,occurrence:e.id,rolls};
  const roll=n=>{const value=draw(n,rolls.length);rolls.push({sides:n,value});return value};
  const rescued=next.effects.filter(x=>x.spell==='feather-fall'&&x.target===actor&&inTime(s,x)&&!x.suppressed);
  // Longer protected descents require the host's movement scheduler.
  check(!rescued.length||e.feet<=60);
  if(rescued.length)next.effects=next.effects.filter(x=>!rescued.includes(x));
  else if(e.feet>=10){
    const count=Math.min(20,Math.floor(e.feet/10));
    damage(next,event,{type:'bludgeoning',...dice(roll,6,count)},{},roll);
    if(event.delta.damage>0&&!u.conditionImmunities?.includes('prone')&&!list(next,actor).some(c=>c.kind==='prone'))
      (u.conditions??=[]).push({kind:'prone',id:e.id});
  }
  u.position={...e.landing};
  if(Object.hasOwn(u,'airborne'))u.airborne=false;
  if(Object.hasOwn(u,'grounded'))u.grounded=true;
  next.lastFall=event;next.revision++;
  return stage(s,next,floor);
}
module.exports={stage,settle};
