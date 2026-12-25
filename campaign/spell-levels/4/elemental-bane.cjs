// XGE 2014 rules p. 155. Choice and cluster are locked at approval.
// One failed Constitution save creates one independently removable recipient.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const World=require('../../spell-world/targets.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const id='elemental-bane',level=4,seconds=60;
const choices=Object.freeze(['acid','cold','fire','lightning','thunder']);
function check(ok){if(!ok)throw Error('Invalid Elemental Bane boundary.')}
function target(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {kind:'creature',range:90,sight:true,max:rank-3};
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&row.components.join('')==='VS'&&row.tags.includes('concentration')&&
    equal(row.range,['point','feet',90])&&equal(row.duration,[['timed','minute',1]])&&
    equal(row.casting,[[1,'action']])&&equal(row.saves,['constitution'])&&equal(row.damageTypes,choices));
  return {local:true,focus:true,seconds,target:target(grant?.rank??level),
    component:{verbal:true,somatic:true}};
}
function measure(s,q,scene,dc){
  check(q.id===id&&choices.includes(q.decision)&&!Object.hasOwn(q,'condition')&&
    Number.isSafeInteger(dc)&&dc>0&&Number.isSafeInteger(s.clock+seconds));
  const bound=World.bind(scene,q.actor,target(q.rank),q.targets);
  const points=bound.positions.slice(1);
  for(const [i,key] of bound.result.ids.entries()){
    const unit=s.units[key];
    check(unit&&unit.kind!=='object'&&!unit.dead&&Number.isSafeInteger(unit.saves?.con));
    for(const b of points.slice(i+1))check(distance(points[i],b)<=30);
  }
  // Retain the approved positions across a reaction, including the origin.
  Object.assign(bound.result,{dc,type:q.decision,positions:bound.positions,stamp:s.sceneStamp??null});
  return bound;
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return measure(s,q,scene,grant.dc);
}
function finish(before,after,scene,result,draw){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&equal(result,measure(before,after.last.choice,scene,result.dc).result));
  const {save}=require('../../spell-engine/saves.cjs');
  const out=structuredClone(after),rolls=out.last.rolls;
  const die=sides=>{
    const value=draw(sides,rolls.length);
    check(Number.isInteger(value)&&value>=1&&value<=sides);
    rolls.push({sides,value});return value;
  };
  out.last.events=cast.targets.map(key=>({id:key,save:save(out,key,'con',result.dc,0,die)}));
  for(const e of out.last.events)if(!e.save.passes){
    out.effects.push({spell:id,caster:cast.actor,instance:cast.instance,rank:cast.rank,target:e.id,
      concentration:true,start:out.clock,until:out.clock+seconds,decision:result.type});
  }
  out.last.local={id,instance:cast.instance};
  return out;
}
// Use the most recent active copy. Never edit the creature's innate resistance.
// The extra dice are triggered by damage actually taken, after a save. They
// share the incoming damage event and are not reduced a second time by its save.
function active(s,key){
  return s.effects.findLast(e=>e.spell===id&&e.target===key&&!e.suppressed&&inTime(s,e));
}
function trigger(s,link,delta,draw){
  if(!delta.entries.some(e=>e.type===link.decision&&e.value>0))return null;
  const turn=s.turnSerial??s.turnNo;
  check(Number.isSafeInteger(turn)&&turn>=0&&turn>=(link.lastTurn??-1));
  if(turn===link.lastTurn)return null;
  const extra={type:link.decision,...Roll.dice(draw,6,2)};
  link.lastTurn=turn;
  return extra;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,choices,active,trigger});
