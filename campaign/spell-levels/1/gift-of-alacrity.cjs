'use strict';
// EGW p. 186. The initiative owner supplies the live roll opportunity.
// The spell never changes an initiative result already written.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const id='gift-of-alacrity',seconds=28800;
function inspect(s,q,o){
  const t=o.target,u=subject(s,t);
  check(q.targets.length===1&&q.targets[0]===t&&u.kind!=='object'&&!u.dead&&u.place===o.place&&
    o.touch===true&&o.willing===true);
  return {target:t};
}
function apply(s,c,d){
  s.effects.push({spell:id,caster:c.actor,rank:c.rank,instance:c.instance,target:d.target,
    start:s.clock,until:s.clock+seconds,concentration:false});
}
function initiative(s,e,draw){
  sync(s,e);
  const a=e.actor,w=s.initiativeWindow;
  check(w?.reviewed===true&&w.actor===a&&w.pending===true&&Number.isSafeInteger(w.serial)&&
    w.serial===e.serial&&w.serial>(s.giftRolls?.[a]?.serial??0)&&typeof e.accept==='boolean'&&
    Conditions.active(s,a,id)&&!subject(s,a).dead);
  const bonus=e.accept?draw(8):0;
  check(Number.isSafeInteger(bonus)&&bonus>=(e.accept?1:0)&&bonus<=8);
  const out=structuredClone(s);out.revision++;
  (out.giftRolls??={})[a]={serial:w.serial,bonus};
  out.initiativeWindow.gift=bonus;
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:1,casting:[1,'minute'],components:'VS',
  range:['point','touch',null],target:{kind:'creature',range:5,sight:false},duration:['timed','hour',8],
  seconds,inspect,apply}),initiative});
