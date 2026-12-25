'use strict';
// SCC 38. The source owner has rolled, but has not applied the success.
// Keep its receipt private. A reaction never re-pays the original event.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,creature,World,Conditions,series}=require('../../dm-spell-instant.cjs');
const {sync,valid}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {lowerSuccess}=require('../../spell-engine/rolls.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='silvery-barbs',level=1;
const target={kind:'creature',range:60,sight:true,max:2};
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'reaction']])&&
    equal(row.range,['point','feet',60])&&equal(row.duration,[['instant',null,null]])&&
    row.components.join('')==='V'&&!row.tags.includes('concentration'));
  return {local:true,component:{verbal:true,somatic:false},target,focus:false,seconds:0};
}
function verify(s,e,scene,ids){
  const {actor,source}=e,place=creature(s,actor).place;
  const traits=Conditions.traits(s,actor);
  check(e.reviewed===true&&e.visible===true&&e.suspended===true&&e.unresolved===true&&
    e.rolled===true&&e.spell===id&&valid(e.token)&&Number.isSafeInteger(e.rank)&&e.rank>=1&&e.rank<=7&&
    e.turn===s.turnSerial&&Number.isSafeInteger(e.turn)&&e.stamp===s.sceneStamp&&
    e.active===s.turn.active&&(s.context==='board'||require('../../spell-build/integration/overnight-window.cjs').allows(s,e,scene))&&s.places?.[place]?.authorized===true&&
    traits.canAct&&!traits.noReaction&&!traits.blinded&&ids[0]===source&&
    ids.every(k=>creature(s,k).place===place)&&scene.revision===s.revision);
  lowerSuccess(e.kind,e.roll);
  const frame=World.bind(scene,actor,target,ids);
  check(frame.positions.every((p,i)=>equal(p,s.units[i?ids[i-1]:actor].position)));
  if(ids.length===2)check(!s.effects.some(r=>r.spell===id&&r.target===ids[1]&&Conditions.inTime(s,r)));
  return frame.positions;
}
function trigger(s,e,scene){
  sync(s,e);
  check(!s.pending&&!s.focusSave&&!s.review&&!s.interrupt&&!s.turn.prompt&&!s.pendingFall&&
    !s.suspendedShunt&&!s.shuntVerdict&&!s.suspendedBarbs&&!s.barbsVerdict&&!s.offeredReactions&&
    !s.localChoice&&['hero','ally'].includes(e.actor));
  const positions=verify(s,e,scene,[e.source]);
  const out=structuredClone(s);
  out.turn=Timing.trigger(s.turn,e.actor,e.event,e.rank);
  out.suspendedBarbs=structuredClone({event:e,positions});
  out.offeredReactions=[id];out.revision++;
  return out;
}
function prompt(s,actor,event){
  const e=s.suspendedBarbs?.event;
  check(e&&e.actor===actor&&e.event===event&&e.revision+1===s.revision&&e.turn===s.turnSerial&&
    e.active===s.turn.active&&e.stamp===s.sceneStamp&&s.turn.prompt?.event===event&&
    s.turn.prompt.actor===actor&&s.turn.prompt.kind==='reaction'&&s.turn.prompt.rank===e.rank&&
    equal(s.offeredReactions,[id])&&!s.barbsVerdict);
  return e;
}
function measure(s,q,scene){
  const e=prompt(s,q.actor,q.trigger);
  check(q.id===id&&q.decision===e.token&&q.rank===e.rank&&q.revision===s.revision&&
    !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point'));
  const positions=verify(s,e,scene,q.targets);
  check(equal(positions.slice(0,2),s.suspendedBarbs.positions));
  return {ids:q.targets.slice(),positions,event:structuredClone(e)};
}
function bind(s,q,scene,components,grant,debit){
  check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return {result:measure(s,q,scene)};
}
function settle(out,roll,reroll){
  const {event,token,turn,active,stamp,source,actor,kind}=out.suspendedBarbs.event;
  out.barbsVerdict={event,token,turn,active,stamp,source,actor,kind,revision:out.revision,roll,reroll};
  delete out.suspendedBarbs;delete out.offeredReactions;
  return out;
}
function decline(s,event){
  sync(s,event);
  const e=prompt(s,event.actor,event.event),out=structuredClone(s);
  out.turn=Timing.pass(s.turn,event.actor,event.event);out.revision++;
  return settle(out,structuredClone(e.roll),null);
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after),q=after.last.choice;
  check(c?.id===id&&!after.last.local&&equal(before.units,after.units)&&
    equal(result,measure(before,q,scene)));
  const out=structuredClone(after),e=result.event,recipient=result.ids[1];
  const reroll=series(out.last.rolls,draw)(20);
  const roll=lowerSuccess(e.kind,e.roll,reroll);
  if(recipient)out.effects.push({spell:id,caster:q.actor,target:recipient,rank:q.rank,
    instance:c.instance,concentration:false,start:out.clock,until:out.clock+60});
  out.last.local={id,instance:c.instance};
  out.last.events=[{id:e.source,kind:e.kind,reroll,roll,recipient:recipient??null}];
  return settle(out,roll,reroll);
}
// The original writer consumes this once, then applies the returned roll
// within its own transaction. The ordinary host never sees a public roll.
function take(s,e){
  sync(s,e);
  const v=s.barbsVerdict;
  check(v&&v.revision===s.revision&&v.actor===e.actor&&v.token===e.token&&v.event===e.event&&
    v.stamp===s.sceneStamp&&v.turn===s.turnSerial&&v.active===s.turn.active&&
    e.source===v.source&&e.kind===v.kind&&e.reviewed===true&&!s.turn.prompt);
  const world=structuredClone(s),verdict=world.barbsVerdict;
  delete world.barbsVerdict;world.revision++;
  return {world,verdict};
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,trigger,decline,bind,finish,take});
