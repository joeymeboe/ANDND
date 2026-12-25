// Private decision references bind one approved host selection. On completing
// a long cast, remeasure its location and recheck the original selection.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,valid,subject}=require('./host.cjs');
const {die}=require('./influence.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const W=require('../spell-world/targets.cjs');
const {key}=require('../spell-world/geometry.cjs');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const handlers=new Map([
  ['magic-jar',()=>require('../spell-levels/6/magic-jar.cjs')],
  ['planar-ally',()=>require('../spell-levels/6/planar-ally.cjs')],
  ['soul-cage',()=>require('../spell-levels/6/soul-cage.cjs')],
  ['tashas-otherworldly-guise',()=>require('../spell-levels/6/tashas-otherworldly-guise.cjs')],
  ['tensers-transformation',()=>require('../spell-levels/6/tensers-transformation.cjs')]
]);
function handler(id,lookup){
  check(handlers.has(id)&&typeof lookup==='function');
  const h=handlers.get(id)(),{level,focus=false,material,seconds=0}=h;
  const clock=h.casting[1]==='minute'?h.casting[0]*60:0;
  function spec(row){
    const duration=seconds===null?['permanent',null,null]:seconds===0?['instant',null,null]:
      seconds>=3600?['timed','hour',seconds/3600]:['timed','minute',seconds/60];
    check(row.id===id&&row.level===level&&equal(row.casting,[h.casting])&&
      equal(row.range,h.range)&&equal(row.duration,[duration])&&row.tags.includes('concentration')===focus&&
      row.components.join('')===(material?'VSM':'VS')&&!row.consumes&&
      (row.costCp??0)===(material?.minCopper??0));
    const component={verbal:true,somatic:true};
    if(material)component.material=material;
    return {local:true,component,target:{kind:'local'},focus,seconds};
  }
  function inspect(s,q,scene,auth){
    const u=subject(s,q.actor),place=u.place;
    check(q.id===id&&q.revision===s.revision&&s.revision===scene.revision&&s.places?.[place]?.authorized===true&&
      scene.id===place&&stamp(s.sceneStamp)&&valid(q.decision)&&!q.ready&&!Object.hasOwn(q,'point')&&
      !Object.hasOwn(q,'condition')&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
      !u.dead&&u.hp>0&&Number.isSafeInteger(auth.dc)&&auth.dc>0&&Number.isSafeInteger(auth.mod)&&
      (q.actor===s.turn.active||h.casting[1]==='reaction')&&Number.isSafeInteger(s.clock+clock+seconds));
    const offer=choice(lookup(s,q.actor),q.decision);
    check(offer.stamp===s.sceneStamp&&offer.revision===s.revision&&offer.place===place&&offer.reviewed===true&&
      offer.spell===id&&offer.actor===q.actor&&offer.rank===q.rank&&equal(offer.subjects,q.targets));
    if(material?.minCopper)check(valid(auth.item)&&offer.item===auth.item);
    const kind=id==='planar-ally'?'point':h.range[1]==='self'?'self':'creature';
    const spec={kind,range:h.range[2]??0,sight:kind==='creature'};
    const pick=W.bind(scene,q.actor,spec,q.targets,kind==='point'?offer.position:undefined);
    check(key(pick.positions[0])===key(u.position));
    const target=kind==='creature'?q.targets[0]:q.actor;
    if(kind==='creature'){
      const t=subject(s,target);
      check(t.place===place&&t.kind!=='object'&&key(t.position)===key(pick.positions[1]));
    }
    check(!s.effects.some(r=>r.spell===id&&r.target===target&&inTime(s,r)&&!(focus&&r.caster===q.actor)));
    const facts=h.inspect(s,q,offer,auth),{revision:skip,...terms}=offer,{revision:ignore,...geometry}=pick;
    const reference=hash([q.decision,terms,auth]);
    return {facts,target,reference,seal:hash([reference,geometry,s.units,s.turnNo,facts])};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const auth={dc:grant.dc,mod:grant.attack-s.casters[q.actor].proficiency,item:components.itemId??null};
    const {reference,seal}=inspect(s,q,scene,auth);
    return {result:{ids:q.targets.slice(),reference,seal,auth}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&equal(result.ids,c.targets)&&!after.last.local&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&after.clock-before.clock===(clock?before.pending?.remaining:0));
    const {facts,target,seal}=inspect(before,{...after.last.choice,revision:before.revision},scene,result.auth);
    check(result.seal===seal);
    const out=structuredClone(after),roll=die(draw,out.last.rolls);
    const row={spell:id,target,instance:c.instance,rank:c.rank,caster:c.actor,start:out.clock,
      until:seconds===null?null:out.clock+seconds,concentration:focus};
    out.last.events=[h.apply(out,row,structuredClone(facts),roll)];
    out.last.local={id,instance:c.instance};
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports={handler};
