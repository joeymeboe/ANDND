'use strict';
// PHB 2014 p. 240. The appearance of death never changes the actual death
// flag. Disease and poison remain on their own clocks and may return.
const {isDeepStrictEqual:equal}=require('node:util');
const {touch}=require('../shared/touch.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const World=require('../../spell-world/targets.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='feign-death';
const rule=touch({id,level:3,focus:false,material:{id:'graveyard-dirt'}});
const check=ok=>{if(!ok)throw Error('Unavailable Feign Death.')};
function spec(row){
  check(row.tags.includes('ritual'));
  return rule.spec(row);
}
function bind(s,q,scene,...args){
  const frame=rule.bind(s,q,scene,...args);
  Object.assign(frame.result,{positions:frame.positions,stamp:s.sceneStamp??null});
  return frame;
}
function finish(before,after,scene,result){
  const cast=completed(before,after);
  // A ritual measures consent and reach again at its final second. The
  // generic touch finisher requires a zero-time transition, so use the
  // successful completion and the fresh result here for both routes.
  check(cast?.id===id&&!after.last.local&&cast.targets.length===1&&
    equal(cast.targets,result.ids)&&result.start===after.clock&&Number.isSafeInteger(after.clock+3600));
  const target=cast.targets[0],u=after.units[target];
  check(u&&!u.dead&&u.willing===true);
  const frame=World.bind(scene,cast.actor,{kind:'creature',range:5,sight:false},[target]);
  check(equal(frame.positions,result.positions)&&result.stamp===(after.sceneStamp??null));
  const out=structuredClone(after);
  const link={spell:id,caster:cast.actor,target,instance:cast.instance,rank:cast.rank,
    start:out.clock,until:out.clock+3600,concentration:false};
  // Keep an independent base link if blindness alone is later cured.
  out.effects.push(link);
  for(const condition of ['blinded','incapacitated']){
    out.effects.push({...link,condition,conditionId:id+'-'+cast.instance+'-'+condition});
  }
  if(out.casters[target]&&Conditions.traits(out,target).incapacitated)Focus.release(out,target);
  out.last.local={id,instance:cast.instance};
  return out;
}
function resist(s,target){
  return rule.active(s,target)?['acid','bludgeoning','cold','fire','force','lightning','necrotic',
    'piercing','poison','radiant','slashing','thunder']:[];
}
function suppresses(s,target,kind){
  return ['disease','poison','poisoned'].includes(kind)&&rule.active(s,target);
}
function speed(s,target,ordinary){return rule.active(s,target)?0:ordinary}
function appearsDead(s,target){return !!s.units[target].dead||rule.active(s,target)}
function dismiss(s,{actor,instance,target,revision},scene){
  const same=e=>e.spell===id&&e.caster===actor&&e.instance===instance&&e.target===target;
  check(revision===s.revision&&scene.revision===revision&&s.turn.active===actor&&
    !s.pending&&!s.review&&!s.interrupt&&!s.pendingFall&&!s.travelPending&&
    Conditions.traits(s,actor).canAct&&s.effects.some(e=>same(e)&&!e.suppressed&&Conditions.inTime(s,e)));
  const frame=World.bind(scene,actor,{kind:'creature',range:5,sight:false},[target]);
  check([actor,target].every((k,i)=>key(s.units[k].position)===key(frame.positions[i])));
  const next=structuredClone(s);
  next.turn=Timing.use(next.turn,actor,'action',0);
  next.effects=next.effects.filter(e=>!same(e));
  next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,spec,bind,finish,resist,suppresses,speed,appearsDead,dismiss});
