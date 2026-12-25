'use strict';
// Complete the Polymorph step inside a trusted Disintegrate transaction.
// Use the untouched pre-damage form for overflow and the post-save state
// for costs, active wards and equipment checks. Never charge damage twice.
const {completed}=require('./spell-engine/completion.cjs');
const shape=require('./spell-levels/4/polymorph.cjs');
const ray=require('./spell-levels/6/disintegrate.cjs');
const focus=require('./spell-focus.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const check=v=>{if(!v)throw Error('Unresolved form damage.')};
function finish(before,after,proof){
  const c=completed(before,after);
  if(c?.id!==ray.id)return after;
  const k=c.targets[0],t=before.transforms?.[k];
  if(!t)return ray.finish(before,after,proof);
  const old=before.units[k],current=after.units[k],event=after.last.events[0];
  check(c.targets.length===1&&event.id===k&&equal(t,after.transforms?.[k])&&t.until>before.clock&&
    old.hp>0&&t.original.hp>0&&!t.original.dead&&Number.isSafeInteger(t.instance));
  if(event.save.passes||event.ward||current.hp>0)return ray.finish(before,after,proof);
  // A transformed creature maintaining its own spell needs a separate
  // concentration ordering ruling before restoring the prior action set.
  const busy=['hero','ally'].includes(k)?focus.current(before,k):
    before.effects.some(e=>e.caster===k&&e.concentration)||before.turn?.held?.[k]||before.pending?.choice?.actor===k;
  const owner=focus.current(before,t.owner);
  check(owner?.instance===t.instance&&owner.spell===shape.id&&before.effects.some(e=>
    e.caster===t.owner&&e.instance===t.instance&&e.target===k&&e.spell===shape.id));
  check(!busy&&!t.original.temp&&proof?.actor===c.actor&&proof.target===k&&
    proof.formInstance===t.instance&&proof.instance===c.instance&&proof.equipmentComplete===true);
  const loss=event.delta.damage-((old.temp??0)-(current.temp??0));
  check(loss>=old.hp&&event.delta.afterHP===0);
  const restored=shape.transition(before,{revision:before.revision,target:k,instance:t.instance,
    cause:'damage',damage:loss});
  check(restored.ended);
  const next=structuredClone(after);
  next.units[k]=restored.state.units[k];
  delete next.transforms[k];if(!Object.keys(next.transforms).length)delete next.transforms;
  next.effects=next.effects.filter(e=>e.spell!==shape.id||e.instance!==t.instance||e.target!==k||e.caster!==t.owner);
  next.last.reversion={target:k,instance:t.instance,excess:restored.excess,hp:next.units[k].hp};
  return ray.finish(before,next,{...proof,resolvedForm:true});
}
module.exports=Object.freeze({finish});
