'use strict';
// PHB 2014 p. 242. The host owns the selected mode, the original melee
// hit and its timing. The shield is a personal, nonconcentration effect.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,named,creature,series,dice,Conditions,World}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='fire-shield',level=4,seconds=600;
const target=Object.freeze({kind:'self',range:0});
const modes={warm:{resist:'cold',damage:'fire'},chill:{resist:'fire',damage:'cold'}};
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','self',null])&&equal(row.duration,[['timed','minute',10]])&&
    row.components.join('')==='VSM'&&!row.consumes&&!row.costCp&&!row.tags.includes('concentration')&&
    equal(row.damageTypes,['cold','fire']));
  return {local:true,component:{verbal:true,somatic:true,material:{id:'phosphorus-or-firefly'}},
    target,focus:false,seconds};
}
function measure(s,q,scene){
  const {shield,stamp}=named(s,q);
  check(q.id===id&&q.actor===s.turn.active&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
    !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&typeof shield==='string'&&Object.hasOwn(modes,shield)&&
    Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
  const frame=World.bind(scene,q.actor,target,q.targets);
  frame.result={ids:[],actor:q.actor,rank:q.rank,shield,stamp,start:s.clock,position:frame.positions[0]};
  return frame;
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return measure(s,q,scene);
}
function finish(before,after,scene,result){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
    equal(measure(before,after.last.choice,scene).result,result));
  const next=structuredClone(after);
  next.effects.push({spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
    concentration:false,start:next.clock,until:next.clock+seconds,shield:result.shield});
  next.last.local={id,instance:c.instance};
  return next;
}
// Apply only the newest active copy. Dismissal, expiry or suppression can
// reveal an older copy without ever editing the underlying creature sheet.
function active(s,actor){
  return s.effects.findLast(r=>r.spell===id&&r.caster===actor&&r.target===actor&&
    r.concentration===false&&typeof r.shield==='string'&&Object.hasOwn(modes,r.shield)&&
    !r.suppressed&&Conditions.inTime(s,r));
}
function resist(s,actor){
  const r=active(s,actor);
  return r?[modes[r.shield].resist]:[];
}
// Radius facts only. The scene owner adjudicates walls and other light.
function light(s,actor){
  return active(s,actor)?{brightFeet:10,dimAdditionalFeet:10}:null;
}
// Called once on the host's staged hit before moving either creature.
// No new action, cast, reaction, or discretionary roll for the shield owner.
function retaliate(s,hit,draw){
  const {revision,attacker,target,serial,instance}=hit;
  check(stamp(s.sceneStamp)&&hit.stamp===s.sceneStamp&&hit.reviewed===true&&hit.kind==='attack'&&
    revision===s.revision&&!s.focusSave&&Number.isSafeInteger(serial)&&serial>=0&&
    typeof hit.passes==='boolean'&&typeof hit.melee==='boolean');
  const src=active(s,target);
  if(!hit.passes||!hit.melee||!src)return null;
  check(instance===src.instance&&serial>(src.lastAttack??-1));
  const u=creature(s,attacker),v=creature(s,target);
  check(typeof u.place==='string'&&u.place.length&&typeof v.place==='string'&&v.place.length&&
    [u,v].every(x=>[x.position.q,x.position.r,x.position.z??0].every(Number.isSafeInteger)));
  if(u.place!==v.place||distance(u.position,v.position)>5)return null;
  const event={id:attacker,instance,serial,rolls:[]},die=series(event.rolls,draw);
  const part={type:modes[src.shield].damage,...dice(die,8,2)};
  require('../../spell-engine/attacks.cjs').damage(s,event,part,{magical:true},die);
  active(s,target).lastAttack=serial;
  return event;
}
function dismiss(s,e){
  sync(s,e);
  const {actor,instance}=e;
  check(e.kind==='dismiss'&&e.reviewed===true&&s.turn.active===actor&&!s.focusSave&&!s.pending&&
    !s.review&&!s.interrupt&&!s.pendingFall&&!s.travelPending&&Conditions.traits(s,actor).canAct);
  const selected=active(s,actor);
  check(selected&&selected.instance===instance);
  const next=structuredClone(s);
  next.turn=Timing.use(next.turn,actor,'action',0);
  next.effects.splice(s.effects.indexOf(selected),1);
  next.revision++;
  return next;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,active,resist,light,retaliate,dismiss});
