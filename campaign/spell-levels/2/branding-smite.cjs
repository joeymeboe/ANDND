'use strict';
// PHB p. 219. The first verified weapon hit against a creature spends
// the trigger. Melee and ranged hits both qualify.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {dice}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='branding-smite';
function inspect(s,q,o,scene,frame){
  check(o.arm===true&&!q.targets.length&&scene.id===o.place&&scene.revision===s.revision&&
    key(frame.positions[0])===key(s.units[q.actor].position));
  return frame.positions;
}
function apply(s,c){
  s.effects.push({spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
    start:s.clock,until:s.clock+60,concentration:true,triggered:false});
}
function armed(s,k){
  return s.effects.find(r=>r.spell===id&&r.caster===k&&r.target===k&&r.triggered===false&&
    !r.suppressed&&Conditions.inTime(s,r));
}
function eligible(s,e){
  const u=s.units[e.target];
  return !!(armed(s,e.actor)&&u&&u.kind!=='object'&&!u.dead&&e.hit===true&&e.weaponAttack===true);
}
function revealed(s,k){
  return s.effects.some(r=>r.spell===id&&r.target===k&&r.triggered===true&&
    !r.suppressed&&Conditions.inTime(s,r));
}
function light(s,k){
  if(!revealed(s,k))return null;
  const u=s.units[k];
  return {place:u.place,center:structuredClone(u.position),dim:5};
}
// The ordinary attack owner already settled the action and supplied its
// critical dice. Submit both packets together before the one focus check.
function strike(s,e,draw,scene){
  sync(s,e);
  check(eligible(s,e)&&armed(s,e.actor).instance===e.instance&&e.verified===true&&
    typeof e.critical==='boolean'&&typeof e.magical==='boolean'&&!s.pending&&!s.interrupt&&
    !s.focusSave&&!s.review&&!s.pendingFortune&&Array.isArray(e.parts)&&e.parts.length&&
    e.parts.every(p=>typeof p.type==='string'&&p.type&&Number.isSafeInteger(p.sum)));
  const n=structuredClone(s),link=armed(n,e.actor),{rolls,die}=ledger(draw);
  const extra={type:'radiant',...dice(die,6,link.rank,0,e.critical)};
  link.triggered=true;link.target=e.target;
  const hit={id:e.target};
  require('../../spell-engine/attacks.cjs').damage(n,hit,[...structuredClone(e.parts),extra],
    {crit:e.critical,magical:e.magical,auraScene:scene},die);
  n.lastSmite={actor:e.actor,instance:e.instance,spell:id,hit,rolls};
  n.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,n);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'bonus'],components:'V',focus:true,
  range:['point','self',null],target:{kind:'self',range:0},duration:['timed','minute',1],
  seconds:60,inspect,apply}),armed,eligible,revealed,light,strike});
