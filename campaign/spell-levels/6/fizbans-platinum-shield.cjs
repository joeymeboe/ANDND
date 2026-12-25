'use strict';
// FTD p. 20. The half cover and light travel with the field. All three
// defenses apply together, without a second cast or another component.
const {defense}=require('./primordial-ward.cjs');
const {measured,inside}=require('../4/aura-of-life.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable platinum shield.')};
const rule=defense({id:'fizbans-platinum-shield',casting:'bonus',range:['point','feet',60],
  target:{kind:'creature',range:60,sight:false},material:{id:'platinum-plated-dragon-scale',minCopper:50000}});
function resist(s,target){
  return rule.active(s,target)?['acid','cold','fire','lightning','poison']:[];
}
function cover(s,target,existing){
  check([0,2,5].includes(existing));
  return rule.active(s,target)?Math.max(existing,2):existing;
}
function light(s,target){
  if(!rule.active(s,target))return null;
  return {origin:{...s.units[target].position},dim:5};
}
// Score saves before applying simultaneous damage. A successful Dex-for-half
// save becomes zero damage. A failed one uses the ordinary half-damage path.
function save(s,target,{key,dc,cover:terrain,half,disadvantage=false},draw){
  check(typeof half==='boolean');
  const roll=require('../../spell-engine/saves.cjs').save(s,target,key,dc,cover(s,target,terrain),draw,disadvantage);
  const evasion=!!(half&&key==='dex'&&rule.active(s,target));
  return {save:roll,negated:roll.passes&&(!half||evasion),savedHalf:half&&(evasion?!roll.passes:roll.passes)};
}
function move(s,{actor,instance,revision,turn,target},scene){
  const link=s.effects.find(e=>e.spell===rule.id&&e.caster===actor&&e.instance===instance);
  check(link&&link.concentration&&!link.suppressed&&Conditions.inTime(s,link)&&
    s.revision===revision&&s.turn.active===actor&&s.turn.bonus&&Conditions.traits(s,actor).canAct&&
    Number.isSafeInteger(link.castTurn)&&Number.isSafeInteger(turn)&&turn===s.turnNo&&turn>link.castTurn&&
    !s.turn.prompt&&!s.pending&&!s.review&&!s.interrupt&&!s.pendingFall&&!s.travelPending);
  // Measure from the current field, even if the caster is now farther away.
  const from=measured(s,scene,link.target),to=measured(s,scene,target);
  check(target!==link.target&&to.kind==='creature'&&!s.units[target].dead&&
    scene.known(actor,target)&&inside(scene,from.position,to.position,60));
  const next=structuredClone(s);
  next.effects[s.effects.indexOf(link)].target=target;
  next.turn.bonus=false;
  next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,resist,light,cover,save,move});
