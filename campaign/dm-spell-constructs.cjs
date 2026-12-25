'use strict';
// PHB 2014 p. 213. Host-owned turns and damage, never an action request
// from the client. Keep one iteration of the roster in controlled.cjs.
const {check,sync,subject}=require('./spell-rulings/host.cjs');
const Controlled=require('./spell-engine/controlled.cjs'),Links=require('./spell-engine/links.cjs');
const Conditions=require('./spell-engine/conditions.cjs'),Attacks=require('./spell-engine/attacks.cjs');
const Roll=require('./spell-engine/rolls.cjs');
const {distance,key}=require('./spell-world/geometry.cjs');
const {series}=require('./dm-spell-instant.cjs');
const spell='animate-objects',n=Number.isSafeInteger;
function active(s,e){
  sync(s,e);
  const g=s.animations?.[e.actor],r=s.controlled?.actors?.[e.member],u=subject(s,e.member);
  check(e.reviewed===true&&e.reactionsClear===true&&g?.instance===e.instance&&
    s.clock<g.until&&r?.caster===e.actor&&r.instance===g.instance&&!r.dormant&&
    Object.hasOwn(g.originals,e.member)&&u.owner===e.actor&&u.kind==='creature'&&
    u.type==='construct'&&u.hp>0&&!u.dead&&s.places[u.place]?.authorized===true&&
    !s.focusSave&&!s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.pendingFall&&
    !s.pendingContacts&&s.effects.some(x=>x.instance===g.instance&&x.spell===spell&&
      x.caster===e.actor&&x.concentration&&!x.suppressed&&Conditions.inTime(s,x)));
  return u;
}
// The encounter grants a reviewed turn and supplies the acting construct's
// current senses. Never substitute the controller's line of sight. Resolve
// this narrow single-target action only after the reaction owner clears it.
function strike(s,e,scene,draw){
  const u=active(s,e),k=e.member,v=e.receiver,t=subject(s,v),w=u.attack,c=s.controlled;
  check(e.kind==='strike'&&e.round===c.round&&e.controller===c.actors[k].controller&&
    u.order?.permitted===true&&u.order.kind==='attack'&&u.order.target===v&&
    e.targetVerified===true&&e.sensesReviewed===true&&typeof e.magical==='boolean'&&
    k!==v&&t.kind!=='object'&&!s.controlled.actors[v]&&!s.transforms?.[v]&&
    t.place===u.place&&t.hp>0&&!t.dead&&scene.id===u.place&&scene.revision===s.revision&&
    scene.known(k,k)&&scene.known(k,v)&&distance(u.position,t.position)<=w.reach&&
    w.reach===5&&['bludgeoning','piercing','slashing'].includes(w.type));
  for(const [id,unit] of [[k,u],[v,t]]){
    const rows=scene.entities.filter(x=>x.id===id);
    check(rows.length===1&&rows[0].kind==='creature'&&key(rows[0].position)===key(unit.position));
  }
  const ray=scene.ray(u.position,t.position,v);
  check(ray?.clear===true&&[0,2,5].includes(ray.cover));
  const next=Controlled.event(s,{kind:'spend',reviewed:true,target:k,caster:e.actor,
    controller:e.controller,instance:e.instance,revision:s.revision});
  // Nested rolls and aura measurements refer to the original frame.
  next.revision=s.revision;
  const rolls=[],die=series(rolls,draw);
  check(!Conditions.disease(s,k)?.attackAbility);
  const event=Attacks.attackOnly(next,{actor:k},{attack:w.bonus,weaponAttack:true},
    {ids:[v],cover:[ray.cover]},die);
  if(event.attack.passes){
    const part={...Roll.dice(die,w.sides,w.count,w.flat,event.attack.crit),type:w.type};
    Attacks.damage(next,event,part,{crit:event.attack.crit,magical:e.magical,auraScene:scene},die);
  }
  if(next.units[v].dead||next.units[v].hp===0)delete next.units[k].order;
  next.lastConstruct={kind:e.kind,actor:e.actor,member:k,instance:e.instance,round:e.round,event,rolls};
  next.revision++;
  return Links.reconcile(s,next);
}
// A single resolved incoming damage source at an idle host boundary.
// Carry only what remains after the construct's temporary and ordinary HP.
// The host must already have assessed the original object's durability.
// Never infer a threshold, new breakage, ground drop or crossing.
function injury(s,e,scene,draw){
  const u=active(s,e),k=e.member,o=s.animations[e.actor].originals[k];
  check(e.kind==='injury'&&!s.controlled.prompt&&e.durabilityReviewed===true&&e.detachApproved===true&&
    typeof e.magical==='boolean'&&e.part&&n(e.part.sum)&&e.part.sum>=0&&
    /^[a-z]+$/.test(e.part.type)&&!Array.isArray(e.part)&&
    scene.id===u.place&&scene.revision===s.revision&&
    o.kind==='object'&&!o.destroyed&&n(o.hp)&&n(o.maxHp)&&o.hp>0&&o.maxHp>=o.hp&&
    !o.temp&&!o.threshold&&!o.damageThreshold&&!o.carriedBy&&!o.wornBy&&
    !s.effects.some(x=>x.target===k||x.caster===k));
  const next=structuredClone(s),rolls=[],event={id:k},part={type:e.part.type,sum:e.part.sum};
  Attacks.damage(next,event,part,{auraScene:scene,magical:e.magical},series(rolls,draw));
  const excess=Math.max(0,event.delta.damage-(u.temp??0)-u.hp);
  next.revision++;
  const out=Links.reconcile(s,next);
  const original=out.units[k];
  if(!event.hp)check(original.kind==='object'&&!out.controlled?.actors[k]&&
    key(original.position)===key(u.position)&&original.place===u.place);
  if(excess){
    check(!event.hp&&original.hp===o.hp);
    const immune=[...new Set([...(o.immune??[]),'poison','psychic'])];
    const delta=Roll.damage({...original,immune},[{type:part.type,sum:excess}]);
    check(delta.afterHP>0||e.destructionApproved===true);
    original.hp=delta.afterHP;
    if(!original.hp)original.destroyed=true;
    event.remainder={raw:excess,type:part.type,applied:delta.damage,hp:original.hp};
  }
  out.lastConstruct={kind:e.kind,actor:e.actor,member:k,instance:e.instance,event,rolls};
  return out;
}
module.exports=Object.freeze({strike,injury});
