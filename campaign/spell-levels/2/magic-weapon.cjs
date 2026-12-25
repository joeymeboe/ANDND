'use strict';
// PHB p. 257. Follow one object instance across changes of bearer.
// The host applies the same flat bonus once to each qualifying roll.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {objectOffer}=require('../shared/linked.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const id='magic-weapon';
function inspect(s,q,o,scene,frame){
  const target=q.targets[0];
  const {u}=objectOffer({...s,weaponOffers:{[q.actor]:{[q.decision]:o}}},q,target,'weapon');
  check(o.touch===true&&scene.id===o.place&&scene.revision===s.revision&&u.place===o.place&&
    key(s.units[q.actor].position)===key(frame.positions[0])&&key(u.position)===key(frame.positions[1])&&
    stamp(u.instance)&&u.magical===false&&o.nonmagicalReviewed===true&&
    !s.effects.some(r=>r.target===target&&[id,'elemental-weapon','holy-weapon'].includes(r.spell)&&
      Conditions.inTime(s,r)));
  return {target,weapon:u.instance,positions:frame.positions,holder:u.carriedBy??null};
}
function apply(s,c,{target,weapon},draw,scene,focus=true){
  s.effects.push({spell:id,caster:c.actor,target,instance:c.instance,rank:c.rank,weapon,
    bonus:Math.floor(c.rank/2),start:s.clock,until:s.clock+3600,concentration:focus,
    ...(focus?{}:{spellsmith:true})});
}
function active(s,target){
  const u=s.units[target];
  return s.effects.find(r=>r.spell===id&&r.target===target&&u?.kind==='object'&&u.type==='weapon'&&
    u.destroyed===false&&u.instance===r.weapon&&!r.suppressed&&Conditions.inTime(s,r));
}
function traits(s,target){
  const r=active(s,target),bonus=r?.bonus??0;
  return {magical:!!r||s.units[target]?.magical===true,attack:bonus,damage:bonus};
}
// Overlay the host's unmodified game profile. Never edit the base item,
// multiply the flat damage on a critical hit or grant a second action.
function profile(s,e,m){
  const {sync}=require('../../spell-rulings/host.cjs');
  sync(s,e);
  const r=active(s,e.weapon),u=s.units[e.weapon];
  check(r&&e.reviewed===true&&e.instance===r.instance&&e.serial===r.weapon&&
    (u.heldBy===e.actor||u.carriedBy===e.actor)&&u.place===s.units[e.actor].place&&
    Number.isSafeInteger(m.attack)&&Number.isSafeInteger(m.flat)&&m.magical===false);
  return {...m,magical:true,attack:m.attack+r.bonus,flat:m.flat+r.bonus};
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'bonus'],components:'VS',focus:true,
  focusFor:grant=>!require('../../dm-spell-marks.cjs').spellsmith(grant),
  range:['point','touch',null],target:{kind:'object',range:5,sight:false},
  duration:['timed','hour',1],seconds:3600,inspect,apply}),active,traits,profile});
