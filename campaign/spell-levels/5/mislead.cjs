'use strict';
// PHB 2014 p. 260. The double is a perception origin, never a creature,
// inventory, collision, casting origin or permission to reveal a room.
const {isDeepStrictEqual:equal}=require('node:util');
const {World,Conditions,check,series}=require('../../dm-spell-instant.cjs');
const {sync,stamp,choice}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');

// C3's four timed actions use the same one-payment local-effect continuation.
// Only the host sees the sealed measurements. Rebuild them after a counter.
function timed({id,components,duration,seconds,target,range,material,focus=true,decision=false,measure,apply}){
  const level=5;
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
      row.tags.includes('concentration')===focus&&equal(row.duration,[['timed',...duration]])&&
      equal(row.range,['point',...range])&&row.components.join('')===components&&
      !!material===components.includes('M')&&!row.costCp&&!row.consumes);
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {target:{...target},seconds,component,focus,local:true};
  }
  function inspect(s,q,scene,stats){
    check(q.id===id&&[5,6,7].includes(q.rank)&&q.actor===s.turn.active&&
      !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&Object.hasOwn(q,'decision')===decision&&
      stamp(s.sceneStamp)&&Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
    const frame=World.bind(scene,q.actor,target,q.targets);
    const facts=measure(s,q,scene);
    return structuredClone({ids:q.targets,positions:frame.positions,stamp:s.sceneStamp,start:s.clock,stats,facts});
  }
  function bind(s,q,scene,components,grant,debit){
    const {attack,dc}=grant;
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool&&
      Number.isSafeInteger(attack)&&Number.isSafeInteger(dc)&&dc>0);
    return {result:inspect(s,q,scene,{attack,dc})};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&after.clock===before.clock&&
      equal(result,inspect(before,after.last.choice,scene,result.stats))&&
      (!focus||!after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e))));
    const out=structuredClone(after);
    const link={spell:id,caster:c.actor,instance:c.instance,rank:c.rank,concentration:focus,
      target:c.actor,start:out.clock,until:out.clock+seconds};
    apply(out,link,result.facts,result.stats,series(out.last.rolls,draw));
    out.last.local={id,instance:c.instance};
    return out;
  }
  function active(s,caster,instance){
    return s.effects.find(e=>e.spell===id&&e.caster===caster&&e.instance===instance&&
      !e.suppressed&&Conditions.inTime(s,e));
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active};
}
function action(s,e,bonus=false){
  sync(s,e);
  check(s.turn.active===e.actor&&!s.turn.prompt&&!s.review&&!s.interrupt&&!s.pending&&!s.pendingFall&&
    Conditions.traits(s,e.actor).canAct&&(bonus?s.turn.bonus:s.turn.actions>0));
  const out=structuredClone(s);
  if(bonus)out.turn.bonus=false;else out.turn.actions--;
  out.revision++;return out;
}
const id='mislead';
function measure(s,q){
  const u=s.units[q.actor],initial=s.misleadOrigin?.[q.actor];
  // Printed text allows switching but does not specify the initial viewpoint.
  check(['self','double'].includes(initial));
  graph(location(s,u.place)).position(u.position);
  return {place:u.place,position:u.position,initial};
}
function apply(s,link,{place,position,initial}){
  s.effects.push({...link,condition:'invisible',conditionId:id+'-'+link.instance,
    double:{place,position},origin:initial});
}
const rule=timed({id,components:'S',duration:['hour',1],seconds:3600,
  target:{kind:'self',range:0},range:['self',null],measure,apply});
function control(s,e){
  const out=action(s,e,e.kind==='switch'),link=rule.active(out,e.actor,e.instance);
  check(link);
  if(e.kind==='switch')link.origin=link.origin==='self'?'double':'self';
  else{
    check(e.kind==='perform');
    const pick=choice(s.doubleOrders?.[e.actor],e.option),speed=s.units[e.actor].speed;
    check(pick.approved===true&&pick.revision===s.revision&&pick.stamp===s.sceneStamp&&
      pick.instance===e.instance&&pick.place===link.double.place&&stamp(pick.behavior)&&
      Array.isArray(pick.path)&&Number.isSafeInteger(speed)&&speed>=0);
    const map=graph(location(s,pick.place));
    let spent=0;
    for(const point of pick.path){
      const edge=map.edge(link.double.position,point);
      check(edge?.walk&&(spent+=edge.feet)<=2*speed);
      link.double.position={...map.position(point)};
    }
    link.double.behavior=pick.behavior;
  }
  return out;
}
// Host calls on an actual attack (hit or miss) or subsequent spell cast.
// Leave the double and every other source of invisibility untouched.
function reveal(s,{actor,instance,kind}){
  check(['attack','cast'].includes(kind));
  const link=rule.active(s,actor,instance);
  if(!link?.condition)return false;
  delete link.condition;delete link.conditionId;return true;
}
function senses(s,actor,instance){
  const link=rule.active(s,actor,instance);
  if(link?.origin!=='double')return {personal:true};
  return {personal:false,blindedHere:true,deafenedHere:true,place:link.double.place,
    position:{...link.double.position}};
}
module.exports=Object.freeze({...rule,control,reveal,senses,timed,action});
