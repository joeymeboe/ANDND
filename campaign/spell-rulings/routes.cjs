'use strict';
// Local spell continuations for measured movement and field choices.
// The only public selection is the host menu key. The shared reader owns
// grants, clocks, action and slot costs, focus and response windows.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,choice,stamp,sync,subject}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const World=require('../spell-world/targets.cjs');
const {key}=require('../spell-world/geometry.cjs');
const digest=v=>createHash('sha256').update(JSON.stringify(v,(_,x)=>
  !x||typeof x!=='object'||Array.isArray(x)?x:Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])))).digest('hex');
function bindWorld({q,scene,unit},target,point){
  const b=World.bind(scene,q.actor,target,q.targets,point);
  check(key(b.positions[0])===key(unit.position));
  return b;
}
function handler(rule,lookup){
  check(typeof lookup==='function');
  const {id,level,casting,range,duration,material,focus=false,ritual=false}=rule;
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.source==='phb'&&row.level===level&&Number.isSafeInteger(rank)&&rank>=level&&rank<=7&&
      equal(row.casting,casting)&&equal(row.range,range)&&equal(row.duration,[duration])&&
      row.tags.includes('concentration')===focus&&row.tags.includes('ritual')===ritual&&
      row.components.join('')===(material?'VSM':'VS')&&!row.consumes&&(row.costCp??0)===(rule.copper??0));
    const component={verbal:true,somatic:true};
    if(material)component.material=structuredClone(material);
    return {local:true,target:{kind:'local'},component,focus,seconds:rule.seconds??0};
  }
  function inspect(s,q,scene){
    check(q.actor===s.turn.active&&q.revision===s.revision&&s.revision===scene.revision&&stamp(s.sceneStamp)&&
      q.id===id&&['point','condition','boost','ready'].every(k=>!Object.hasOwn(q,k))&&
      Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+(rule.seconds??0)));
    const o=choice(lookup(s,q.actor),q.decision),unit=subject(s,q.actor),place=unit.place;
    check(o.reviewed===true&&o.spell===id&&o.actor===q.actor&&o.rank===q.rank&&o.revision===s.revision&&
      o.stamp===s.sceneStamp&&o.place===place&&s.places?.[place]?.authorized===true&&
      equal(o.subjects,q.targets)&&q.targets.every(k=>subject(s,k).place===place));
    const input={s,q,scene,o,unit,site:s.places[place]};
    const facts=rule.inspect(input);
    const {revision,...selection}=o;
    const reference=digest([scene.id,selection,unit.position]);
    const seal=digest([reference,s.clock,facts]);
    return {input,facts,reference,seal};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&debit.pool===grant.pool);
    const {input,facts,reference,seal}=inspect(s,q,scene);
    if(rule.items)rule.items(input,components);
    const binding={result:{ids:q.targets.slice(),reference,seal}};
    if(casting.length===2)binding.castingIndex=facts.castingIndex;
    return binding;
  }
  function finish(before,after,scene,result){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&equal(c.targets,result.ids)&&!after.last.local&&after.sceneStamp===before.sceneStamp);
    // A long cast finishes after elapsing the final interval. Reinspect
    // against that clock and the revision of its last authorized decision.
    const s={...after,revision:before.revision},q={...after.last.choice,revision:before.revision};
    const {input,facts,reference,seal}=inspect(s,q,scene);
    check(reference===result.reference&&seal===result.seal);
    const next=structuredClone(after);
    rule.apply(next,input,structuredClone(facts),c);
    next.last.local={id,instance:c.instance};
    return next;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
function effect(next,c,target,seconds,properties={}){
  const row={spell:c.id,caster:c.actor,target,rank:c.rank,instance:c.instance,
    start:next.clock,until:next.clock+seconds,concentration:false,...properties};
  next.effects.push(row);
  return row;
}
function active(s,k,id){
  return s.effects.findLast(e=>e.target===k&&e.spell===id&&!e.suppressed&&inTime(s,e));
}
function follow(s,e,id){
  sync(s,e);
  const row=active(s,e.actor,id),u=subject(s,e.actor);
  check(e.reviewed===true&&row&&e.instance===row.instance&&e.caster===row.caster&&e.place===u.place&&
    s.places?.[u.place]?.authorized===true&&!s.interrupt&&!s.pending&&!s.review&&!s.pendingFall);
  return row;
}
module.exports={handler,bindWorld,effect,active,follow};
