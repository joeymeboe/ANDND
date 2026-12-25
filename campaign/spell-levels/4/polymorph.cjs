'use strict';
// PHB p. 266. The host supplies a vetted creature template and a resolved
// Wisdom result. Do not let a client supply statistics or choose its own CR.
const {query}=require('../../../game/spell-targets.js');
const id='polymorph',level=4;
const check=ok=>{if(!ok)throw Error('Invalid transformation.')};
const num=n=>Number.isFinite(n)&&n>=0;
function select(s,q,scene,beasts){
  check(q.revision===s.revision&&q.id===id&&Number.isInteger(q.rank)&&q.rank>=4&&q.rank<=7);
  check(['hero','ally'].includes(q.actor)&&Object.hasOwn(s.units,q.target)&&Object.hasOwn(beasts,q.form));
  query(scene,q.actor,{kind:'creature',range:60,sight:true},[q.target]);
  const u=s.units[q.target],form=beasts[q.form],cap=u.cr??u.level;
  check(form.type==='beast'&&num(cap)&&num(form.cr)&&form.cr<=cap&&
    Number.isSafeInteger(form.maxHp)&&form.maxHp>0&&Number.isSafeInteger(form.ac)&&form.ac>0);
  check(!s.transforms?.[q.target]&&typeof u.willing==='boolean'&&typeof u.shapechanger==='boolean');
  return {save:u.willing?null:'wis',form:q.form,target:q.target};
}
function begin(s,q,scene,beasts,saved){
  const info=select(s,q,scene,beasts),old=s.units[q.target];
  const next=structuredClone(s);next.revision++;
  if(old.shapechanger||old.dead||old.hp===0)return {state:next,changed:false};
  check(info.save?typeof saved==='boolean':saved===null);
  if(saved===true)return {state:next,changed:false};
  check(Number.isSafeInteger(next.clock));
  const form=structuredClone(beasts[q.form]);
  next.transforms??={};
  const record={owner:q.actor,instance:next.revision,until:next.clock+3600,
    form:q.form,original:next.units[q.target]};
  next.transforms[q.target]=record;
  const replacement={...form,hp:form.maxHp,mayCast:false,canSpeak:false,gearAccessible:false};
  for(const k of ['id','alignment','personality','team','position','place'])if(Object.hasOwn(old,k))
    replacement[k]=structuredClone(old[k]);
  next.units[q.target]=replacement;
  return {state:next,changed:true};
}
// Damage is the amount reaching form HP after mitigation and temporary HP.
// Report how much crossed into the restored form. Never apply it twice.
function transition(s,{revision,target,instance,cause,damage=0}){
  const t=s.transforms?.[target];
  check(t&&t.instance===instance&&s.revision===revision&&
    ['damage','expired','lost-focus','dispelled','death'].includes(cause));
  check(Number.isSafeInteger(damage)&&damage>=0&&(cause==='damage'||damage===0));
  check(cause!=='expired'||s.clock>=t.until);
  const next=structuredClone(s),form=next.units[target],original=next.transforms[target].original;
  next.revision++;
  if(cause==='damage'&&damage<form.hp){
    form.hp-=damage;return {state:next,ended:false,excess:0};
  }
  const excess=Math.max(0,damage-form.hp);
  for(const k of ['position','place'])if(Object.hasOwn(form,k))original[k]=form[k];
  original.hp=Math.max(0,original.hp-excess);
  if(cause==='death')Object.assign(original,{hp:0,dead:true});
  next.units[target]=original;
  delete next.transforms[target];
  if(!Object.keys(next.transforms).length)delete next.transforms;
  return {state:next,ended:true,excess};
}
// Host boundary for a single, reviewed external hit on a transformed
// companion. Use instead of injury, never after charging that hit. Keep
// nested hits, instant-death effects and disputed focus order separate.
function injury(s,e,draw,options={}){
  const Focus=require('../../spell-focus.cjs');
  const {sync}=require('../../spell-rulings/host.cjs');
  sync(s,e);
  const k=e.actor,t=s.transforms?.[k],u=s.units[k];
  check(t&&e.kind==='injury'&&t.instance===e.formInstance&&t.owner!==k&&e.reversionApproved===true&&
    !s.pending&&!s.triggerPending&&!s.legacyPending&&!s.pendingBlast&&!Focus.current(s,k)&&
    !t.original.dead&&t.original.hp>0&&!t.original.temp&&u.type==='beast'&&u.mayCast===false&&
    !u.conditions?.length&&u.place===e.place&&s.places?.[u.place]?.authorized===true);
  const owner=Focus.current(s,t.owner);
  const links=s.effects.filter(r=>r.caster===t.owner&&r.instance===t.instance&&r.spell===id);
  const [link]=links;
  check(owner?.spell===id&&owner.instance===t.instance&&links.length===1&&link.target===k&&
    link.concentration===true&&!link.suppressed&&link.until===t.until&&s.clock<t.until&&
    s.effects.every(r=>r.target!==k||r===link||r.spell==='death-ward'));
  const out=require('../../spell-engine/attacks.cjs').injury(s,e,draw,options);
  const event=out.lastDamage;
  if(event.ward||event.hp>0)return out;
  // Use the pre-hit HP and only the part of the mitigated damage that
  // penetrated temporary HP. The shared delta remains the beast's record.
  const damage=event.delta.damage-((u.temp??0)-event.delta.afterTemp);
  check(!event.delta.death&&damage>=u.hp&&damage-u.hp<t.original.hp);
  const change=transition(s,{revision:s.revision,target:k,instance:t.instance,cause:'damage',damage});
  check(change.ended&&out.revision===change.state.revision);
  out.units[k]=change.state.units[k];
  delete out.transforms[k];
  if(!Object.keys(out.transforms).length)delete out.transforms;
  Focus.release(out,t.owner);
  event.hp=out.units[k].hp;
  event.reversion={target:k,instance:t.instance,excess:change.excess,hp:event.hp};
  return out;
}
module.exports=Object.freeze({id,level,select,begin,transition,injury});
