'use strict';
// AAG p. 22. Each paid globe surrounds one head. Respiratory system
// membership is a host fact and may connect several heads to that air.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='air-bubble',seconds=24*3600;
function inspect(s,q,o,scene,frame){
  check(equal(o.subjects,q.targets)&&Array.isArray(o.globes)&&o.globes.length>=q.targets.length&&
    o.globes.length<=1+2*(q.rank-2)&&o.globes.every(g=>q.targets.includes(g.target)&&valid(g.head))&&
    key(frame.positions[0])===key(subject(s,q.actor).position)&&scene.revision===s.revision);
  return q.targets.map((target,i)=>{
    const u=subject(s,target),anatomy=u.respiration;
    const heads=o.globes.filter(g=>g.target===target).map(g=>g.head);
    check(!u.dead&&u.kind!=='object'&&u.willing===true&&u.place===o.place&&
      key(u.position)===key(frame.positions[i+1])&&heads.length&&new Set(heads).size===heads.length&&
      valid(anatomy?.form)&&anatomy.heads&&heads.every(h=>Object.hasOwn(anatomy.heads,h)&&valid(anatomy.heads[h])));
    return {target,position:frame.positions[i+1],form:anatomy.form,heads,
      systems:heads.map(h=>anatomy.heads[h])};
  });
}
function apply(s,c,recipients){
  for(const {target,form,heads,systems} of recipients)
    effect(s,c,target,seconds,{air:{form,heads,systems}});
}
// Only answers whether the indicated system has a globe's air. The host
// still adjudicates the creature's ability to use it and other hazards.
function freshAir(s,target,head){
  const anatomy=subject(s,target).respiration;
  if(!valid(head)||!anatomy?.heads||!Object.hasOwn(anatomy.heads,head)||!valid(anatomy.heads[head]))return false;
  return s.effects.some(e=>e.spell===id&&e.target===target&&!e.suppressed&&Conditions.inTime(s,e)&&
    e.air?.form===anatomy.form&&e.air.heads.some((h,i)=>Object.hasOwn(anatomy.heads,h)&&
      anatomy.heads[h]===e.air.systems[i]&&anatomy.heads[head]===e.air.systems[i]));
}
const cast=ceremony({id,level:2,casting:[1,'action'],range:['point','feet',60],components:'S',
  duration:['timed','hour',24],seconds,target:{kind:'creature',range:60,sight:true,max:11},inspect,apply});
module.exports=Object.freeze({...cast,freshAir});
