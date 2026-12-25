'use strict';
// PHB 257. The host identifies an observed visual or audible circumstance.
// Deliver only to verified witnesses. Never print the stored text in a quote.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync,phrase}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {object}=require('./arcane-lock.cjs');
const id='magic-mouth';
function inspect(s,q,o,scene,frame){
  const selection=object(s,q,o,frame),u=s.units[selection.target];
  check(!u.wornBy&&!u.heldBy&&!u.carriedBy&&['visual','audible'].includes(o.sense)&&valid(o.trigger)&&
    typeof o.repeat==='boolean'&&Number.isSafeInteger(o.seconds)&&o.seconds>=1&&o.seconds<=600&&
    o.voiceReviewed===true&&valid(o.voice)&&valid(o.face));
  return {...selection,voice:o.voice,face:o.face,message:phrase(o.message),seconds:o.seconds,
    trigger:o.trigger,sense:o.sense,repeat:o.repeat};
}
function apply(s,c,d){
  const {target,object,voice,message,face,seconds,trigger,sense,repeat}=d;
  s.effects.push({spell:id,caster:c.actor,target,object,instance:c.instance,rank:c.rank,concentration:false,
    start:s.clock,until:null,voice,message,face,seconds,trigger,sense,repeat,lastEvent:-1});
}
function trigger(s,e){
  sync(s,e);
  const u=subject(s,e.target),r=s.effects.find(t=>t.spell===id&&t.caster===e.actor&&t.target===e.target&&
    t.object===u.instance&&t.instance===e.instance&&!t.suppressed&&Conditions.inTime(s,t));
  check(r&&!u.destroyed&&u.place===e.place&&s.places[e.place]?.authorized===true&&
    e.reviewed===true&&e.matched===true&&e.trigger===r.trigger&&e.sense===r.sense&&
    Number.isSafeInteger(e.serial)&&e.serial>r.lastEvent&&s.places[e.place].cells.some(p=>distance(p,e.origin)===0)&&
    distance(e.origin,u.position)<=30&&e.voiceFree===true&&!s.interrupt&&!s.pending&&!s.turn.prompt);
  const world=structuredClone(s),index=s.effects.indexOf(r);
  if(r.repeat)world.effects[index].lastEvent=e.serial;
  else world.effects.splice(index,1);
  world.revision++;
  return {world,speech:{origin:e.target,seconds:r.seconds,message:r.message,voice:r.voice,face:r.face}};
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'minute'],range:['point','feet',30],
  target:{kind:'object',range:30,sight:true},duration:['permanent',null,null],
  material:'honeycomb-jade-dust',copper:1000,consume:true,inspect,apply}),trigger});
