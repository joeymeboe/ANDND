// Resolve inside the host transaction after payment, before journal commit.
// Only the server owns the subject table and its opaque decision references.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('../spell-engine/completion.cjs');
const {check,valid,choice,subject}=require('./host.cjs');
function adapter(rule,lookup){
  function validate(s,q){
    check(q.id===rule.id&&q.revision===s.revision&&q.actor===s.turn.active&&
      Array.isArray(q.targets)&&valid(q.decision));
    const offered=choice(lookup(s,q.actor),q.decision);
    check(offered.actor===q.actor&&offered.spell===q.id&&offered.rank===q.rank&&offered.stamp===s.sceneStamp&&
      offered.revision===s.revision&&equal(offered.subjects,q.targets)&&valid(offered.option));
    for(const k of q.targets)subject(s,k);
    return {actor:q.actor,stamp:s.sceneStamp,spell:q.id,rank:q.rank,decision:q.decision,subjects:[...q.targets]};
  }
  function finish(before,after,approved,draw){
    const paid=completed(before,after);
    if(!paid)return null;
    const q={...after.last.choice,revision:before.revision};
    check(paid.id===rule.id&&equal(validate(before,q),approved)&&before.sceneStamp===after.sceneStamp);
    const offer=choice(lookup(before,q.actor),q.decision);
    const instance='cast-'+paid.instance;
    const event={kind:'resolved',revision:after.revision,stamp:approved.stamp,actor:paid.actor,
      instance,spell:paid.id,rank:paid.rank,targets:paid.targets,option:offer.option};
    const next=rule.apply(after,event,offer.authority,draw);
    check(equal(next.casters,after.casters)&&next.clock===after.clock&&next.revision===after.revision+1);
    next.revision=after.revision;
    const row=next.conversations?.[instance];
    const continuation=row?{kind:rule.id==='sending'?'reply':'question',
      actor:rule.id==='sending'?row.target:row.actor,instance,subject:row.target,decision:approved.decision}:null;
    return {state:next,continuation};
  }
  return {validate,finish};
}
module.exports={adapter};
