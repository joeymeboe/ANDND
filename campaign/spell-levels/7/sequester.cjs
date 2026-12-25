'use strict';
// PHB 2014 p. 274. The component is one reviewed mixture of diamond,
// emerald, ruby and sapphire dust. One paid source supplies the suspension,
// invisibility, divination protection and optional termination condition.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,subject,choice,sync}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const id='sequester',level=7;
function spec(row){
  check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&
    row.costCp===500000&&row.consumes===true&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','touch',null])&&equal(row.duration,[['permanent',null,null]])&&
    !row.tags.includes('concentration'));
  return {local:true,target:{kind:'either',range:5,sight:false},focus:false,seconds:null,
    component:{verbal:true,somatic:true,material:{id:'sequester-gem-powder',minCopper:500000,consume:true}}};
}
function location(s,k){
  const u=subject(s,k);
  if(u.kind!=='object')return u;
  const holders=new Set([u.heldBy,u.wornBy,u.carriedBy].filter(Boolean));
  check(holders.size<=1);
  if(!holders.size)return u;
  const carrier=subject(s,[...holders][0]);
  check(carrier.kind!=='object');
  return carrier;
}
function deadline(s,trigger){
  if(trigger===null)return null;
  check(trigger&&Object.keys(trigger).length===2);
  if(trigger.kind==='event'){check(valid(trigger.token));return null}
  check(trigger.kind==='elapsed'&&Number.isSafeInteger(trigger.seconds)&&trigger.seconds>0&&
    Number.isSafeInteger(s.clock+trigger.seconds));
  return s.clock+trigger.seconds;
}
function handler(lookup){
  function inspect(s,q,scene){
    sync(s,{actor:q.actor,stamp:s.sceneStamp,revision:q.revision});
    const a=choice(lookup(s,q.actor),q.decision);
    check(q.id===id&&q.actor===s.turn.active&&q.rank===level&&scene.revision===s.revision&&
      ['point','condition','ready'].every(k=>!Object.hasOwn(q,k))&&q.targets.length===1&&
      a.spell===id&&a.actor===q.actor&&a.rank===level&&a.reviewed===true&&a.touch===true&&
      a.stamp===s.sceneStamp&&a.revision===s.revision&&a.place===scene.id&&
      equal(a.subjects,q.targets)&&['creature','object'].includes(a.kind)&&s.places?.[a.place]?.authorized===true);
    const k=q.targets[0],u=subject(s,k),actor=subject(s,q.actor),at=location(s,k);
    const frame=bind(scene,q.actor,{kind:a.kind,range:5,sight:false},q.targets);
    check((u.kind??'creature')===a.kind&&!u.dead&&!u.destroyed&&at.place===a.place&&actor.place===a.place&&
      key(frame.positions[0])===key(actor.position)&&key(frame.positions[1])===key(at.position)&&
      !s.effects.some(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r)));
    if(a.kind==='object')check(a.accessible===true);
    else{
      // Do not advance an unresolved personal clock during stasis.
      check(u.willing===true&&u.hp>0&&a.clocksReviewed===true&&
        !s.effects.some(r=>r.target===k&&r.spell==='regenerate'&&Conditions.inTime(s,r))&&
        !u.conditions?.some(c=>c.spell==='harm'&&c.kind==='disease')&&
        !s.banishmentTransit?.[k]&&!s.blinkTransit?.[k]&&!s.etherealTransit?.[k]);
    }
    const until=deadline(s,a.trigger),{revision,...terms}=a;
    const seal=hash([terms,q.decision,s.clock,k,u,frame.positions,frame.result]);
    return {seal,until,kind:a.kind,trigger:a.trigger,item:a.item};
  }
  function quote(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const {seal,item}=inspect(s,q,scene);
    if(components.method==='item')check(item===components.itemId&&components.consume);
    else check(components.method==='none'&&item===undefined);
    return {result:{ids:[...q.targets],seal}};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&
      before.clock===after.clock&&equal(before.units,after.units)&&equal(c.targets,result.ids));
    const facts=inspect(before,{...after.last.choice,revision:before.revision},scene);
    check(facts.seal===result.seal);
    const n=structuredClone(after),k=c.targets[0],conditionId=id+'-'+c.instance+'-'+k;
    if(facts.kind==='creature'&&n.casters[k])Focus.release(n,k);
    n.effects.push({spell:id,target:k,caster:c.actor,instance:c.instance,rank:c.rank,
      concentration:false,start:n.clock,until:facts.until,wardKind:facts.kind,
      condition:'invisible',conditionId,trigger:structuredClone(facts.trigger)});
    check(Conditions.unique(n,k,conditionId));
    n.last.local={id,instance:c.instance};
    return n;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind:quote,finish});
}
const live=(s,r,k)=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r);
const active=(s,k)=>s.effects.some(r=>live(s,r,k));
const suspended=(s,k)=>s.effects.some(r=>live(s,r,k)&&r.wardKind==='creature');
function invisible(s,k){
  // A sequestered object remains hidden through a change of bearer.
  // Its bearer is a distinct subject and gains no benefit from it.
  return !!s.units[k]&&active(s,k)&&Conditions.list(s,k).some(c=>c.kind==='invisible'&&
    s.effects.some(r=>live(s,r,k)&&r.conditionId===c.id));
}
function traits(s,k){
  if(!active(s,k))return null;
  return {divinationTarget:false,scryingSensor:false,...(suspended(s,k)?{timePasses:false,ages:false}:{})};
}
// Staged after defenses. Fully prevented damage never wakes the subject.
function damaged(s,k,amount){
  check(Number.isSafeInteger(amount)&&amount>=0);
  if(!amount||!active(s,k))return false;
  s.effects=s.effects.filter(r=>!live(s,r,k));
  return true;
}
// Only an attested local occurrence can satisfy a matching opaque token.
// Elapsed-time conditions expire directly on the shared world clock.
function occurrence(s,e){
  sync(s,e);
  const k=e.target,at=location(s,k);
  const matches=s.effects.filter(r=>live(s,r,k)&&r.instance===e.instance&&r.caster===e.caster);
  check(e.kind==='occurrence'&&e.reviewed===true&&e.occurred===true&&matches.length===1&&
    matches[0].trigger?.kind==='event'&&matches[0].trigger.token===e.token&&e.place===at.place&&
    [e.point.q,e.point.r,e.point.z??0].every(Number.isSafeInteger)&&
    distance(measured(s,at.place,at.position),measured(s,e.place,e.point))<=5280);
  const n=structuredClone(s);
  n.effects.splice(s.effects.indexOf(matches[0]),1);
  n.revision++;
  return Links.reconcile(s,n);
}
module.exports=Object.freeze({id,level,spec,handler,active,invisible,suspended,traits,damaged,occurrence});
