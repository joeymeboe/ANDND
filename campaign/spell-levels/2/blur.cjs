'use strict';
// PHB 2014 p. 219. The observer's senses are private host facts for
// this particular ordered pair, separate from general attack modifiers.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,stamp,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const World=require('../../spell-world/targets.cjs');
const level=2,seconds=60;
// Both defensive illusions occupy the caster's space. They create no
// independent creature, position, movement cost or selectable target.
function illusion(id){
  check(id==='blur'||id==='mirror-image');
  const focus=id==='blur',target=Object.freeze({kind:'self',range:0});
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      equal(row.range,['point','self',null])&&equal(row.duration,[['timed','minute',1]])&&
      row.tags.includes('concentration')===focus&&row.components.join('')===(focus?'V':'VS'));
    return {local:true,target,component:{verbal:true,somatic:!focus},focus,seconds};
  }
  function inspect(s,q,scene){
    const u=subject(s,q.actor);
    check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      ['point','condition','decision','ready'].every(k=>!Object.hasOwn(q,k))&&
      scene.revision===s.revision&&scene.id===u.place&&stamp(s.sceneStamp)&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
    const frame=World.bind(scene,q.actor,target,q.targets);
    check(!u.dead&&u.kind!=='object'&&key(frame.positions[0])===key(u.position));
    return {ids:[],actor:q.actor,stamp:s.sceneStamp,place:u.place,position:frame.positions[0],start:s.clock};
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&q.rank===grant.rank&&grant.pool===debit.pool);
    return {result:inspect(s,q,scene)};
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
      equal(before.units,after.units)&&equal(result,inspect(before,after.last.choice,scene))&&
      (!focus||!after.effects.some(r=>r.caster===c.actor&&r.concentration&&inTime(after,r))));
    const row={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
      start:after.clock,until:after.clock+seconds,concentration:focus,...(focus?{}:{images:3})};
    return {...after,effects:[...after.effects,row],last:{...after.last,local:{id,instance:c.instance}}};
  }
  // An overlapping copy never stacks. Read the newest unsuppressed source.
  function active(s,k){
    return s.effects.findLast(r=>r.spell===id&&r.target===k&&r.caster===k&&
      r.concentration===focus&&!r.suppressed&&inTime(s,r));
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
function perception(s,attacker,target){
  const evidence=s.attackModifiers?.[attacker]?.[target]?.illusion;
  check(evidence&&['sees','reliesOnSight','seesThrough'].every(k=>typeof evidence[k]==='boolean'));
  const {sees,reliesOnSight,seesThrough}=evidence;
  return {sees,reliesOnSight,seesThrough};
}
const rule=illusion('blur');
function observe(s,attacker,target){
  const r=rule.active(s,target);
  if(!r)return null;
  const facts=perception(s,attacker,target);
  return {instance:r.instance,...facts,disadvantage:Number(facts.reliesOnSight&&!facts.seesThrough)};
}
const disadvantage=(s,attacker,target)=>observe(s,attacker,target)?.disadvantage??0;
module.exports=Object.freeze({...rule,observe,disadvantage,illusion,perception});
