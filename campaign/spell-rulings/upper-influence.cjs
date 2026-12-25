// Reviewed single-target choices, re-bound after a possible counter.
// Keep subject details and active control records in the host journal.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {choice,subject,valid,stamp,check}=require('./host.cjs');
const {visible}=require('./instant.cjs');
const {die}=require('./influence.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const definitions=new Map([
  ['mental-prison',()=>require('../spell-levels/6/mental-prison.cjs')],
  ['flesh-to-stone',()=>require('../spell-levels/6/flesh-to-stone.cjs')],
  ['ottos-irresistible-dance',()=>require('../spell-levels/6/ottos-irresistible-dance.cjs')],
  ['eyebite',()=>require('../spell-levels/6/eyebite.cjs')]
]);
function target(s,q,scene,range){
  const actor=subject(s,q.actor);
  const k=visible(s,q,scene,range),u=subject(s,k);
  check(scene.id===actor.place&&actor.place===u.place&&s.places[u.place].authorized===true&&
    Array.isArray(u.conditionImmunities)&&Number.isSafeInteger(s.clock+60));
  // Same-spell stacking from a second caster needs a host precedence ruling.
  check(!s.effects.some(r=>r.spell===q.id&&r.caster!==q.actor&&r.target===k&&
    !r.anchor&&Conditions.inTime(s,r)));
  return k;
}
function source(s,c,target,dc){
  return {spell:c.id,caster:c.actor,rank:c.rank,instance:c.instance,target,dc,start:s.clock,
    until:s.clock+60,concentration:true};
}
function condition(r,kind){
  r.condition=kind;r.conditionId=r.spell+'-'+r.instance+'-'+r.target;
}
function handler(id,lookup){
  check(definitions.has(id)&&typeof lookup==='function');
  const h=definitions.get(id)(),level=6;
  function spec(row){
    const range=id==='eyebite'?['point','self',null]:['point','feet',h.feet];
    check(row.id===id&&row.level===level&&equal(row.range,range)&&equal(row.casting,[[1,'action']])&&
      equal(row.saves,[h.save])&&equal(row.duration,[['timed','minute',1]])&&row.tags.includes('concentration')&&
      row.components.join('')===h.components&&!row.costCp&&!row.consumes);
    const component={verbal:h.components.includes('V'),somatic:h.components.includes('S')};
    if(h.material)component.material={id:h.material};
    return {local:true,component,focus:true,seconds:60,target:{kind:'local'}};
  }
  function inspect(s,q,scene,dc){
    check(q.actor===s.turn.active&&q.id===id&&q.revision===s.revision&&s.revision===scene.revision&&
      valid(q.decision)&&[6,7].includes(q.rank)&&!q.ready&&!Object.hasOwn(q,'point')&&
      !Object.hasOwn(q,'condition')&&stamp(s.sceneStamp)&&Number.isSafeInteger(dc)&&dc>0);
    const a=choice(lookup(s,q.actor),q.decision);
    check(a.stamp===s.sceneStamp&&a.revision===s.revision&&a.place===scene.id&&a.reviewed===true&&
      a.spell===id&&a.actor===q.actor&&a.rank===q.rank&&equal(q.targets,a.subjects));
    const k=target(s,q,scene,h.feet),facts=h.inspect(s,k,a);
    const {revision:_,...terms}=a;
    const seal=createHash('sha256').update(JSON.stringify([q.decision,terms,dc,s.clock,s.turnNo,s.units,facts])).digest('hex');
    return {k,facts,seal};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const {seal}=inspect(s,q,scene,grant.dc);
    return {result:{ids:[...q.targets],seal,dc:grant.dc}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(c.targets,result.ids)&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
    const {k,facts,seal}=inspect(before,{...after.last.choice,revision:before.revision},scene,result.dc);
    check(result.seal===seal);
    const out=structuredClone(after),r=source(out,c,k,result.dc);
    const e=h.apply(out,r,facts,die(draw,out.last.rolls));
    out.last.events=[e];out.last.local={id,instance:c.instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports={handler,target,source,condition};
