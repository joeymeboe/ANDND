'use strict';
// PHB 227. One settled external injury of the caster. The host pins the
// meaning at reservation and witnesses the occurrence independently. Never
// parse condition prose or trust a caller's claim that a threshold passed.
const {isDeepStrictEqual:eq}=require('node:util');
const {check,valid}=require('../spell-rulings/host.cjs');
const permits=new WeakSet();
const damageTypes=new Set(['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder']);
function rule(a){
  const t=a.occurrence;
  if(t===undefined)return;
  check(a.reviewed===true&&valid(t?.ref));
  const extra={};
  if(t.test==='hp-below'){
    check(Number.isSafeInteger(t.threshold)&&t.threshold>0);
    extra.threshold=t.threshold;
  }else if(t.test==='damage-type'){
    check(damageTypes.has(t.type));
    extra.type=t.type;
  }else check(['hp-loss','damage'].includes(t.test));
  check(eq(t,{v:1,ref:t.ref,actor:a.actor,reviewed:true,condition:a.condition,test:t.test,...extra}));
  return structuredClone(t);
}
function prepare(s,event,lookup){
  const k=event.actor,b=s.contingencies[k],u=s.units[k];
  check(typeof lookup==='function'&&s.context==='field'&&s.fieldHost&&!s.encounter&&
    s.turn.active===k&&s.fieldHost.actor===k&&s.fieldHost.clock===s.clock&&
    !s.pending&&!s.review&&!s.interrupt&&!s.focusSave&&!s.turn.prompt&&!s.pendingFall&&
    !s.travelPending&&!s.pendingContacts&&!s.spellPath&&!s.combatReaction&&!s.offeredReactions&&
    !s.steelWind&&!s.controlled?.prompt&&!s.controlled?.order?.length&&
    !s.effects.some(r=>['tether-essence','warding-bond'].includes(r.spell)&&!r.suppressed)&&
    Number.isSafeInteger(event.part?.sum)&&event.part.sum>=0&&
    eq(event.part,{type:event.part.type,sum:event.part.sum})&&
    damageTypes.has(event.part.type)&&
    eq(event,{kind:'injury',actor:k,revision:s.revision,stamp:s.sceneStamp,reviewed:true,part:event.part})&&
    u.hp>0&&!u.dead&&u.kind!=='object'&&u.place===s.fieldHost.members[k].place);
  const w=lookup(structuredClone(s),structuredClone(event));
  check(valid(w?.id)&&!Object.hasOwn(s.triggerReceipts??{},w.id)&&
    eq(w,{v:1,id:w.id,reviewed:true,witnessed:true,complete:true,instance:b.instance,
      ref:b.occurrence.ref,condition:b.condition,actor:k,revision:s.revision,stamp:s.sceneStamp,
      clock:s.clock,place:u.place,part:event.part}));
  return structuredClone({...event,witness:w});
}
function resolve(s,next,cmd,draw,activate){
  const k=cmd.actor,b=s.contingencies[k],w=cmd.witness,d=next.lastDamage;
  check(valid(w?.id)&&w.v===1&&w.complete===true&&w.reviewed===true&&w.witnessed===true&&
    w.place===s.units[k].place&&eq(w.part,cmd.part)&&b.occurrence.actor===k&&b.occurrence.condition===b.condition&&b.occurrence.reviewed===true&&
    w.ref===b.occurrence.ref&&w.instance===b.instance&&w.condition===b.condition&&
    w.revision===s.revision&&w.actor===k&&w.clock===s.clock&&w.stamp===s.sceneStamp&&
    d?.id===k&&!d.bond&&!d.tether&&eq(w.part,d.part)&&Number.isSafeInteger(d.delta?.damage)&&
    !next.interrupt&&!next.pending&&!next.focusSave&&!next.review&&next.clock===s.clock&&
    next.revision===s.revision+1&&eq(b,next.contingencies[k])&&!Object.hasOwn(s.triggerReceipts??{},w.id));
  // No retroactive matching when already below the threshold. Measure
  // a single post-defense packet, never the announced or raw amount.
  const t=rule({actor:k,condition:b.condition,reviewed:true,occurrence:b.occurrence});
  const before=s.units[k].hp,after=next.units[k].hp;
  const match=d.delta.damage>0&&(t.test==='damage'||
    t.test==='hp-loss'&&after<before||
    t.test==='hp-below'&&before>=t.threshold&&after<t.threshold||
    t.test==='damage-type'&&d.part.type===t.type);
  // Both substeps share a single journal revision. Even an unmatched
  // occurrence retires an expired or transferred figurine.
  const event={actor:k,revision:s.revision,stamp:s.sceneStamp,instance:b.instance,
    condition:b.condition};
  // A raw processEvent call cannot substitute a fabricated match.
  let out;
  permits.add(event);
  try{out=activate({...next,revision:s.revision},event,draw,match)}
  finally{permits.delete(event)}
  check(out.revision===next.revision&&eq(out.turn,next.turn)&&eq(out.casters,next.casters)&&
    eq(out.spellLedger,next.spellLedger)&&out.clock===s.clock);
  (out.triggerReceipts??={})[w.id]=b.instance;
  return out;
}
module.exports={rule,prepare,resolve,verified:e=>permits.has(e)};
