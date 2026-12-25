'use strict';
// XGE p. 150. Only the private scene may establish a beast's attitude,
// intelligence and what it can see. No inferred commands or language.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='beast-bond',seconds=600;
function inspect(s,q,o){
  const t=o.beast,b=subject(s,t);
  check(q.targets.length===1&&q.targets[0]===t&&b.type==='beast'&&b.kind!=='object'&&
    !b.dead&&b.place===o.place&&o.touch===true&&Number.isSafeInteger(b.scores?.int)&&b.scores.int>0);
  check(o.friendly===true||s.effects.some(e=>e.caster===q.actor&&e.target===t&&
    e.condition==='charmed'&&!e.suppressed&&Conditions.inTime(s,e)));
  check(!s.effects.some(e=>e.spell===id&&e.target===t&&Conditions.inTime(s,e)&&e.caster!==q.actor));
  return {beast:t,linked:b.scores.int<4};
}
function apply(s,c,d){
  if(d.linked)s.effects.push({spell:id,instance:c.instance,caster:c.actor,target:d.beast,rank:c.rank,
    concentration:true,start:s.clock,until:s.clock+seconds});
}
function sees(s,scene,x,y){
  const a=subject(s,x),b=subject(s,y);
  return a.place===b.place&&!a.dead&&!b.dead&&scene.known(x,y)&&scene.ray(a.position,b.position,y).visible===true;
}
function active(s,scene,beast){
  check(scene.revision===s.revision);
  const link=s.effects.find(e=>e.spell===id&&e.target===beast&&e.concentration&&!e.suppressed&&Conditions.inTime(s,e));
  if(link&&sees(s,scene,beast,link.caster)&&sees(s,scene,link.caster,beast))return link;
}
function advantage(s,scene,beast,target){
  const link=active(s,scene,beast);
  if(!link||subject(s,target).kind==='object')return false;
  return sees(s,scene,link.caster,target)&&distance(s.units[link.caster].position,s.units[target].position)<=5;
}
// The witness writer must approve this exact packet for the second actor.
// A response cannot carry a language transcript or general world state.
function signal(s,e,scene){
  sync(s,e);
  const link=active(s,scene,e.beast),a=e.actor;
  check(link&&e.instance===link.instance&&e.reviewed===true&&valid(e.packet)&&
    (a===link.caster?e.form==='message':a===e.beast&&['emotion','concept'].includes(e.form)));
  const to=a===e.beast?link.caster:e.beast;
  const out=structuredClone(s);out.revision++;
  out.lastBond={from:a,to,form:e.form,packet:e.packet,instance:e.instance};
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:1,casting:[1,'action'],components:'VSM',
  material:'wrapped-fur',range:['point','touch',null],target:{kind:'creature',range:5,sight:false},
  duration:['timed','minute',10],seconds,focus:true,inspect,apply}),advantage,signal});
