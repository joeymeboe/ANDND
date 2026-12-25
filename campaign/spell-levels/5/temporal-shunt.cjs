'use strict';
// EGW 189. The host suspends the exact triggering event. Never generate an
// event from an aim choice or replay an already staged roll or spell debit.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,creature,World,Conditions,series,save}=require('../../dm-spell-instant.cjs');
const {sync,valid}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const R=require('../../spell-world/relocation.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='temporal-shunt',level=5;
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'reaction']])&&
    equal(row.range,['point','feet',120])&&equal(row.duration,[['timed','round',1]])&&
    row.components.join('')==='VS'&&!row.tags.includes('concentration')&&row.tags.includes('dunamancy'));
  return {local:true,component:{verbal:true,somatic:true},target:{kind:'creature',range:120,sight:true},
    focus:false,seconds:6};
}
function trigger(s,e,scene){
  sync(s,e);
  const t=creature(s,e.source,'wis'),u=creature(s,e.actor);
  check(e.reviewed===true&&e.visible===true&&e.suspended===true&&e.spell===id&&
    e.source!==e.actor&&t.place===u.place&&s.turn.active===e.source&&(s.context==='board'||require('../../spell-build/integration/overnight-window.cjs').allows(s,e,scene))&&
    s.places?.[t.place]?.authorized===true&&s.turnSerial===e.turn&&Number.isSafeInteger(e.turn)&&
    Number.isSafeInteger(e.rank)&&e.rank>=level&&e.rank<=7&&valid(e.token)&&
    !s.pending&&!s.review&&!s.interrupt&&!s.suspendedShunt&&!s.shuntVerdict&&!s.turn.prompt&&
    !s.localChoice&&!s.offeredReactions&&!Conditions.traits(s,e.actor).noReaction);
  if(e.kind==='attack')check(e.rolled===true&&e.unresolved===true);
  else check(e.kind==='casting'&&e.started===true&&e.paymentRecorded===true&&e.unresolved===true);
  const out=structuredClone(s);
  out.turn=Timing.trigger(s.turn,e.actor,e.event,e.rank);
  out.offeredReactions=[id];out.suspendedShunt=structuredClone(e);
  out.revision++;return out;
}
function decide(out,blocked){
  const e=out.suspendedShunt;
  out.shuntVerdict={source:e.source,event:e.event,kind:e.kind,
    resolution:blocked?(e.kind==='attack'?'miss':'wasted'):'continue'};
  delete out.suspendedShunt;delete out.offeredReactions;
}
function decline(s,e){
  sync(s,e);
  check(!s.interrupt&&s.suspendedShunt?.actor===e.actor&&s.suspendedShunt.event===e.event);
  const out=structuredClone(s);
  out.turn=Timing.pass(s.turn,e.actor,e.event);decide(out,false);out.revision++;return out;
}
function measure(s,q,scene,dc){
  const e=s.suspendedShunt;
  check((s.context==='board'||require('../../spell-build/integration/overnight-window.cjs').allows(s,e,scene))&&e?.event===q.trigger&&e.actor===q.actor&&e.token===q.decision&&q.id===id&&q.rank===e.rank&&
    e.stamp===s.sceneStamp&&s.turnSerial===e.turn&&q.targets[0]===e.source&&Number.isSafeInteger(dc)&&
    !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&!Conditions.traits(s,q.actor).noReaction);
  const frame=World.bind(scene,q.actor,{kind:'creature',range:120,sight:true,max:q.rank-4},q.targets);
  const subjects=q.targets.map(k=>{
    const u=creature(s,k,'wis');
    check(k!==q.actor&&!s.shunted?.[k]&&u.place===s.units[q.actor].place&&(u.width??1)===1&&
      u.occupies!==false&&(!u.conditions||Array.isArray(u.conditions)));
    R.measured(s,u.place,u.position);
    check(q.targets.every(t=>distance(u.position,s.units[t].position)<=30));
    return {id:k,origin:u.position,place:u.place,wis:u.saves.wis};
  });
  return {ids:q.targets.slice(),subjects,dc,trigger:structuredClone(e),positions:frame.positions};
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.pool===debit.pool&&grant.id===id&&grant.rank===q.rank);
  return {result:measure(s,q,scene,grant.dc)};
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after),q=after.last.choice;
  check(c?.id===id&&!after.last.local&&equal(before.units,after.units)&&
    equal(result,measure(before,q,scene,result.dc)));
  const out=structuredClone(after),die=series(out.last.rolls,draw);
  const outcomes=result.subjects.map(t=>({id:t.id,save:save(before,t.id,'wis',result.dc,die,scene,false).save}));
  for(const [i,event] of outcomes.entries()){
    if(event.save.passes)continue;
    const k=event.id,u=out.units[k],t=result.subjects[i];
    (out.shunted??={})[k]={actor:k,origin:t.origin,place:t.place,event:q.trigger,
      instance:c.instance,caster:q.actor,turn:before.turnSerial,omitFromMemory:true};
    u.place=null;delete u.position;
  }
  decide(out,!outcomes[0].save.passes);
  out.last.events=outcomes;out.last.local={id,instance:c.instance};
  return out;
}
function returnAtStart(s,e){
  sync(s,e);const k=e.actor,t=s.shunted?.[k];
  check(e.reviewed===true&&e.kind==='turn-start'&&s.turn.active===k&&t?.actor===k&&
    t.instance===e.instance&&t.event===e.event&&s.turnSerial===e.turn&&e.turn>t.turn&&
    e.firstSince===t.turn&&!s.turn.prompt&&!s.interrupt&&!s.pending&&s.units[k].place===null);
  const out=R.empty(s,t.place,t.origin)?R.placeAll(s,t.place,[{id:k,position:t.origin}]):
    R.nearest(s,t.place,t.origin,[k]);
  delete out.shunted[k];out.revision++;
  return out;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,trigger,decline,bind,finish,returnAtStart});
