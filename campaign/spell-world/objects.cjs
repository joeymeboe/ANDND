// Host object mutations, 2014 PHB pp. 215, 254, 259. No cast authority,
// client password, automatic passage, or inferred repair of magical powers.
'use strict';
const {begin,sync,subject,check,valid}=require('../spell-rulings/host.cjs');
const {distance}=require('./geometry.cjs');
function confirmed(s,e,proof,spell,level,range){
  const next=begin(s,e,spell,level),target=e.targets[0],a=subject(s,e.actor),u=subject(next,target);
  check(u.kind==='object'&&!u.destroyed&&a.place&&a.place===u.place&&proof.place===u.place&&
    e.actor===proof.actor&&proof.target===target&&proof.revision===e.revision&&proof.stamp===e.stamp&&
    proof.clear===true&&proof.authorized===true&&proof.accessible===true&&distance(a.position,u.position)<=range);
  return {next,u};
}
function mend(s,e,proof){
  const {next,u}=confirmed(s,e,proof,'mending',0,5);
  check(e.rank===0&&proof.touch===true&&proof.seconds===60&&u.repairable===true&&Array.isArray(u.damageSites));
  const sites=u.damageSites.filter(row=>row.id===proof.site);
  check(sites.length===1);
  const [r]=sites;
  check(['break','tear'].includes(r.kind)&&r.partsPresent===true&&r.inches.length===3&&
    r.inches.every(d=>Number.isFinite(d)&&d>=0&&d<=12));
  u.damageSites=u.damageSites.filter(x=>x!==r);
  return next;
}
function ward(s,e,proof){
  const {next,u}=confirmed(s,e,proof,'arcane-lock',2,5);
  check(proof.touch===true&&proof.paidDust===true&&u.closable===true&&u.closed===true&&!u.arcaneLock&&
    Array.isArray(proof.allow)&&new Set(proof.allow).size===proof.allow.length&&
    (proof.passwordRef===null||valid(proof.passwordRef)));
  for(const k of proof.allow)subject(s,k);
  u.arcaneLock={instance:e.instance,caster:e.actor,allow:proof.allow.slice(),passwordRef:proof.passwordRef,
    suppressedUntil:s.clock};
  return next;
}
function protectedNow(s,u){
  return !!u.arcaneLock&&u.arcaneLock.suppressedUntil<=s.clock;
}
function speak(s,e,proof){
  sync(s,e);
  const next=structuredClone(s),a=subject(s,e.actor),u=subject(next,e.target),lock=u.arcaneLock;
  check(lock?.passwordRef&&proof.matched===lock.passwordRef&&proof.audible===true&&proof.actor===e.actor&&
    proof.stamp===e.stamp&&proof.revision===s.revision&&proof.target===e.target&&
    !u.destroyed&&u.place&&u.place===a.place&&distance(a.position,u.position)<=5);
  lock.suppressedUntil=Math.max(lock.suppressedUntil,s.clock+60);
  next.revision++;return next;
}
function knock(s,e,proof){
  const {next,u}=confirmed(s,e,proof,'knock',2,60);
  check(proof.visible===true&&u.closable===true&&u.closed===true);
  if(proof.lock==='arcane'){
    check(u.arcaneLock);u.arcaneLock.suppressedUntil=Math.max(u.arcaneLock.suppressedUntil,s.clock+600);
  }else{
    const locks=u.fasteners.filter(row=>row.engaged&&row.id===proof.lock);
    check(locks.length===1&&['stuck','bar','lock'].includes(locks[0].kind));
    locks[0].engaged=false;
  }
  return {state:next,sound:{origin:e.targets[0],feet:300,instance:e.instance}};
}
function canOpen(s,k,target){
  const u=subject(s,target),actor=subject(s,k);
  if(u.destroyed||!u.closable||!u.closed||!u.place||actor.place!==u.place||
    distance(actor.position,u.position)>5||u.fasteners.some(r=>r.engaged))return false;
  return !protectedNow(s,u)||k===u.arcaneLock.caster||u.arcaneLock.allow.includes(k);
}
function dispel(s,e,proof){
  sync(s,e);
  const next=structuredClone(s),u=subject(next,e.target);
  check(u.arcaneLock&&proof.instance===u.arcaneLock.instance&&proof.target===e.target&&
    proof.revision===s.revision&&proof.stamp===s.sceneStamp&&proof.resolved===true);
  delete u.arcaneLock;next.revision++;return next;
}
function difficulty(s,target,base){
  check(Number.isInteger(base));return base+10*Number(protectedNow(s,subject(s,target)));
}
module.exports={confirmed,mend,ward,speak,knock,canOpen,dispel,difficulty};
