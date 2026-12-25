'use strict';
// PHB 2014 p. 254. Each touched creature owns its own termination,
// even though the caster maintains a single concentration instance.
const {isDeepStrictEqual:equal}=require('node:util');
const {choice,check,subject,sync}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const id='invisibility',level=2,seconds=3600;
function target(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {kind:'creature',range:5,sight:false,max:rank-1};
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','touch',null])&&equal(row.duration,[['timed','hour',1]])&&
    row.components.join('')==='VSM'&&!row.consumes&&!row.costCp&&
    row.tags.includes('concentration')&&row.tags.includes('higher-slot'));
  return {local:true,target:target(grant?.rank??level),focus:true,seconds,
    component:{verbal:true,somatic:true,material:{id:'eyelash-in-gum-arabic'}}};
}
function handler(lookup){
  function inspect(s,q,scene){
    sync(s,{revision:q.revision,actor:q.actor,stamp:s.sceneStamp});
    const a=choice(lookup(s,q.actor),q.decision);
    check(q.id===id&&q.actor===s.turn.active&&scene.revision===s.revision&&
      ['point','condition','ready'].every(k=>!Object.hasOwn(q,k))&&Number.isSafeInteger(s.clock+seconds)&&
      a.spell===id&&a.actor===q.actor&&a.rank===q.rank&&a.touch===true&&a.reviewed===true&&
      a.stamp===s.sceneStamp&&a.revision===s.revision&&a.place===scene.id&&
      s.places?.[a.place]?.authorized===true&&equal(a.subjects,q.targets));
    const frame=bind(scene,q.actor,target(q.rank),q.targets);
    for(const [i,k] of [q.actor,...q.targets].entries()){
      const u=subject(s,k);
      check(!u.dead&&u.kind!=='object'&&u.place===a.place&&key(u.position)===key(frame.positions[i]));
    }
    const {revision,...terms}=a;
    return {ids:[...q.targets],seal:hash([terms,q.decision,s.clock,frame.positions,frame.result])};
  }
  function quote(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene)};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
      equal(before.units,after.units)&&equal(result,inspect(before,{...after.last.choice,revision:before.revision},scene)));
    const n=structuredClone(after);
    for(const k of c.targets){
      const conditionId=id+'-'+c.instance+'-'+k;
      n.effects.push({spell:id,target:k,caster:c.actor,instance:c.instance,rank:c.rank,concentration:true,
        start:n.clock,until:n.clock+seconds,condition:'invisible',conditionId});
      check(Conditions.unique(n,k,conditionId));
    }
    n.last.local={id,instance:c.instance};
    return n;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind:quote,finish});
}
const live=(s,r,k)=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r);
const active=(s,k)=>s.effects.some(r=>live(s,r,k));
function invisible(s,k){
  const u=s.units[k];
  if(!u)return false;
  const owner=u.kind==='object'?u.wornBy||u.carriedBy||u.heldBy:k;
  return !!s.units[owner]&&active(s,owner)&&Conditions.list(s,owner).some(c=>c.kind==='invisible'&&
    s.effects.some(r=>live(s,r,owner)&&c.id===r.conditionId));
}
// Private staged hook, called after the actual attack roll (hit or miss)
// or for a paid cast. A preview and a rejected command cannot reveal anyone.
function reveal(s,{actor,kind,instance}){
  check(kind==='attack'||kind==='cast');
  const matches=r=>live(s,r,actor)&&(instance===undefined||instance===r.instance);
  if(!s.effects.some(matches))return false;
  s.effects=s.effects.filter(r=>!matches(r));
  return true;
}
module.exports=Object.freeze({id,level,spec,handler,active,invisible,reveal});
