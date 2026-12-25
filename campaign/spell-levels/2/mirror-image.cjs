'use strict';
// PHB 2014 p. 260. The redirect d20 is not an attack, save or check.
// Only a successful attack against an image can destroy that image.
const {illusion,perception}=require('./blur.cjs');
const {check,subject,sync}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const rule=illusion('mirror-image');
const threshold=images=>[null,11,8,6][images];
function armor(s,target){
  const u=subject(s,target),dex=u.mods?.dex;
  check(Number.isSafeInteger(dex)&&Number.isSafeInteger(10+dex));
  return 10+dex;
}
function observe(s,attacker,target){
  const r=rule.active(s,target);
  if(!r)return null;
  check([1,2,3].includes(r.images));
  const facts=perception(s,attacker,target);
  const eligible=facts.sees&&facts.reliesOnSight&&!facts.seesThrough;
  return {instance:r.instance,images:r.images,ac:eligible?armor(s,target):null,eligible,...facts};
}
// Private hooks for the staged roll. Re-read the remaining images on
// each attack in a sequence. The host supplies any applicable cover.
function redirect(s,attacker,target,draw){
  const r=observe(s,attacker,target);
  if(!r?.eligible)return null;
  const {instance,images,ac}=r,dc=threshold(images),roll=draw(20);
  check(Number.isSafeInteger(roll)&&roll>0&&roll<=20);
  return {instance,images,ac,threshold:dc,roll,redirected:roll>=dc};
}
function settle(s,target,redirect,hit){
  const r=rule.active(s,target);
  check(r&&r.instance===redirect.instance&&r.images===redirect.images&&redirect.redirected===true&&
    redirect.threshold===threshold(r.images)&&Number.isSafeInteger(redirect.roll)&&
    redirect.roll>=redirect.threshold&&redirect.roll<=20&&redirect.ac===armor(s,target)&&typeof hit==='boolean');
  if(hit&&--r.images===0)s.effects.splice(s.effects.indexOf(r),1);
  return r.images;
}
function dismiss(s,e){
  sync(s,e);
  const r=rule.active(s,e.actor);
  check(r&&r.instance===e.instance&&e.reviewed===true&&e.kind==='dismiss'&&s.turn.active===e.actor&&
    !s.pending&&!s.review&&!s.interrupt&&!s.pendingContacts&&!s.pendingFall&&!s.focusSave&&!s.turn.prompt&&
    Conditions.traits(s,e.actor).canAct);
  const n=structuredClone(s);
  n.turn=Timing.use(s.turn,e.actor,'action',0);
  n.effects.splice(s.effects.indexOf(r),1);
  n.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,n);
}
module.exports=Object.freeze({...rule,observe,redirect,settle,dismiss});
