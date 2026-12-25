'use strict';
// The existing world reducer owns the descent, final position, grounded
// state, impact and removal of each individual protection on landing.
const {isDeepStrictEqual:equal}=require('node:util');
const Timing=require('../../../game/spell-timing.js');
const {check,sync,subject,valid}=require('../../spell-rulings/host.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {same}=require('../../spell-world/surfaces.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const C=require('../../spell-engine/conditions.cjs');
const integer=Number.isSafeInteger,id='feather-fall';
function falling(s,actor,r){
  const u=subject(s,r.actor),caster=subject(s,actor);
  check(!u.dead&&u.kind!=='object'&&u.place===caster.place&&same(u.position,r.from)&&
    valid(r.id)&&integer(r.feet)&&r.feet>0&&r.feet===5*(r.from.z-r.landing.z)&&
    r.from.q===r.landing.q&&r.from.r===r.landing.r&&distance(caster.position,r.from)<=60);
}
function trigger(s,e){
  sync(s,e);
  const first=s.pendingFall?.[0],t=C.traits(s,e.actor);
  check(first&&first.id===e.occurrence&&e.spell===id&&e.reviewed===true&&e.witnessed===true&&
    e.turn===s.turnNo&&integer(e.turn)&&integer(e.rank)&&e.rank>=1&&e.rank<=7&&
    e.event===s.turn.event+1&&['hero','ally'].includes(e.actor)&&s.casters[e.actor]?.actor===e.actor&&
    t.canAct&&!t.noReaction&&!C.active(s,e.actor,'slow')&&!s.pending&&!s.interrupt&&!s.turn.prompt&&
    !s.focusSave&&!s.review&&!s.offeredReactions&&!s.featherPrompt&&
    !first.featherAsked?.includes(e.actor)&&
    !Object.values(s.counterOffers??{}).some(ids=>ids.includes(e.actor)));
  falling(s,e.actor,first);
  const out=structuredClone(s);
  out.turn=Timing.trigger(s.turn,e.actor,e.event,e.rank);
  (out.pendingFall[0].featherAsked??=[]).push(e.actor);
  out.featherPrompt={event:e.event,occurrence:e.occurrence,actor:e.actor,rank:e.rank,turn:e.turn,
    stamp:e.stamp,revision:s.revision+1,queue:structuredClone(out.pendingFall)};
  out.offeredReactions=[id];
  out.revision++;
  return out;
}
function prompt(s,actor,event){
  const f=s.featherPrompt;
  check(f&&f.actor===actor&&f.event===event&&s.revision===f.revision&&s.sceneStamp===f.stamp&&
    s.turnNo===f.turn&&equal(s.pendingFall,f.queue)&&equal(s.offeredReactions,[id])&&
    equal(s.turn.prompt,{kind:'reaction',actor,event,rank:f.rank}));
  return f;
}
function clear(s){
  delete s.featherPrompt;
  delete s.offeredReactions;
}
function decline(s,e){
  sync(s,e);
  prompt(s,e.actor,e.event);
  const out=structuredClone(s);
  out.turn=Timing.pass(s.turn,e.actor,e.event);
  clear(out);out.revision++;
  return out;
}
function inspect(s,q,scene,a){
  const f=prompt(s,q.actor,q.trigger);
  check(a.event===f.event&&a.occurrence===f.occurrence&&a.clearance===true&&q.rank===f.rank&&
    new Set(s.pendingFall.map(r=>r.actor)).size===s.pendingFall.length);
  const frame=bind(scene,q.actor,{kind:'creature',sight:false,range:60,max:5},q.targets);
  check(same(frame.positions[0],s.units[q.actor].position));
  const targets=q.targets.map((target,i)=>{
    const row=s.pendingFall.find(r=>r.actor===target);
    check(row&&row.feet<=60&&same(frame.positions[i+1],row.from)&&
      (row.id===f.occurrence||a.simultaneous===true)&&!C.active(s,target,id));
    falling(s,q.actor,row);
    return {target,occurrence:row.id};
  });
  return {targets,queue:f.queue,positions:frame.positions};
}
function apply(s,link,plan){
  check(!s.turn.prompt&&!s.turn.reactions[link.caster]&&equal(plan.queue,s.pendingFall));
  clear(s);
  return plan.targets.map(({target,occurrence})=>{
    s.effects.push({...link,target,occurrence});
    return {id:target,occurrence,protected:true};
  });
}
module.exports=Object.freeze({inspect,apply,trigger,decline});
